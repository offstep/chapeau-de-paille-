import test from "node:test";
import assert from "node:assert/strict";
import { createApinexAdapter } from "../src/integrations/apinex-adapter.mjs";

const secret = { apiKey: "apinex-test-key-123" };
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status,
  headers: { "content-type": "application/json" }
});

test("connection test uses the fixed APInex models endpoint and bearer authentication", async () => {
  let observed;
  const adapter = createApinexAdapter({
    fetchImpl: async (url, init) => {
      observed = { url, init };
      return json({ data: [{ id: "free/model-a" }, { id: "paid/model-b" }] });
    }
  });
  const result = await adapter.test({ secret });
  assert.equal(result.ok, true);
  assert.equal(result.modelCount, 2);
  assert.equal(observed.url, "https://api.apinex.bond/v1/models");
  assert.equal(observed.init.headers.authorization, "Bearer " + secret.apiKey);
  assert.equal(observed.init.redirect, "error");
});

test("catalogue classifies free and paid models from APInex model IDs", async () => {
  const adapter = createApinexAdapter({
    fetchImpl: async () => json({ data: [
      { id: "free/model-a", name: "Free A" },
      { id: "provider/model-b", name: "Paid B" },
      { id: "invalid", name: "" },
      null
    ] })
  });
  assert.deepEqual(await adapter.listModels({ secret }), [
    { id: "free/model-a", name: "Free A", tier: "free", available: true },
    { id: "provider/model-b", name: "Paid B", tier: "paid", available: true },
    { id: "invalid", name: "invalid", tier: "paid", available: true }
  ]);
});

test("generation uses OpenAI-compatible APInex chat completions endpoint", async () => {
  let observed;
  const adapter = createApinexAdapter({
    fetchImpl: async (url, init) => {
      observed = { url, init };
      return json({
        id: "req-1",
        choices: [{ message: { content: "Bonjour" } }],
        usage: { prompt_tokens: 12, completion_tokens: 8 }
      });
    }
  });
  const result = await adapter.execute({
    toolKey: "generate_text",
    input: { model: "free/model-a", prompt: "Bonjour", maxOutputTokens: 100 },
    secret
  });
  assert.equal(observed.url, "https://api.apinex.bond/v1/chat/completions");
  assert.equal(observed.init.method, "POST");
  assert.deepEqual(JSON.parse(observed.init.body), {
    model: "free/model-a",
    messages: [{ role: "user", content: "Bonjour" }],
    max_tokens: 100
  });
  assert.equal(result.ok, true);
  assert.equal(result.output.text, "Bonjour");
  assert.deepEqual(result.usage, { prompt_tokens: 12, completion_tokens: 8 });
  assert.equal(result.diagnostic.responseId, "req-1");
});

test("adapter rejects unsupported tools and malformed generation input without network access", async () => {
  let calls = 0;
  const adapter = createApinexAdapter({ fetchImpl: async () => { calls++; return json({}); } });
  assert.equal((await adapter.execute({ toolKey: "web_search", input: {}, secret })).statusCode, 400);
  assert.equal((await adapter.execute({ toolKey: "generate_text", input: { model: "x", prompt: "" }, secret })).statusCode, 400);
  assert.equal(calls, 0);
});

test("missing API key fails closed", async () => {
  const adapter = createApinexAdapter({ fetchImpl: async () => json({ data: [] }) });
  const result = await adapter.test({ secret: {} });
  assert.equal(result.ok, false);
  assert.match(result.message, /coffre-fort/);
});

test("provider errors are normalized without leaking response bodies", async () => {
  const adapter = createApinexAdapter({ fetchImpl: async () => json({ error: { message: "private detail" } }, 429) });
  const result = await adapter.execute({
    toolKey: "generate_text",
    input: { model: "free/model-a", prompt: "hello" },
    secret
  });
  assert.equal(result.ok, false);
  assert.equal(result.statusCode, 429);
  assert.doesNotMatch(result.message, /private detail/);
});
