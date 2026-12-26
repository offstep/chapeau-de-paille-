import { createHash } from "node:crypto";
import { createMcpConnector } from "./mcp-client.mjs";

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function credentialFromSecret(secret) {
  const token = secret?.token ?? secret?.accessToken ?? secret?.apiKey;
  if (typeof token !== "string" || token.trim().length < 8) {
    fail("Credential bearer MCP absent du coffre-fort.", 409);
  }
  return token;
}

async function readConnection(database, connectionId) {
  const rows = await database.unsafe(
    "SELECT id,provider_id,status,metadata FROM integration_connections WHERE id=$1 AND provider_id='mcp' LIMIT 1",
    [connectionId]
  );
  const row = rows[0];
  if (!row) fail("Connexion MCP introuvable.", 404);
  const endpoint = row.metadata?.endpoint;
  const allowedHosts = row.metadata?.allowedHosts;
  if (typeof endpoint !== "string" || !Array.isArray(allowedHosts)) {
    fail("Endpoint ou allowlist MCP absent des métadonnées de connexion.", 409);
  }
  return { ...row, endpoint, allowedHosts };
}

function createConnector({ database, connection, secret, actor, toolId = null }) {
  const token = credentialFromSecret(secret);
  return createMcpConnector({
    resolveConnection: async connectionId => {
      if (connectionId !== connection.id) fail("Connexion MCP non concordante.", 403);
      const current = await readConnection(database, connectionId);
      return {
        id: current.id,
        status: current.status,
        endpoint: current.endpoint,
        allowedHosts: current.allowedHosts,
        auth: { type: "bearer", token }
      };
    },
    authorize: async ({ connectionId, operation, toolName }) => {
      if (operation === "tools.list" && actor?.role === "president") {
        return { allowed: true };
      }
      if (operation !== "tools.call" || !actor?.id || !toolId) return { allowed: false };
      const rows = await database.unsafe(
        `SELECT 1
         FROM agents a
         JOIN integration_permissions p ON p.agent_id=a.id AND p.provider_id='mcp' AND p.allowed=true
         JOIN integration_grants g ON g.agent_id=a.id AND g.tool_id=$2 AND g.granted=true
         JOIN integration_tools t ON t.id=g.tool_id AND t.provider_id='mcp' AND t.enabled=true
         JOIN integration_mcp_tool_bindings b ON b.tool_id=t.id
         JOIN integration_connections c ON c.id=b.connection_id AND c.id=$3 AND c.status='connected'
         WHERE a.id=$1 AND a.status='active' AND b.approved_at IS NOT NULL
           AND b.trust_status='reviewed' AND b.remote_tool_name=$4
         LIMIT 1`,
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

export function createMcpIntegrationAdapter({ databaseFactory, env = process.env } = {}) {
  if (typeof databaseFactory !== "function") throw new TypeError("databaseFactory is required.");

  return Object.freeze({
    test: async ({ connection, secret }) => {
      try {
        const database = databaseFactory(env);
        const row = await readConnection(database, connection.id);
        const connector = createConnector({
          database, connection: row, secret, actor: { id: "president-test", role: "president" }
        });
        const result = await connector.discover({ connectionId: row.id, actor: { id: "president-test", role: "president" } });
        return { ok: true, message: `Serveur MCP joignable : ${result.discoveredCount} outil(s) détecté(s).` };
      } catch (error) {
        return { ok: false, message: error.statusCode ? error.message : "Échec de la connexion MCP." };
      }
    },

    execute: async ({ toolKey, input, secret, connection, agent, toolId }) => {
      const database = databaseFactory(env);
      const row = await readConnection(database, connection.id);
      const bindings = await database.unsafe(
        "SELECT remote_tool_name FROM integration_mcp_tool_bindings WHERE tool_id=$1 AND connection_id=$2 AND trust_status='reviewed' AND approved_at IS NOT NULL LIMIT 1",
        [toolId, connection.id]
      );
      const remoteToolName = bindings[0]?.remote_tool_name;
      if (!remoteToolName) fail("Outil MCP non approuvé ou liaison introuvable.", 403);
      const connector = createConnector({
        database, connection: row, secret,
        actor: { id: agent.id, role: "agent" }, toolId
      });
      const result = await connector.callTool({
        connectionId: row.id,
        actor: { id: agent.id, role: "agent" },
        toolName: remoteToolName,
        arguments: input?.arguments ?? {}
      });
      return {
        ok: result.isError !== true,
        output: { toolName: result.toolName, result: result.result }
      };
    }
  });
}

export function createMcpToolKey(connectionId, remoteToolName) {
  const digest = createHash("sha256").update(remoteToolName).digest("hex").slice(0, 16);
  return `mcp_${connectionId.replaceAll("-", "")}_${digest}`;
}
