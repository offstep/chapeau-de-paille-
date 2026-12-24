import test from "node:test";
import assert from "node:assert/strict";
import { createInferenceGateway } from "../src/ai/inference-gateway.mjs";

const request = {
  agentId: "11111111-1111-4111-8111-111111111111",
  missionId: "22222222-2222-4222-8222-222222222222",
  model: "gpt-test",
  input: { instructions: "test" },
  maxOutputTokens: 128,
  idempotencyKey: "execution-step-1"
};

test("keeps live inference disabled unless the server enables the feature", async () => {
  let calls = 0;
  const gateway = createInferenceGateway({ enabled: false, allowedModels: ["gpt-test"], runOpenAi: async () => { calls++; } });
  await assert.rejects(gateway.run(request), error => error.statusCode === 503);
  assert.equal(calls, 0);
});

test("allows only OpenAI and server-allowlisted models", async () => {
  const calls = [];
  const gateway = createInferenceGateway({
    enabled: true,
    allowedModels: ["gpt-test"],
    runOpenAi: async input => { calls.push(input); return { text: "ok" }; }
  });
  await assert.rejects(gateway.run({ ...request, provider: "anthropic" }), error => error.statusCode === 403);
  await assert.rejects(gateway.run({ ...request, model: "unapproved-model" }), error => error.statusCode === 403);
  assert.equal(calls.length, 0);
  assert.deepEqual(await gateway.run(request), { text: "ok" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, "gpt-test");
  assert.equal(calls[0].idempotencyKey, "execution-step-1");
});

test("requires a configured model allowlist and inference implementation", () => {
  assert.throws(() => createInferenceGateway({ enabled: true, allowedModels: [] }), /allowlist/i);
  assert.throws(() => createInferenceGateway({ enabled: true, allowedModels: ["gpt-test"], runOpenAi: null }), /implementation/i);
});
