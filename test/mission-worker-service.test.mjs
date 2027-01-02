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
          if (query.includes("SELECT r.id AS run_id, r.mission_id, wi.id AS work_item_id") && !query.includes("a.name AS agent_name")) {
            selectCount += 1;
            return [{
              run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
              assigned_agent_id: "agent-1", title: "Mission", objective: "Objectif",
              instructions: "", agent_name: "Agent", agent_active: false,
              has_runtime_identity: false, has_agent_budget: false, global_enabled: true
            }];
          }
          if (query.includes("FROM missions WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "mission-1" }];
          if (query.includes("FROM orchestration_runs WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "run-1" }];
          if (query.includes("FROM orchestration_work_items WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "work-1" }];
          if (query.includes("WHERE r.id=$1 AND wi.id=$2 AND m.id=$3")) return [{
            run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
            assigned_agent_id: "agent-1", title: "Mission", objective: "Objectif",
            instructions: "", agent_name: "Agent", agent_active: false
          }];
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

test("worker completes one eligible mission and persists its actual cost", async () => {
  let inferenceCalls = 0;
  let transactions = 0;
  const statements = [];
  const database = {
    async begin(callback) {
      transactions += 1;
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("SELECT r.id AS run_id, r.mission_id")) {
            return [{
              run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
              assigned_agent_id: "agent-1", title: "Mission", objective: "Construire un rapport",
              instructions: "Rester factuel", agent_name: "Agent",
              agent_active: true, has_runtime_identity: true,
              has_agent_budget: true, global_enabled: true
            }];
          }
          if (query.includes("FROM missions WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "mission-1" }];
          if (query.includes("FROM orchestration_runs WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "run-1" }];
          if (query.includes("FROM orchestration_work_items WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "work-1" }];
          if (query.includes("WHERE r.id=$1 AND wi.id=$2 AND m.id=$3")) return [{
            run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
            assigned_agent_id: "agent-1", title: "Mission", objective: "Construire un rapport",
            instructions: "Rester factuel", agent_name: "Agent", agent_active: true,
            has_runtime_identity: true, has_agent_budget: true, global_enabled: true
          }];
          if (query.includes("FROM orchestration_runs WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "run-1" }];
          if (query.includes("FROM orchestration_work_items WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "work-1" }];
          if (query.includes("UPDATE orchestration_runs") && query.includes("status='running'")) return [{ id: "run-1" }];
          if (query.includes("UPDATE orchestration_work_items") && query.includes("status='running'")) return [{ id: "work-1" }];
          if (query.includes("UPDATE missions") && query.includes("status='in_progress'")) return [{ id: "mission-1" }];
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
    runInference: async input => {
      inferenceCalls += 1;
      assert.equal(input.agentId, "agent-1");
      assert.equal(input.missionId, "mission-1");
      assert.equal(input.idempotencyKey, "mission-work-work-1");
      assert.match(input.input, /Construire un rapport/);
      return { text: "Rapport terminé", model: input.model, usage: { inputTokens: 10, outputTokens: 20, costMicroUsd: 1500 } };
    }
  });
  assert.equal(inferenceCalls, 1);
  assert.equal(transactions, 2);
  assert.equal(result.status, "succeeded");
  assert.equal(result.result.text, "Rapport terminé");
  assert.ok(statements.some(query => query.includes("cost_amount=$3")));
  const missionLock = statements.findIndex(query => query.includes("FROM missions WHERE id=") && query.includes("FOR UPDATE"));
  const runLock = statements.findIndex(query => query.includes("FROM orchestration_runs WHERE id=") && query.includes("FOR UPDATE"));
  const itemLock = statements.findIndex(query => query.includes("FROM orchestration_work_items WHERE id=") && query.includes("FOR UPDATE"));
  assert.ok(missionLock >= 0 && missionLock < runLock && runLock < itemLock, "claim locks mission, run, then work item");
});

test("expired leases are finalized with mission-before-run-before-work-item lock order", async () => {
  const statements = [];
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("SELECT id, mission_id") && query.includes("lease_expires_at < now()")) {
            return [{ id: "run-expired", mission_id: "mission-expired" }];
          }
          if (query.includes("SELECT id FROM missions WHERE id=$1 FOR UPDATE SKIP LOCKED")) return [{ id: "mission-expired" }];
          if (query.includes("UPDATE orchestration_runs") && query.includes("worker_lease_expired")) return [{ id: "run-expired", mission_id: "mission-expired" }];
          if (query.includes("SELECT r.id AS run_id, r.mission_id, wi.id AS work_item_id")) return [];
          return [];
        }
      });
    },
    async unsafe() { return []; }
  };
  const result = await processNextMissionRun({ database, workerId: "worker-test", env: {} });
  assert.deepEqual(result, { claimed: false, status: "idle" });
  const missionLock = statements.findIndex(query => query.includes("SELECT id FROM missions WHERE id=$1 FOR UPDATE SKIP LOCKED"));
  const expireRun = statements.findIndex(query => query.includes("UPDATE orchestration_runs") && query.includes("worker_lease_expired"));
  const updateItems = statements.findIndex(query => query.includes("UPDATE orchestration_work_items") && query.includes("status='running'"));
  const updateMission = statements.findIndex(query => query.includes("UPDATE missions SET status='blocked'"));
  assert.ok(missionLock >= 0 && missionLock < expireRun && expireRun < updateItems && updateItems < updateMission);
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


test("worker does not report success or write a success audit after its mission was cancelled", async () => {
  let inferenceCalls = 0;
  const statements = [];
  let runLockCalls = 0;
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("SELECT r.id AS run_id, r.mission_id")) {
            return [{
              run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
              assigned_agent_id: "agent-1", title: "Mission", objective: "Construire un rapport",
              instructions: "", agent_name: "Agent", agent_active: true,
              ai_provider_connection_id: null, ai_provider_id: null, ai_model: null
            }];
          }
          if (query.includes("FROM missions WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "mission-1" }];
          if (query.includes("FROM orchestration_runs WHERE id=") && query.includes("FOR UPDATE")) { runLockCalls += 1; return runLockCalls === 1 ? [{ id: "run-1" }] : []; }
          if (query.includes("FROM orchestration_work_items WHERE id=") && query.includes("FOR UPDATE")) return [{ id: "work-1" }];
          if (query.includes("WHERE r.id=$1 AND wi.id=$2 AND m.id=$3")) return [{
            run_id: "run-1", mission_id: "mission-1", work_item_id: "work-1",
            assigned_agent_id: "agent-1", title: "Mission", objective: "Construire un rapport",
            instructions: "", agent_name: "Agent", agent_active: true
          }];
          if (query.includes("UPDATE orchestration_runs") && query.includes("status='running'")) return [{ id: "run-1" }];
          if (query.includes("UPDATE orchestration_work_items") && query.includes("status='running'")) return [{ id: "work-1" }];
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
    runInference: async () => {
      inferenceCalls += 1;
      return { text: "Réponse arrivée après annulation", model: "gpt-4.1-mini", usage: { costMicroUsd: 100 } };
    }
  });
  assert.equal(inferenceCalls, 1);
  assert.equal(result.status, "stale");
  assert.equal(statements.some(query => query.includes("mission.execution.succeeded")), false);
  assert.equal(statements.some(query => query.includes("UPDATE missions SET status='completed'")), false);
});
