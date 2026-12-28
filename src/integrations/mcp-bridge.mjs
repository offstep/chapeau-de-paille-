import { createHash } from "node:crypto";
import { decryptSecret } from "./secret-vault.mjs";
import { createMcpConnector } from "./mcp-client.mjs";

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function tokenFrom(secret) {
  const token = secret?.token ?? secret?.accessToken ?? secret?.apiKey;
  if (token === undefined || token === null || token === "") return null;
  if (typeof token !== "string" || token.trim().length < 8) fail("Credential bearer MCP invalide dans le coffre-fort.", 409);
  return token;
}

function normalizeConnectionMetadata(value) {
  let metadata = value;
  // PostgreSQL drivers normally decode JSONB, but some adapters/configurations
  // return it as serialized text. Normalize both representations at the boundary.
  if (typeof metadata === "string") {
    try {
      metadata = JSON.parse(metadata);
    } catch {
      fail("Métadonnées de connexion MCP illisibles.", 409);
    }
  }
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) {
    fail("Métadonnées de connexion MCP invalides.", 409);
  }
  return metadata;
}

async function readConnection(database, connectionId) {
  const rows = await database.unsafe(
    "SELECT id,status,metadata FROM integration_connections WHERE id=$1::uuid AND provider_id='mcp' LIMIT 1",
    [connectionId]
  );
  const row = rows[0];
  if (!row) fail("Connexion MCP introuvable.", 404);
  row.metadata = normalizeConnectionMetadata(row.metadata);
  if (typeof row.metadata.endpoint !== "string" || !Array.isArray(row.metadata.allowedHosts)) {
    fail("Endpoint ou allowlist MCP absent des métadonnées.", 409);
  }
  return row;
}

function makeConnector({ database, connection, secret, actor, toolId = null, clientFactory, lookupHost }) {
  return createMcpConnector({
    ...(clientFactory ? { clientFactory } : {}),
    ...(lookupHost ? { lookupHost } : {}),
    resolveConnection: async connectionId => {
      if (connectionId !== connection.id) fail("Connexion MCP non concordante.", 403);
      const current = await readConnection(database, connectionId);
      return {
        id: current.id,
        status: current.status === "pending" && actor?.role === "president" ? "connected" : current.status,
        endpoint: current.metadata.endpoint,
        allowedHosts: current.metadata.allowedHosts,
        auth: tokenFrom(secret) ? { type: "bearer", token: tokenFrom(secret) } : { type: "none" }
      };
    },
    authorize: async ({ connectionId, operation, toolName }) => {
      if (operation === "tools.list" && actor?.role === "president") return { allowed: true };
      if (operation !== "tools.call" || !actor?.id || !toolId) return { allowed: false };
      const rows = await database.unsafe(
        "SELECT 1 FROM agents a JOIN integration_permissions p ON p.agent_id=a.id AND p.provider_id='mcp' AND p.allowed=true JOIN integration_grants g ON g.agent_id=a.id AND g.tool_id=$2 AND g.granted=true JOIN integration_tools t ON t.id=g.tool_id AND t.provider_id='mcp' AND t.enabled=true JOIN integration_mcp_tool_bindings b ON b.tool_id=t.id JOIN integration_connections c ON c.id=b.connection_id AND c.id=$3 AND c.status='connected' WHERE a.id=$1 AND a.status='active' AND b.approved_at IS NOT NULL AND b.trust_status='reviewed' AND b.remote_tool_name=$4 LIMIT 1",
        [actor.id, toolId, connectionId, toolName]
      );
      return rows.length ? { allowed: true } : { allowed: false, reason: "Grant MCP, approbation ou connexion manquant." };
    },
    audit: async event => {
      await database.unsafe(
        "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES ($1,$2,$3,'integration_mcp_tool',$4,$5::jsonb,$6::jsonb)",
        [
          actor?.role === "president" ? "president" : "agent",
          actor?.id ?? null,
          event.operation === "tools.list" ? "integration.mcp.tools_discovered" : "integration.mcp.tool_invoked",
          event.connectionId,
          JSON.stringify({ tool_name: event.toolName, outcome: event.outcome }),
          JSON.stringify({ error_code: event.errorCode ?? null })
        ]
      );
    }
  });
}

