import test from "node:test";
import assert from "node:assert/strict";
import { createIntegrationToolExecutor } from "../src/integrations/tool-runtime.mjs";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";
import { encryptSecret } from "../src/integrations/secret-vault.mjs";

const env = { INTEGRATION_VAULT_KEY: "a".repeat(64) };
const agentId = "11111111-1111-4111-8111-111111111111";
const secret = encryptSecret({ apiKey: "tavily-test-secret" }, env);
const row = {
  agent_id: agentId, agent_status: "active", tool_id: "22222222-2222-4222-8222-222222222222",
  provider_id: "tavily", tool_key: "web_search", enabled: true, provider_scopes: ["web_search"],
  granted: true, connection_id: "33333333-3333-4333-8333-333333333333",
  secret_ref: "44444444-4444-4444-8444-444444444444", ...secret
};

test("internal tool executor rechecks grants, decrypts the vault secret and audits the call", async () => {
  const calls = [];
  const database = { unsafe: async (query, values) => {
    calls.push({ query, values });
    return query.includes("SELECT a.id AS agent_id") ? [row] : [{ id: "audit" }];
  } };
  let adapterInput;
  const unregister = registerIntegrationAdapter("tavily", {
    test: async () => ({ ok: true }),
    execute: async input => { adapterInput = input; return { ok: true, output: { results: [{ title: "Docs" }] } }; }
  });
  try {
    const executor = createIntegrationToolExecutor({ database, env });
    const result = await executor.executeForAgent({
      agentId, toolKey: "web_search", input: { query: "official docs" },
      actorType: "president", actorId: "president-1", missionId: "mission-1", executionId: "execution-1"
    });
    assert.equal(adapterInput.secret.apiKey, "tavily-test-secret");
    assert.equal(result.provider, "tavily");
    assert.equal(result.output.results[0].title, "Docs");
    assert.match(calls[0].query, /integration_grants/);
    assert.match(calls[0].query, /integration_permissions/);
    assert.match(calls[0].query, /c.status='connected'/);
    assert.match(calls[1].query, /integration.tool.dispatch_requested/);
    assert.match(calls[2].query, /integration.tool.executed/);
  } finally {
    unregister();
  }
});

test("internal tool executor fails closed when the database grant is absent", async () => {
  let dispatched = false;
  const database = { unsafe: async () => [] };
  const unregister = registerIntegrationAdapter("tavily", {
    test: async () => ({ ok: true }),
    execute: async () => { dispatched = true; return { ok: true, output: {} }; }
  });
  try {
    const executor = createIntegrationToolExecutor({ database, env });
    await assert.rejects(executor.executeForAgent({
      agentId, toolKey: "web_search", input: { query: "official docs" }
    }), error => error.statusCode === 403);
    assert.equal(dispatched, false);
  } finally {
    unregister();
  }
});


test("fails closed when the pre-dispatch audit cannot be persisted", async () => {
  let dispatched = false;
  let queryCount = 0;
  const database = { unsafe: async query => {
    queryCount++;
    if (query.includes("SELECT a.id AS agent_id")) return [row];
    throw new Error("audit unavailable");
  } };
  const unregister = registerIntegrationAdapter("tavily", {
    test: async () => ({ ok: true }),
    execute: async () => { dispatched = true; return { ok: true, output: {} }; }
  });
  try {
    const executor = createIntegrationToolExecutor({ database, env });
    await assert.rejects(executor.executeForAgent({
      agentId, toolKey: "web_search", input: { query: "official docs" }
    }), /audit unavailable/);
    assert.equal(queryCount, 2);
    assert.equal(dispatched, false);
  } finally {
    unregister();
  }
});
