import test from "node:test";
import assert from "node:assert/strict";
import { runOpenAiForAgent } from "../src/ai/openai-runtime.mjs";

const agentId = "11111111-1111-4111-8111-111111111111";
const pricingByModel = { "gpt-test": { inputRateMicroUsdPerMillion: 1_000_000, outputRateMicroUsdPerMillion: 2_000_000 } };
function fakeDb({ reserveFails = false, settleFails = false } = {}) {
  const calls = [];
  return { calls, async unsafe(query, params) {
    calls.push({ query, params });
    if (query.includes("reserve_ai_usage")) {
      if (reserveFails) throw new Error("Global AI usage budget exceeded");
      return [{ reservation_id: "22222222-2222-4222-8222-222222222222" }];
    }
    if (query.includes("settle_ai_usage_reservation") && settleFails) throw new Error("db unavailable");
    return [];
  } };
}
const base = { agentId, model: "gpt-test", input: "hello", maxOutputTokens: 100, env: { OPENAI_API_KEY: "server-secret" }, pricingByModel };

test("reserves quota, calls OpenAI once and settles actual usage", async () => {
  const db = fakeDb();
  let calls = 0;
  const result = await runOpenAiForAgent({ ...base, database: db, fetchImpl: async (url, init) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(init.headers.authorization, "Bearer server-secret");
    assert.equal(JSON.parse(init.body).store, false);
    return { ok: true, json: async () => ({ id: "resp_123", model: "gpt-test", output_text: "done", usage: { input_tokens: 12, output_tokens: 8 } }) };
  } });
  assert.equal(calls, 1);
  assert.equal(result.id, "resp_123");
  assert.equal(result.model, "gpt-test");
  assert.equal(result.text, "done");
  assert.deepEqual(result.usage, { inputTokens: 12, outputTokens: 8, costMicroUsd: 28 });
  assert.equal(db.calls.length, 2);
  assert.match(db.calls[0].query, /reserve_ai_usage/);
  assert.match(db.calls[1].query, /settle_ai_usage_reservation/);
});
test("does not call provider when quota reservation is denied", async () => {
  const db = fakeDb({ reserveFails: true });
  let calls = 0;
  await assert.rejects(runOpenAiForAgent({ ...base, database: db, fetchImpl: async () => { calls++; } }), error => error.statusCode === 429);
  assert.equal(calls, 0);
});
test("releases reservation when provider returns an error", async () => {
  const db = fakeDb();
  await assert.rejects(runOpenAiForAgent({ ...base, database: db, fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({ error: { message: "rate limit", code: "rate_limit_exceeded" } }) }) }), error => error.statusCode === 429);
  assert.equal(db.calls.length, 2);
  assert.match(db.calls[1].query, /release_ai_usage_reservation/);
});
test("keeps reservation for reconciliation if settlement fails after provider success", async () => {
  const db = fakeDb({ settleFails: true });
  await assert.rejects(runOpenAiForAgent({ ...base, database: db, fetchImpl: async () => ({ ok: true, json: async () => ({ id: "resp_456", usage: { input_tokens: 1, output_tokens: 1 } }) }) }), error => error.statusCode === 503 && Boolean(error.reservationId));
  assert.equal(db.calls.length, 2);
  assert.match(db.calls[1].query, /settle_ai_usage_reservation/);
});
test("rejects missing key, invalid identity and missing model pricing before provider call", async () => {
  const db = fakeDb();
  await assert.rejects(runOpenAiForAgent({ ...base, agentId: "bad", database: db }), error => error.statusCode === 403);
  await assert.rejects(runOpenAiForAgent({ ...base, env: {}, database: db }), /OPENAI_API_KEY/);
  await assert.rejects(runOpenAiForAgent({ ...base, pricingByModel: {}, database: db }), error => error.statusCode === 503);
  assert.equal(db.calls.length, 0);
});

test("treats disabled per-agent quota as a policy denial", async () => {
  const db = { async unsafe(query) {
    if (query.includes("reserve_ai_usage")) throw new Error("AI usage is disabled for this agent");
    return [];
  } };
  await assert.rejects(
    runOpenAiForAgent({ ...base, database: db, fetchImpl: async () => { throw new Error("must not call provider"); } }),
    error => error.statusCode === 429
  );
});
