import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { Agent } from "undici";
import test from "node:test";
import assert from "node:assert/strict";
import { createMcpConnector } from "../src/integrations/mcp-client.mjs";

const connection = {
  id: "connection-1",
  status: "connected",
  endpoint: "https://mcp.example.com/mcp",
  allowedHosts: ["mcp.example.com"],
  auth: { type: "bearer", token: "server-side-test-token" }
};

function fakeClient() {
  const calls = [];
  const tool = {
    name: "documents.search",
    description: "Search approved documents",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string", minLength: 1 } },
      required: ["query"],
      additionalProperties: false
    }
  };
  return {
    calls,
    client: {
      connect: async transport => { calls.push(["connect", transport]); },
      listTools: async () => ({ tools: [tool] }),
      callTool: async input => { calls.push(["callTool", input]); return { content: [{ type: "text", text: "Found one document." }] }; },
      getServerVersion: () => ({ name: "test-server", version: "1.0.0" }),
      close: async () => { calls.push(["close"]); }
    },
    transport: { terminateSession: async () => { calls.push(["terminate"]); } }
  };
}

function setup(overrides = {}) {
  const auditEvents = [];
  const authEvents = [];
  const fake = fakeClient();
  const connector = createMcpConnector({
    resolveConnection: async () => connection,
    authorize: async request => { authEvents.push(request); return { allowed: true }; },
    audit: async event => { auditEvents.push(event); },
    clientFactory: async () => fake,
    lookupHost: async () => [{ address: "93.184.216.34", family: 4 }],
    ...overrides
  });
  return { connector, auditEvents, authEvents, fake };
}

test("MCP discovery lists tools but marks them for explicit review", async () => {
  const { connector, auditEvents } = setup();
  const result = await connector.discover({ connectionId: "connection-1", actor: { id: "agent-1" } });
  assert.equal(result.tools[0].name, "documents.search");
  assert.equal(result.activation, "requires_explicit_review");
  assert.equal(auditEvents[0].operation, "tools.list");
});

test("MCP call rechecks authorization and validates arguments against the discovered schema", async () => {
  const { connector, authEvents, fake } = setup();
  const result = await connector.callTool({
    connectionId: "connection-1",
    actor: { id: "agent-1" },
    toolName: "documents.search",
    arguments: { query: "quarterly report" }
  });
  assert.equal(result.isError, false);
  assert.equal(authEvents[0].operation, "tools.call");
  assert.deepEqual(fake.calls.find(call => call[0] === "callTool")[1], {
    name: "documents.search",
    arguments: { query: "quarterly report" }
  });
});

test("MCP connector supports an explicitly unauthenticated server", async () => {
  let headersSeen;
  const fake = fakeClient();
  const connector = createMcpConnector({
    resolveConnection: async () => ({ ...connection, auth: { type: "none" } }),
    authorize: async () => ({ allowed: true }),
    audit: async () => {},
    clientFactory: async ({ headers }) => { headersSeen = headers; return fake; },
    lookupHost: async () => [{ address: "93.184.216.34", family: 4 }]
  });
  const result = await connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } });
  assert.equal(result.discoveredCount, 1);
  assert.deepEqual(headersSeen, {});
});

test("MCP connector fails closed when authorization is denied", async () => {
  let resolved = false;
  const connector = createMcpConnector({
    resolveConnection: async () => { resolved = true; return connection; },
    authorize: async () => ({ allowed: false, reason: "No grant." }),
    audit: async () => {},
    clientFactory: async () => fakeClient()
  });
  await assert.rejects(
    connector.discover({ connectionId: "connection-1", actor: { id: "agent-1" } }),
    error => error.statusCode === 403
  );
  assert.equal(resolved, false);
});

test("MCP connector rejects hosts not explicitly allowlisted", async () => {
  const { connector } = setup({
    resolveConnection: async () => ({ ...connection, allowedHosts: ["other.example.com"] })
  });
  await assert.rejects(
    connector.discover({ connectionId: "connection-1", actor: { id: "agent-1" } }),
    error => error.statusCode === 403
  );
});

test("MCP connector rejects invalid tool arguments before dispatch", async () => {
  const { connector, fake } = setup();
  await assert.rejects(
    connector.callTool({
      connectionId: "connection-1",
      actor: { id: "agent-1" },
      toolName: "documents.search",
      arguments: { query: 42 }
    }),
    error => error.statusCode === 400
  );
  assert.equal(fake.calls.some(call => call[0] === "callTool"), false);
});

test("MCP connector never accepts secrets in tool arguments", async () => {
  const { connector, fake } = setup();
  await assert.rejects(
    connector.callTool({
      connectionId: "connection-1",
      actor: { id: "agent-1" },
      toolName: "documents.search",
      arguments: { query: "hello", apiKey: "should-not-be-here" }
    }),
    error => error.statusCode === 400
  );
  assert.equal(fake.calls.some(call => call[0] === "callTool"), false);
});