export function createMcpIntegrationAdapter({ databaseFactory, env = process.env, clientFactory, lookupHost } = {}) {
  if (typeof databaseFactory !== "function") throw new TypeError("databaseFactory is required.");
  return Object.freeze({
    test: async ({ connection, secret }) => {
      const database = databaseFactory(env);
      try {
        const row = await readConnection(database, connection.id);
        const connector = makeConnector({ database, connection: row, secret, actor: { id: "president-test", role: "president" }, clientFactory, lookupHost });
        const result = await connector.discover({ connectionId: row.id, actor: { id: "president-test", role: "president" } });
        return { ok: true, message: "Serveur MCP joignable : " + result.discoveredCount + " outil(s) détecté(s)." };
      } catch (error) {
        return { ok: false, message: error.statusCode ? error.message : "Échec de la connexion MCP." };
      }
    },
    execute: async ({ input, secret, connection, agent, toolId, idempotencyKey = null }) => {
      const database = databaseFactory(env);
      const row = await readConnection(database, connection.id);
      const bindings = await database.unsafe(
        "SELECT remote_tool_name FROM integration_mcp_tool_bindings WHERE tool_id=$1 AND connection_id=$2 AND trust_status='reviewed' AND approved_at IS NOT NULL LIMIT 1",
        [toolId, connection.id]
      );
      const remoteToolName = bindings[0]?.remote_tool_name;
      if (!remoteToolName) fail("Outil MCP non approuvé ou liaison introuvable.", 403);
      const connector = makeConnector({ database, connection: row, secret, actor: { id: agent.id, role: "agent" }, toolId, clientFactory, lookupHost });
      const result = await connector.callTool({
        connectionId: row.id,
        actor: { id: agent.id, role: "agent" },
        toolName: remoteToolName,
        arguments: input?.arguments ?? {},
        idempotencyKey
      });
      return { ok: result.isError !== true, output: { toolName: result.toolName, result: result.result } };
    }
  });
}

export function createMcpToolKey(connectionId, remoteToolName) {
  const digest = createHash("sha256").update(remoteToolName).digest("hex").slice(0, 16);
  return "mcp_" + connectionId.replaceAll("-", "") + "_" + digest;
}

