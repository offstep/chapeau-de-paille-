import test from "node:test";
import assert from "node:assert/strict";
import { buildMissionPrompt, isValidMissionWorkerToken, processNextMissionRun } from "../src/application/mission-worker-service.mjs";

test("worker token comparison rejects missing, short and unequal tokens", () => {
  assert.equal(isValidMissionWorkerToken("", "x"), false);
  assert.equal(isValidMissionWorkerToken("short", "short"), false);
  assert.equal(isValidMissionWorkerToken("a".repeat(40), "b".repeat(40)), false);
  assert.equal(isValidMissionWorkerToken("a".repeat(40), "a".repeat(40)), true);
});

test("mission prompt is bounded and does not claim external actions", () => {
  const prompt = buildMissionPrompt({
    title: "Mission",
    objective: "Construire un rapport",
    instructions: "Ne pas envoyer d'e-mail."
  });
  assert.match(prompt, /Construire un rapport/);
  assert.match(prompt, /N'affirme jamais avoir réalisé une action externe/);
  assert.match(prompt, /Ne pas envoyer d'e-mail/);
  assert.ok(buildMissionPrompt({ title: "x".repeat(500), objective: "y".repeat(4000) }).length < 3400);
});

test("worker reports idle without dispatching when queue is empty", async () => {
  const database = {
    async begin(callback) {
      return callback({ unsafe: async () => [] });
    },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database,
    workerId: "worker-test",
    env: {
      ORCHESTRATION_DEFAULT_MODEL: "gpt-4.1-mini",
      OPENAI_API_KEY: "test-key",
      OPENAI_MODEL_PRICING_JSON: JSON.stringify({
        "gpt-4.1-mini": { inputRateMicroUsdPerMillion: 1, outputRateMicroUsdPerMillion: 1 }
      })
    },
    runInference: async () => { throw new Error("must not dispatch"); }
  });
  assert.deepEqual(result, { claimed: false, status: "idle" });
});
