import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";
import { approveMcpTool, createMcpIntegrationAdapter, discoverMcpConnection } from "../src/integrations/mcp-bridge.mjs";
import { createIntegrationToolExecutor } from "../src/integrations/tool-runtime.mjs";

const databaseUrl = process.env.MCP_E2E_DATABASE_URL;
const presidentId = "mcp-e2e-president";

function fixtureClientFactory(getSchema) {
  return async () => ({
    client: {
      connect: async () => {},
      listTools: async () => ({
        tools: [{
          name: "documents.search",
          description: "Search isolated integration fixture",
          inputSchema: getSchema()
        }]
      }),
      callTool: async ({ arguments: args }) => ({
        content: [{ type: "text", text: "fixture:" + args.query }]
      }),
      getServerVersion: () => ({ name: "mcp-db-e2e-fixture", version: "1.0.0" }),
      close: async () => {}
    },
    transport: { terminateSession: async () => {} }
  });
}

test("MCP database lifecycle persists discovery, gates execution, and invalidates changed schemas", {
  skip: !databaseUrl ? "Set MCP_E2E_DATABASE_URL to a disposable database with migrations 001–018 applied." : false
}, async () => {
  const sql = postgres(databaseUrl, { max: 1, connect_timeout: 10 });
  const agentId = randomUUID();
  const connectionId = randomUUID();
  const rollback = new Error("rollback isolated MCP lifecycle fixture");
  let schema = {
    type: "object",
    properties: { query: { type: "string", minLength: 1 } },
    required: ["query"],
    additionalProperties: false
  };
  const lookupHost = async () => [{ address: "93.184.216.34", family: 4 }];
  const clientFactory = fixtureClientFactory(() => schema);

  try {
    await sql.begin(async database => {
      await database.unsafe(
        "INSERT INTO agents (id,name,role,status) VALUES ($1,'MCP E2E fixture','researcher','active')",
        [agentId]
      );
      await database.unsafe(
        "INSERT INTO integration_connections (id,provider_id,display_name,auth_type,status,metadata) VALUES ($1,'mcp','MCP E2E fixture','none','connected',$2::jsonb)",
        [connectionId, JSON.stringify({ endpoint: "https://mcp.example.com/mcp", allowedHosts: ["mcp.example.com"] })]
      );

      const discovered = await discoverMcpConnection({
        database, connectionId, actorId: presidentId, clientFactory, lookupHost
      });
      assert.equal(discovered.discoveredCount, 1);
      assert.equal(discovered.tools[0].trustStatus, "untrusted");
      assert.equal(discovered.tools[0].approved, false);

      const toolId = discovered.tools[0].id;
      const toolKey = discovered.tools[0].toolKey;
      const adapter = createMcpIntegrationAdapter({
        databaseFactory: () => database,
        env: { INTEGRATION_VAULT_KEY: "b".repeat(64) },
        clientFactory,
        lookupHost
      });
      const unregister = registerIntegrationAdapter("mcp", adapter);
      try {
        const executor = createIntegrationToolExecutor({ database });

        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "before-approval" } } }),
          error => error.statusCode === 403
        );

        await approveMcpTool({ database, toolId, actorId: presidentId });
        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "without-permission" } } }),
          error => error.statusCode === 403
        );

        await database.unsafe(
          "INSERT INTO integration_permissions (agent_id,provider_id,allowed,scopes) VALUES ($1,'mcp',true,ARRAY['*'])",
          [agentId]
        );
        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "without-tool-grant" } } }),
          error => error.statusCode === 403
        );

        await database.unsafe(
          "INSERT INTO integration_grants (agent_id,tool_id,granted) VALUES ($1,$2,true)",
          [agentId, toolId]
        );
        const executed = await executor.executeForAgent({
          agentId, toolKey, input: { arguments: { query: "approved" } }
        });
        assert.equal(executed.provider, "mcp");
        assert.equal(executed.output.result.content[0].text, "fixture:approved");

        await database.unsafe(
          "UPDATE integration_grants SET granted=false WHERE agent_id=$1 AND tool_id=$2",
          [agentId, toolId]
        );
        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "revoked-grant" } } }),
          error => error.statusCode === 403
        );
        await database.unsafe(
          "UPDATE integration_grants SET granted=true WHERE agent_id=$1 AND tool_id=$2",
          [agentId, toolId]
        );
        await database.unsafe(
          "UPDATE integration_permissions SET allowed=false WHERE agent_id=$1 AND provider_id='mcp'",
          [agentId]
        );
        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "revoked-provider" } } }),
          error => error.statusCode === 403
        );
        await database.unsafe(
          "UPDATE integration_permissions SET allowed=true WHERE agent_id=$1 AND provider_id='mcp'",
          [agentId]
        );

        schema = {
          type: "object",
          properties: {
            query: { type: "string", minLength: 1 },
            limit: { type: "integer", minimum: 1, maximum: 10 }
          },
          required: ["query"],
          additionalProperties: false
        };
        const changed = await discoverMcpConnection({
          database, connectionId, actorId: presidentId, clientFactory, lookupHost
        });
        assert.equal(changed.tools[0].trustStatus, "untrusted");
        assert.equal(changed.tools[0].approved, false);
        await assert.rejects(
          executor.executeForAgent({ agentId, toolKey, input: { arguments: { query: "schema-changed" } } }),
          error => error.statusCode === 403
        );
      } finally {
        unregister();
      }
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    await sql.end({ timeout: 5 });
  }
});