export async function discoverMcpConnection({ database, connectionId, actorId, env = process.env, clientFactory, lookupHost } = {}) {
  if (!database || typeof database.unsafe !== "function") throw new TypeError("database is required.");
  const rows = await database.unsafe(
    "SELECT c.id,c.status,c.metadata,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1::uuid AND c.provider_id='mcp' LIMIT 1",
    [connectionId]
  );
  const row = rows[0];
  if (!row) fail("Connexion MCP introuvable ou credential absent.", 404);
  const secret = row.ciphertext && row.iv && row.auth_tag ? decryptSecret(row, env) : null;
  const connector = makeConnector({
    database,
    connection: row,
    secret,
    actor: { id: actorId, role: "president" },
    clientFactory,
    lookupHost
  });
  const discovered = await connector.discover({ connectionId, actor: { id: actorId, role: "president" } });
  const discoveredNames = discovered.tools.map(tool => tool.name);
  await database.unsafe("UPDATE integration_tools t SET enabled=false,updated_at=now() FROM integration_mcp_tool_bindings b WHERE b.tool_id=t.id AND b.connection_id=$1 AND NOT (b.remote_tool_name = ANY($2::text[]))", [connectionId, discoveredNames]);
  const saved = [];
  for (const tool of discovered.tools) {
    const toolKey = createMcpToolKey(connectionId, tool.name);
    const schemaJson = JSON.stringify(tool.inputSchema);
    const schemaHash = createHash("sha256").update(schemaJson).digest("hex");
    const toolRows = await database.unsafe(
      "INSERT INTO integration_tools (provider_id,tool_key,name,description,enabled,input_schema) VALUES ('mcp',$1,$2,$3,false,$4::jsonb) ON CONFLICT (provider_id,tool_key) DO UPDATE SET name=EXCLUDED.name,description=EXCLUDED.description,enabled=CASE WHEN integration_tools.input_schema=EXCLUDED.input_schema THEN integration_tools.enabled ELSE false END,input_schema=EXCLUDED.input_schema,updated_at=now() RETURNING id",
      [toolKey, tool.name, tool.description, tool.inputSchema]
    );
    const bindingRows = await database.unsafe(
      "INSERT INTO integration_mcp_tool_bindings (connection_id,tool_id,remote_tool_name,server_name,server_version,input_schema,schema_sha256) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7) ON CONFLICT (connection_id,remote_tool_name) DO UPDATE SET tool_id=EXCLUDED.tool_id,server_name=EXCLUDED.server_name,server_version=EXCLUDED.server_version,input_schema=EXCLUDED.input_schema,trust_status=CASE WHEN integration_mcp_tool_bindings.schema_sha256=EXCLUDED.schema_sha256 THEN integration_mcp_tool_bindings.trust_status ELSE 'untrusted' END,approved_by=CASE WHEN integration_mcp_tool_bindings.schema_sha256=EXCLUDED.schema_sha256 THEN integration_mcp_tool_bindings.approved_by ELSE NULL END,approved_at=CASE WHEN integration_mcp_tool_bindings.schema_sha256=EXCLUDED.schema_sha256 THEN integration_mcp_tool_bindings.approved_at ELSE NULL END,schema_sha256=EXCLUDED.schema_sha256,discovered_at=now(),updated_at=now() RETURNING id,tool_id,trust_status,approved_at",
      [connectionId, toolRows[0].id, tool.name, discovered.server?.name ?? null, discovered.server?.version ?? null, tool.inputSchema, schemaHash]
    );
    saved.push({ id: toolRows[0].id, name: tool.name, toolKey, trustStatus: bindingRows[0].trust_status, approved: Boolean(bindingRows[0].approved_at) });
  }
  await database.unsafe(
    "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ('president',$1,'integration.mcp.discovery_persisted','integration_connection',$2,$3::jsonb)",
    [actorId, connectionId, JSON.stringify({ discovered: discovered.discoveredCount, saved: saved.length, rejected: discovered.rejectedCount })]
  );
  return { ...discovered, tools: saved };
}

export async function approveMcpTool({ database, toolId, actorId } = {}) {
  if (!database || typeof database.unsafe !== "function") throw new TypeError("Database client is required.");
  const transaction = typeof database.begin === "function"
    ? callback => database.begin(callback)
    : callback => callback(database);
  const result = await transaction(async tx => {
    const binding = await tx.unsafe(
      "UPDATE integration_mcp_tool_bindings SET trust_status='reviewed',approved_by=$2,approved_at=now(),updated_at=now() WHERE tool_id=$1 AND trust_status <> 'rejected' RETURNING connection_id,remote_tool_name",
      [toolId, actorId]
    );
    if (!binding[0]) fail("Outil MCP introuvable ou rejeté.", 404);
    const tool = await tx.unsafe(
      "UPDATE integration_tools SET enabled=true,updated_at=now() WHERE id=$1 AND provider_id='mcp' RETURNING id,tool_key,name,enabled",
      [toolId]
    );
    if (!tool[0]) fail("Entrée de catalogue MCP introuvable.", 404);
    await tx.unsafe(
      "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ('president',$1,'integration.mcp.tool_approved','integration_tool',$2,$3::jsonb)",
      [actorId, toolId, JSON.stringify({ connection_id: binding[0].connection_id, remote_tool_name: binding[0].remote_tool_name })]
    );
    return tool[0];
  });
  return result;
}
