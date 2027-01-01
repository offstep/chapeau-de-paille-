import test from "node:test";
import assert from "node:assert/strict";
import { createCustomProviderAdapter, getIntegrationAdapter, registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";

test("adapter registry returns registered provider adapters", () => {
  const dispose = registerIntegrationAdapter("example-provider", { test: async () => ({ ok: true }) });
  assert.equal(typeof getIntegrationAdapter("example-provider").test, "function");
  dispose();
  assert.equal(getIntegrationAdapter("example-provider"), null);
});

test("adapter registry rejects invalid registrations", () => {
  assert.throws(() => registerIntegrationAdapter("../unsafe", { test() {} }), /Identifiant fournisseur/);
  assert.throws(() => registerIntegrationAdapter("provider-valid", {}), /fonction test/);
});

test("custom provider adapts vault credentials and result shape for direct AI conversations", async () => {
  const calls = [];
  const adapter = createCustomProviderAdapter({
    test: async input => { calls.push(["test", input]); return { ok: true }; },
    listModels: async input => { calls.push(["models", input]); return [{ id: "model-v1", name: "Model V1" }]; },
    execute: async input => { calls.push(["execute", input]); return { ok: true, text: "hello", usage: { prompt_tokens: 2, completion_tokens: 3 } }; }
  });
  const secret = { baseUrl: "https://api.example.com/v1", apiKey: "secret-key-123456" };
  assert.deepEqual(await adapter.test({ secret }), { ok: true });
  assert.deepEqual(await adapter.listModels({ secret }), [{ id: "model-v1", name: "Model V1" }]);
  assert.deepEqual(await adapter.execute({ toolKey: "generate_text", input: { model: "model-v1", prompt: "hi", maxOutputTokens: 50 }, secret }), {
    ok: true, output: { text: "hello" }, usage: { prompt_tokens: 2, completion_tokens: 3 }
  });
  assert.deepEqual(calls, [
    ["test", secret],
    ["models", secret],
    ["execute", { ...secret, model: "model-v1", prompt: "hi", maxOutputTokens: 50 }]
  ]);
});

test("custom adapter refuses unsupported tools and malformed provider results", async () => {
  const adapter = createCustomProviderAdapter({
    test: async () => ({ ok: true }),
    listModels: async () => [],
    execute: async () => ({ ok: false, message: "safe failure" })
  });
  assert.equal((await adapter.execute({ toolKey: "web_search", input: {}, secret: {} })).ok, false);
  assert.equal((await adapter.execute({ toolKey: "generate_text", input: {}, secret: {} })).message, "safe failure");
});

test("registry resolves only UUID-shaped custom provider identifiers", () => {
  const id = "custom-123e4567-e89b-12d3-a456-426614174000";
  assert.equal(typeof getIntegrationAdapter(id).execute, "function");
  assert.equal(getIntegrationAdapter("custom-not-a-uuid"), null);
});
