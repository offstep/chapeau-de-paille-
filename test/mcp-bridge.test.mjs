import test from "node:test";
import assert from "node:assert/strict";
import { createMcpIntegrationAdapter, createMcpToolKey } from "../src/integrations/mcp-bridge.mjs";

const env = { INTEGRATION_VAULT_KEY: "b".repeat(64) };
const lookupHost = async () => [{ address: "93.184.216.34", family: 4 }];
const connectionId = "33333333-3333-4333-8333-333333333333";
const toolId = "44444444-4444-4444-8444-444444444444";
const agentId = "11111111-1111-4111-8111-111111111111";
const connectionRow = {
  id: connectionId,
  status: "connected",
  // Exercise the serialized JSONB representation returned by some DB adapters.
  metadata: JSON.stringify({ endpoint: "https://mcp.example.com/mcp", allowedHosts: ["mcp.example.com"] })
};

function fakeClientFactory() {
  const calls = [];
  const client = {
    connect: async () => {},
    listTools: async () => ({ tools: [{
      name: "documents.search",
      description: "Search documents",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string", minLength: 1 } },
        required: ["query"],
        additionalProperties: false
      }
    }] }),
    callTool: async input => {
      calls.push(input);
      return { content: [{ type: "text", text: "Found a document." }] };
    },
    close: async () => {}
  };
  return { calls, factory: async () => ({ client, transport: { terminateSession: async () => {} } }) };
}

test("MCP tool keys are stable and namespaced by connection", () => {
  const first = createMcpToolKey(connectionId, "documents.search");
  assert.equal(first, createMcpToolKey(connectionId, "documents.search"));
  assert.notEqual(first, createMcpToolKey("55555555-5555-4555-8555-555555555555", "documents.search"));
  assert.match(first, /^mcp_[a-f0-9]{32}_[a-f0-9]{16}$/);
});

test("MCP integration adapter invokes only a reviewed tool after rechecking database grants", async () => {
  const queries = [];
  const database = {
    unsafe: async (query, values) => {
      queries.push({ query, values });
      if (query.includes("SELECT id,status,metadata FROM integration_connections")) return [connectionRow];
      if (query.includes("SELECT remote_tool_name")) return [{ remote_tool_name: "documents.search" }];
      if (query.includes("SELECT 1 FROM agents")) return [{ "?column?": 1 }];
      return [];
    }
  };
  const fake = fakeClientFactory();
  const adapter = createMcpIntegrationAdapter({
    databaseFactory: () => database,
    env,
    clientFactory: fake.factory,
    lookupHost
  });
  const result = await adapter.execute({
    toolKey: createMcpToolKey(connectionId, "documents.search"),
    toolId,
    input: { arguments: { query: "quarterly report" } },
    secret: { token: "mcp-test-bearer-token" },
    connection: { id: connectionId, providerId: "mcp" },
    agent: { id: agentId }
  });
  assert.equal(result.ok, true);
  assert.equal(result.output.toolName, "documents.search");
  assert.equal(fake.calls[0].arguments.query, "quarterly report");
  assert.ok(queries.some(item => item.query.includes("integration_grants")));
});

test("MCP integration adapter refuses a tool without an approved persistent binding", async () => {
  const database = {
    unsafe: async query => {
      if (query.includes("SELECT id,status,metadata FROM integration_connections")) return [connectionRow];
      if (query.includes("SELECT remote_tool_name")) return [];
      return [];
    }
  };
  const fake = fakeClientFactory();
  const adapter = createMcpIntegrationAdapter({ databaseFactory: () => database, env, clientFactory: fake.factory, lookupHost });
  await assert.rejects(adapter.execute({
    toolKey: createMcpToolKey(connectionId, "documents.search"),
    toolId,
    input: { arguments: { query: "hello" } },
    secret: { token: "mcp-test-bearer-token" },
    connection: { id: connectionId, providerId: "mcp" },
    agent: { id: agentId }
  }), error => error.statusCode === 403);
  assert.equal(fake.calls.length, 0);
});