test("official MCP SDK exports the Streamable HTTP client used by the adapter", () => {
  assert.equal(typeof Client, "function");
  assert.equal(typeof StreamableHTTPClientTransport, "function");
});


test("MCP connector blocks private, loopback, link-local, transition and reserved DNS answers", async () => {
  const addresses = [
    "0.0.0.0",
    "127.0.0.1",
    "10.0.0.8",
    "100.64.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.0.2.1",
    "192.168.1.2",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "fc00::1",
    "fe80::1",
    "ff02::1",
    "2001:db8::1",
    "::ffff:127.0.0.1",
    "64:ff9b::a00:1",
    "2002:7f00:1::",
    "2001:0000::1"
  ];

  for (const address of addresses) {
    const { connector } = setup({
      lookupHost: async () => [{ address, family: address.includes(":") ? 6 : 4 }]
    });
    await assert.rejects(
      connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } }),
      error => error.statusCode === 403
    );
  }
});

test("MCP connector rejects empty, malformed, mismatched and mixed DNS answers", async () => {
  const invalidAnswers = [
    { addresses: [], statusCode: 502 },
    { addresses: [{ address: "not-an-ip", family: 4 }], statusCode: 502 },
    { addresses: [{ address: "93.184.216.34", family: 6 }], statusCode: 403 },
    {
      addresses: [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.8", family: 4 }
      ],
      statusCode: 403
    }
  ];

  for (const { addresses, statusCode } of invalidAnswers) {
    const { connector } = setup({ lookupHost: async () => addresses });
    await assert.rejects(
      connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } }),
      error => error.statusCode === statusCode
    );
  }
});

test("MCP connector pins normalized DNS answers and enforces origin and redirect bounds", async () => {
  let passedDispatcher;
  let passedRedirect;
  let pinnedLookup;
  let dnsCalls = 0;
  let networkCalls = 0;
  const fake = fakeClient();
  const connector = createMcpConnector({
    resolveConnection: async () => connection,
    authorize: async () => ({ allowed: true }),
    audit: async () => {},
    lookupHost: async hostname => {
      dnsCalls += 1;
      assert.equal(hostname, "mcp.example.com");
      return [
        { address: "93.184.216.34", family: 4 },
        { address: "2606:4700:4700::1111", family: 6 }
      ];
    },
    dispatcherFactory: options => {
      pinnedLookup = options.connect.lookup;
      return { close: async () => {} };
    },
    fetchImpl: async (_input, init) => {
      networkCalls += 1;
      passedDispatcher = init.dispatcher;
      passedRedirect = init.redirect;
      return new Response("{}");
    },
    clientFactory: async ({ fetchImpl }) => {
      await assert.rejects(
        async () => fetchImpl("https://attacker.example/mcp", {}),
        error => error.statusCode === 403
      );
      await fetchImpl("https://mcp.example.com/mcp", { redirect: "follow" });
      return fake;
    }
  });

  await connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } });

  const all = await new Promise((resolve, reject) => {
    pinnedLookup("mcp.example.com", { all: true }, (error, result) => {
      if (error) reject(error);
      else resolve(result);
    });
  });
  const ipv4 = await new Promise((resolve, reject) => {
    pinnedLookup("mcp.example.com", { family: 4 }, (error, address, family) => {
      if (error) reject(error);
      else resolve({ address, family });
    });
  });
  const ipv6 = await new Promise((resolve, reject) => {
    pinnedLookup("mcp.example.com", { family: 6 }, (error, address, family) => {
      if (error) reject(error);
      else resolve({ address, family });
    });
  });

  assert.deepEqual(all, [
    { address: "93.184.216.34", family: 4 },
    { address: "2606:4700:4700::1111", family: 6 }
  ]);
  assert.deepEqual(ipv4, { address: "93.184.216.34", family: 4 });
  assert.deepEqual(ipv6, { address: "2606:4700:4700::1111", family: 6 });
  assert.equal(dnsCalls, 1);
  assert.equal(networkCalls, 1);
  assert.ok(passedDispatcher);
  assert.equal(passedRedirect, "error");
});

test("MCP connector uses a dedicated Undici Agent by default", async () => {
  let passedDispatcher;
  const fake = fakeClient();
  const { connector } = setup({
    fetchImpl: async (_input, init) => {
      passedDispatcher = init.dispatcher;
      return new Response("{}");
    },
    clientFactory: async ({ fetchImpl }) => {
      await fetchImpl("https://mcp.example.com/mcp", {});
      return fake;
    }
  });

  await connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } });
  assert.ok(passedDispatcher instanceof Agent);
});

test("MCP connector fails closed when DNS lookup rejects", async () => {
  const { connector } = setup({
    lookupHost: async () => { throw new Error("DNS unavailable"); }
  });
  await assert.rejects(
    connector.discover({ connectionId: "connection-1", actor: { id: "president-1" } }),
    error => error.statusCode === 502
  );
});
