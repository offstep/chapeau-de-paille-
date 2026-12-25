import test from "node:test";
import assert from "node:assert/strict";
import { loadSkillCatalog } from "../src/skills/registry.mjs";
import { createInMemoryRunStore, createSkillRuntime } from "../src/skills/runtime.mjs";

const rootDir = process.cwd();
const catalog = await loadSkillCatalog({ rootDir });
const president = { role: "president", actorId: "president-1" };

test("charge une compétence et transmet ses instructions à l'adaptateur sans outils", async () => {
  let received;
  const runtime = createSkillRuntime({
    catalog,
    executor: async (request) => {
      received = request;
      return { summary: "Analyse produite", recommendations: [] };
    }
  });
  const run = await runtime.run({
    skillId: "customer-acquisition",
    input: { objective: "Identifier un segment client", budget: 0 },
    actor: { role: "ceo", actorId: "ceo-1" }
  });
  assert.equal(run.status, "succeeded");
  assert.equal(received.skill.id, "customer-acquisition");
  assert.match(received.instructions, /Tests d'acceptation/);
  assert.equal(received.policy.toolsAvailable, false);
  assert.equal(received.policy.externalEffectsAllowed, false);
  assert.equal(run.mode, "evaluation");
});

test("refuse un skill inconnu et un skill rejeté", async () => {
  const runtime = createSkillRuntime({ catalog, executor: async () => ({ ok: true }) });
  await assert.rejects(runtime.run({ skillId: "missing-skill", input: {} }), { code: "SKILL_NOT_FOUND" });
  const rejectedCatalog = { get: () => ({ id: "bad-skill", version: "1.0.0", status: "rejected" }) };
  const rejectedRuntime = createSkillRuntime({ catalog: rejectedCatalog, executor: async () => ({}) });
  await assert.rejects(rejectedRuntime.run({ skillId: "bad-skill", input: {} }), { code: "SKILL_REJECTED" });
});

test("interdit le mode production pour un skill non intégré", async () => {
  const runtime = createSkillRuntime({ catalog, executor: async () => ({ ok: true }) });
  await assert.rejects(runtime.run({
    skillId: "customer-acquisition", input: {}, mode: "production",
    actor: president,
    approval: { approved: true, skillId: "customer-acquisition", approvedBy: president.actorId, approvedAt: new Date().toISOString() }
  }), { code: "SKILL_NOT_INTEGRATED" });
});

test("un skill intégré exige une approbation présidentielle liée au skill", async () => {
  const integratedCatalog = { get: (id) => ({ ...catalog.get(id), status: "integrated" }) };
  const runtime = createSkillRuntime({ catalog: integratedCatalog, executor: async () => ({ ok: true }) });
  await assert.rejects(runtime.run({
    skillId: "customer-acquisition", input: {}, mode: "production", actor: president
  }), { code: "PRESIDENTIAL_APPROVAL_REQUIRED" });
  const result = await runtime.run({
    skillId: "customer-acquisition", input: {}, mode: "production", actor: president,
    approval: {
      approved: true, skillId: "customer-acquisition",
      approvedBy: president.actorId, approvedAt: new Date().toISOString()
    }
  });
  assert.equal(result.status, "succeeded");
});

test("idempotence : une même clé et entrée ne relance pas l'adaptateur", async () => {
  let calls = 0;
  const runtime = createSkillRuntime({ catalog, executor: async () => ({ call: ++calls }) });
  const args = { skillId: "customer-acquisition", input: { goal: "x" }, idempotencyKey: "same-key-0001" };
  const first = await runtime.run(args);
  const second = await runtime.run(args);
  assert.equal(calls, 1);
  assert.equal(first.id, second.id);
  await assert.rejects(runtime.run({ ...args, input: { goal: "different" } }), { code: "IDEMPOTENCY_CONFLICT" });
});

test("une course concurrente sur la même clé ne lance l'adaptateur qu'une fois", async () => {
  let calls = 0;
  const store = createInMemoryRunStore();
  const runtime = createSkillRuntime({
    catalog, store,
    executor: async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 5));
      return { ok: true };
    }
  });
  const args = {
    skillId: "customer-acquisition",
    input: { objective: "same" },
    idempotencyKey: "parallel-key-0001"
  };
  const [first, second] = await Promise.all([runtime.run(args), runtime.run(args)]);
  assert.equal(calls, 1);
  assert.equal(first.id, second.id);
});

test("enregistre un échec sans exposer le message brut de l'adaptateur", async () => {
  const store = createInMemoryRunStore();
  const runtime = createSkillRuntime({ catalog, store, executor: async () => { throw new Error("private stack trace"); } });
  let failedRun;
  try {
    await runtime.run({ skillId: "customer-acquisition", input: {} });
  } catch (error) {
    failedRun = await runtime.getRun(error.runId);
  }
  assert.equal(failedRun.status, "failed");
  assert.equal(failedRun.error.message.includes("private stack trace"), false);
});

test("refuse les entrées trop grandes et les exécutions déjà annulées", async () => {
  const runtime = createSkillRuntime({ catalog, executor: async () => ({ ok: true }), maxInputBytes: 20 });
  await assert.rejects(runtime.run({ skillId: "customer-acquisition", input: { content: "x".repeat(100) } }), { code: "INPUT_TOO_LARGE" });
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runtime.run({
    skillId: "customer-acquisition", input: {}, signal: controller.signal
  }), { code: "RUN_CANCELLED" });
});

test("timeout : interrompt l'adaptateur et marque le run en échec", async () => {
  const runtime = createSkillRuntime({
    catalog, timeoutMs: 10,
    executor: async () => new Promise(() => {})
  });
  await assert.rejects(runtime.run({ skillId: "customer-acquisition", input: {} }), { code: "RUN_TIMEOUT" });
});
