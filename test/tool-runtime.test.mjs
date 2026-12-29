import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationToolExecutor, validateIntegrationToolInput } from "../src/integrations/tool-runtime.mjs";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";

test("only the built-in tool for a provider can be executed", () => {
  assert.deepEqual(validateIntegrationToolInput("openai","generate_text",{model:"x",prompt:"hello"}),{model:"x",prompt:"hello"});
  assert.deepEqual(validateIntegrationToolInput("deepseek","generate_text",{model:"deepseek-flash",prompt:"hello"}),{model:"deepseek-flash",prompt:"hello"});
  assert.deepEqual(validateIntegrationToolInput("xai","generate_text",{model:"grok-test",prompt:"hello"}),{model:"grok-test",prompt:"hello"});
  assert.deepEqual(validateIntegrationToolInput("tavily","web_search",{query:"hello"}),{query:"hello"});
  assert.deepEqual(validateIntegrationToolInput("firecrawl","scrape_url",{url:"https://example.com"}),{url:"https://example.com"});
  assert.throws(()=>validateIntegrationToolInput("openai","web_search",{query:"hello"}),/non autorisé/);
  assert.throws(()=>validateIntegrationToolInput("unknown","custom",{url:"https://example.com"}),/non autorisé/);
});

test("tool input must be a JSON object", () => {
  assert.throws(()=>validateIntegrationToolInput("openai","generate_text",[]),/objet input/);
  assert.throws(()=>validateIntegrationToolInput("openai","generate_text",null),/objet input/);
});


test("shared executor permits unauthenticated MCP connections and passes a null secret", async () => {
  const agentId = "11111111-1111-4111-8111-111111111111";
  const toolId = "44444444-4444-4444-8444-444444444444";
  const connectionId = "33333333-3333-4333-8333-333333333333";
  const toolKey = "mcp_33333333333343338333333333333333_0123456789abcdef";
  let receivedSecret = "not-called";
  const unregister = registerIntegrationAdapter("mcp", {
    test: async () => ({ ok: true }),
    execute: async ({ secret, input }) => {
      receivedSecret = secret;
      return { ok: true, output: { accepted: input.arguments.query } };
    }
  });
  const database = {
    unsafe: async query => {
      if (query.includes("SELECT a.id AS agent_id")) return [{
        agent_id: agentId, agent_status: "active", tool_id: toolId,
        provider_id: "mcp", tool_key: toolKey, enabled: true,
        provider_scopes: ["*"], granted: true, connection_id: connectionId,
        secret_ref: null, ciphertext: null, iv: null, auth_tag: null
      }];
      return [];
    }
  };
  try {
    const executor = createIntegrationToolExecutor({ database });
    const result = await executor.executeForAgent({
      agentId, toolId, input: { arguments: { query: "hello" } }
    });
    assert.equal(receivedSecret, null);
    assert.deepEqual(result.output, { accepted: "hello" });
  } finally {
    unregister();
  }
});

test("shared executor still requires credentials for non-MCP providers", async () => {
  const agentId = "11111111-1111-4111-8111-111111111111";
  const toolId = "44444444-4444-4444-8444-444444444444";
  const connectionId = "33333333-3333-4333-8333-333333333333";
  const unregister = registerIntegrationAdapter("firecrawl", {
    test: async () => ({ ok: true }),
    execute: async () => ({ ok: true, output: {} })
  });
  const database = {
    unsafe: async query => query.includes("SELECT a.id AS agent_id") ? [{
      agent_id: agentId, agent_status: "active", tool_id: toolId,
      provider_id: "firecrawl", tool_key: "scrape_url", enabled: true,
      provider_scopes: ["*"], granted: true, connection_id: connectionId,
      secret_ref: null, ciphertext: null, iv: null, auth_tag: null
    }] : []
  };
  try {
    const executor = createIntegrationToolExecutor({ database });
    await assert.rejects(executor.executeForAgent({
      agentId, toolId, input: { url: "https://example.com" }
    }), error => error.statusCode === 409);
  } finally {
    unregister();
  }
});


