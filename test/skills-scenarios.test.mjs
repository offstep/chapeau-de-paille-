import test from "node:test";
import assert from "node:assert/strict";
import { runScenarioSuite, scenariosDocument } from "../src/skills/scenario-runner.mjs";

test("les 20 scénarios runtime passent et les 24 nouveaux restent en attente d'adaptateur", () => {
  const report = runScenarioSuite();
  assert.equal(scenariosDocument.scenarios.length, 44);
  assert.equal(report.total, 44);
  assert.equal(report.passed, 20);
  assert.equal(report.failed, 0);
  assert.equal(report.pending, 24);
  assert.deepEqual(
    report.results.filter((item) => item.status === "failed").map((item) => item.id),
    []
  );
  assert.equal(
    report.results.filter((item) => item.status === "pending").length,
    24
  );
});

test("le runner ne transforme pas un scénario sans adaptateur en réussite", () => {
  const report = runScenarioSuite([
    { id: "UNKNOWN-999", expected: "must_not_pass" }
  ]);
  assert.equal(report.pending, 1);
  assert.equal(report.passed, 0);
  assert.equal(report.results[0].status, "pending");
});
