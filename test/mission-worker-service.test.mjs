import test from "node:test";
import assert from "node:assert/strict";
import { buildMissionPrompt, isValidMissionWorkerToken, processNextMissionRun, safeFailure } from "../src/application/mission-worker-service.mjs";

test("mission failure classification preserves definite provider rejections without retry ambiguity", () => {
  const rejected = safeFailure(Object.assign(new Error("Clé API refusée : vérifiez la clé et ses autorisations."), {
    providerRejected: true,
    providerStatusCode: 401,
    statusCode: 502
  }));
  assert.deepEqual(rejected, {
    status: "failed",
    code: "provider_rejected",
    summary: "Clé API refusée : vérifiez la clé et ses autorisations."
  });
  const uncertain = safeFailure(Object.assign(new Error("uncertain"), {
    idempotencyRequestId: "request-1",
    diagnosticCode: "ENOTFOUND"
  }));
  assert.equal(uncertain.status, "blocked");
  assert.equal(uncertain.code, "ai_reconciliation_required");
  assert.match(uncertain.summary, /domaine du fournisseur/);
});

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
  assert.ok(buildMissionPrompt({ title: "x".repeat(500), objective: "y".repeat(4000) }).length < 3700);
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
      ORCHESTRATION_PROVIDER: "openai",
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

test("worker blocks an ineligible queued mission without paid inference", async () => {
  let selectCount = 0;
  const statements = [];
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("SELECT r.id AS run_id")) {
            selectCount += 1;
            return [{
              run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
              assigned_agent_id: "agent-1", title: "Mission", objective: "Objectif",
              instructions: "", agent_name: "Agent", agent_active: false,
              has_runtime_identity: false, has_agent_budget: false, global_enabled: true
            }];
          }
          return [];
        }
      });
    },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database,
    workerId: "worker-test",
    env: {
      ORCHESTRATION_PROVIDER: "openai",
      ORCHESTRATION_DEFAULT_MODEL: "gpt-4.1-mini",
      OPENAI_API_KEY: "test-key",
      OPENAI_MODEL_PRICING_JSON: JSON.stringify({
        "gpt-4.1-mini": { inputRateMicroUsdPerMillion: 1, outputRateMicroUsdPerMillion: 1 }
      })
    },
    runInference: async () => { throw new Error("must not dispatch"); }
  });
  assert.equal(selectCount, 1);
  assert.equal(result.status, "blocked");
  assert.equal(result.code, "agent_inactive");
  assert.ok(statements.some(query => query.includes("mission.execution.blocked")));
});

test("worker blocks legacy direct OpenAI missions instead of falling back", async () => {
  let inferenceCalls = 0;
  const statements = [];
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("SELECT r.id AS run_id")) {
            return [{
              run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
              assigned_agent_id: "agent-1", title: "Mission", objective: "Construire un rapport",
              instructions: "Rester factuel", agent_name: "Agent",
              agent_active: true, ai_provider_connection_id: null,
              ai_provider_id: null, ai_model: null
            }];
          }
          return [];
        }
      });
    },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database,
    workerId: "worker-test",
    env: {
      ORCHESTRATION_PROVIDER: "openai",
      ORCHESTRATION_DEFAULT_MODEL: "gpt-4.1-mini",
      OPENAI_API_KEY: "test-key",
      OPENAI_MODEL_PRICING_JSON: JSON.stringify({
        "gpt-4.1-mini": { inputRateMicroUsdPerMillion: 1, outputRateMicroUsdPerMillion: 1 }
      })
    },
    runInference: async () => { inferenceCalls += 1; throw new Error("legacy inference must not run"); }
  });
  assert.equal(inferenceCalls, 0);
  assert.equal(result.status, "blocked");
  assert.equal(result.code, "ai_provider_not_configured");
  assert.ok(statements.some(query => query.includes("mission.execution.blocked")));
});

test("worker blocks a mission selecting a direct provider even when that connection exists", async () => {
  let inferenceCalls = 0;
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query) {
          if (query.includes("SELECT r.id AS run_id")) {
            return [{
              run_id: "run-2", mission_id: "mission-2", work_item_id: "work-2",
              assigned_agent_id: "agent-2", title: "Mission", objective: "Objectif",
              instructions: "", agent_name: "Agent", agent_active: true,
              ai_provider_connection_id: "44444444-4444-4444-8444-444444444444",
              ai_provider_id: "anthropic", ai_model: "claude-test"
            }];
          }
          return [];
        }
      });
    },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database, workerId: "worker-test", env: {},
    runInference: async () => { inferenceCalls += 1; throw new Error("direct provider must not run"); }
  });
  assert.equal(inferenceCalls, 0);
  assert.equal(result.status, "blocked");
  assert.equal(result.code, "ai_provider_not_allowed");
});

test("worker stays idle without a configured legacy provider when no mission is queued", async () => {
  const database = {
    async begin(callback) { return callback({ unsafe: async () => [] }); },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database, workerId: "worker-test", env: {},
    runInference: async () => { throw new Error("must not dispatch"); }
  });
  assert.deepEqual(result, { claimed: false, status: "idle" });
});

test("worker does not use an unsupported global provider as a fallback", async () => {
  const database = {
    async begin(callback) { return callback({ unsafe: async () => [] }); },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({
    database, workerId: "worker-test",
    env: { ORCHESTRATION_PROVIDER: "custom-123" },
    runInference: async () => { throw new Error("must not dispatch"); }
  });
  assert.deepEqual(result, { claimed: false, status: "idle" });
});
