import test from "node:test";
import assert from "node:assert/strict";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod/v4";
import { createMcpConnector } from "../src/integrations/mcp-client.mjs";

test("real MCP v2 client discovers and invokes a real SDK server over Streamable HTTP", async () => {
  const handler = createMcpHandler(() => {
    const server = new McpServer({ name: "chapeau-e2e-fixture", version: "1.0.0" });
    server.registerTool(
      "documents.search",
      {
        description: "Search the isolated test fixture",
        inputSchema: { query: z.string().min(1) }
      },
      async ({ query }) => ({
        content: [{ type: "text", text: `fixture-result:${query}` }]
      })
    );
    return server;
  }, { responseMode: "json" });

  const observedAuthorization = [];
  const fetchImpl = async (input, init = {}) => {
    const request = new Request(input, init);
    observedAuthorization.push(request.headers.get("authorization"));
    return handler.fetch(request);
  };
  const auditEvents = [];
  const connector = createMcpConnector({
    resolveConnection: async () => ({
      id: "isolated-e2e",
      status: "connected",
      endpoint: "https://mcp.example.com/mcp",
      allowedHosts: ["mcp.example.com"],
      auth: { type: "bearer", token: "e2e-bearer-token" }
    }),
    authorize: async () => ({ allowed: true }),
    audit: async event => { auditEvents.push(event); },
    fetchImpl,
    lookupHost: async () => [{ address: "93.184.216.34", family: 4 }],
    timeoutMs: 5_000
  });

  try {
    const discovered = await connector.discover({
      connectionId: "isolated-e2e",
      actor: { id: "president-e2e" }
    });
    assert.equal(discovered.discoveredCount, 1);
    assert.equal(discovered.tools[0].name, "documents.search");
    assert.equal(discovered.activation, "requires_explicit_review");

    const called = await connector.callTool({
      connectionId: "isolated-e2e",
      actor: { id: "agent-e2e" },
      toolName: "documents.search",
      arguments: { query: "approved-only" }
    });
    assert.equal(called.isError, false);
    assert.equal(called.result.content[0].text, "fixture-result:approved-only");
    assert.ok(observedAuthorization.length > 0);
    assert.ok(observedAuthorization.every(value => value === "Bearer e2e-bearer-token"));
    assert.deepEqual(auditEvents.map(event => event.outcome), ["succeeded", "succeeded"]);
  } finally {
    await handler.close();
  }
});