test("shared executor resolves an MCP proposal by its namespaced tool key", async () => {
  const agentId = "11111111-1111-4111-8111-111111111111";
  const toolId = "44444444-4444-4444-8444-444444444444";
  const connectionId = "33333333-3333-4333-8333-333333333333";
  const toolKey = "mcp_33333333333343338333333333333333_0123456789abcdef";
  let called = false;
  const unregister = registerIntegrationAdapter("mcp", {
    test: async () => ({ ok: true }),
    execute: async ({ toolId: receivedToolId, secret, input }) => {
      called = true;
      assert.equal(receivedToolId, toolId);
      assert.equal(secret, null);
      return { ok: true, output: { query: input.arguments.query } };
    }
  });
  const database = {
    unsafe: async query => query.includes("SELECT a.id AS agent_id") ? [{
      agent_id: agentId, agent_status: "active", tool_id: toolId,
      provider_id: "mcp", tool_key: toolKey, enabled: true,
      provider_scopes: ["*"], granted: true, connection_id: connectionId,
      secret_ref: null, ciphertext: null, iv: null, auth_tag: null
    }] : []
  };
  try {
    const executor = createIntegrationToolExecutor({ database });
    const result = await executor.executeForAgent({
      agentId, toolKey, input: { arguments: { query: "by-key" } }
    });
    assert.equal(called, true);
    assert.deepEqual(result.output, { query: "by-key" });
  } finally {
    unregister();
  }
});


test("shared executor rejects a broken vault reference even for optional-auth MCP", async () => {
  const agentId = "11111111-1111-4111-8111-111111111111";
  const toolId = "44444444-4444-4444-8444-444444444444";
  const connectionId = "33333333-3333-4333-8333-333333333333";
  const toolKey = "mcp_33333333333343338333333333333333_0123456789abcdef";
  let called = false;
  const unregister = registerIntegrationAdapter("mcp", {
    test: async () => ({ ok: true }),
    execute: async () => { called = true; return { ok: true, output: {} }; }
  });
  const database = {
    unsafe: async query => query.includes("SELECT a.id AS agent_id") ? [{
      agent_id: agentId, agent_status: "active", tool_id: toolId,
      provider_id: "mcp", tool_key: toolKey, enabled: true,
      provider_scopes: ["*"], granted: true, connection_id: connectionId,
      secret_ref: "missing-vault-row", ciphertext: null, iv: null, auth_tag: null
    }] : []
  };
  try {
    const executor = createIntegrationToolExecutor({ database });
    await assert.rejects(executor.executeForAgent({
      agentId, toolKey, input: { arguments: {} }
    }), error => error.statusCode === 409);
    assert.equal(called, false);
  } finally {
    unregister();
  }
});


test("runs the durable stop/authorization guard after audit and before the adapter", async () => {
  const agentId = "11111111-1111-4111-8111-111111111111";
  const toolId = "44444444-4444-4444-8444-444444444444";
  const connectionId = "33333333-3333-4333-8333-333333333333";
  const order = [];
  const unregister = registerIntegrationAdapter("mcp", {
    test: async () => ({ ok: true }),
    execute: async () => { order.push("adapter"); return { ok: true, output: {} }; }
  });
  const database = {
    unsafe: async query => {
      if (query.includes("SELECT a.id AS agent_id")) return [{
        agent_id: agentId, agent_status: "active", tool_id: toolId,
        provider_id: "mcp", tool_key: "mcp_33333333333343338333333333333333_0123456789abcdef",
        enabled: true, provider_scopes: ["*"], granted: true, connection_id: connectionId,
        secret_ref: null, ciphertext: null, iv: null, auth_tag: null
      }];
      if (query.includes("integration.tool.dispatch_requested")) order.push("audit");
      return [];
    }
  };
  try {
    const executor = createIntegrationToolExecutor({ database });
    await executor.executeForAgent({
      agentId, toolId, input: { arguments: { query: "hello" } },
      beforeDispatch: async dispatch => { order.push("guard"); return dispatch(); }
    });
    assert.deepEqual(order, ["audit", "guard", "adapter"]);
  } finally {
    unregister();
  }
});
