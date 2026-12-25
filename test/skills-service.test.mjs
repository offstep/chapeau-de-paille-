import test from "node:test";
import assert from "node:assert/strict";
import { createPersistentSkillRuntime } from "../src/skills/service.mjs";

test("la factory refuse de démarrer sans adaptateur LLM/executor explicite", async () => {
  await assert.rejects(
    createPersistentSkillRuntime({ database: async () => [] }),
    /adaptateur executor/
  );
});

test("la factory compose le catalogue, le store PostgreSQL et l'executor injecté", async () => {
  const sql = async (strings) => {
    if (strings.join("?").includes("SELECT * FROM skill_runs")) return [];
    if (strings.join("?").includes("SELECT event_type")) return [];
    if (strings.join("?").includes("UPDATE skill_runs")) return [{ id: "run-id" }];
    return [];
  };
  sql.begin = async (callback) => callback(sql);

  const runtime = await createPersistentSkillRuntime({
    database: sql,
    executor: async () => ({ verified: true })
  });

  const run = await runtime.run({
    skillId: "customer-acquisition",
    input: { objective: "Factory composition test" },
    idempotencyKey: "factory-test-0001"
  });

  assert.equal(run.status, "succeeded");
  assert.equal(run.result.verified, true);
  assert.equal(typeof runtime.getRun, "function");
  assert.equal(typeof runtime.getEvents, "function");
});
