import test from "node:test";
import assert from "node:assert/strict";
import { enforceIntegrationRateLimit } from "../src/security/integration-rate-limit.mjs";

test("integration rate limiter hashes identities and allows requests within the minute", async () => {
  const calls = [];
  const sql = { unsafe: async (query, values) => {
    calls.push({ query, values });
    return [{ request_count: calls.length }];
  }};
  const first = await enforceIntegrationRateLimit(sql, { actorId: "actor-1", connectionId: "conn-1", action: "test" });
  assert.equal(first.limit, 8);
  assert.equal(first.remaining, 7);
  assert.equal(calls[0].values[0].length, 64);
  assert.equal(calls[0].values[0].includes("actor-1"), false);
});

test("integration rate limiter rejects the ninth request in the same minute", async () => {
  const sql = { unsafe: async () => [{ request_count: 9 }] };
  await assert.rejects(
    enforceIntegrationRateLimit(sql, { actorId: "actor-1", connectionId: "conn-1", action: "models" }),
    error => error.statusCode === 429 && error.retryAfterSeconds === 60
  );
});

test("integration rate limiter accepts direct mission execution in its own bucket", async () => {
  const keys = [];
  const sql = { unsafe: async (_query, values) => { keys.push(values[0]); return [{ request_count: 1 }]; } };
  await enforceIntegrationRateLimit(sql, { actorId: "agent:agent-1", connectionId: "conn-1", action: "direct" });
  await enforceIntegrationRateLimit(sql, { actorId: "agent:agent-1", connectionId: "conn-1", action: "models" });
  assert.equal(keys.length, 2);
  assert.notEqual(keys[0], keys[1]);
  assert.equal(keys[0].length, 64);
});

test("integration rate limiter rejects unknown actions and invalid contexts", async () => {
  await assert.rejects(enforceIntegrationRateLimit({ unsafe() {} }, { actorId: "a", connectionId: "c", action: "unknown" }), { statusCode: 400 });
  await assert.rejects(enforceIntegrationRateLimit({ unsafe() {} }, { actorId: "", connectionId: "c", action: "test" }), { statusCode: 400 });
});
