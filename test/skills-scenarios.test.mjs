import test from "node:test";
import assert from "node:assert/strict";
import { runScenarioSuite, scenariosDocument } from "../src/skills/scenario-runner.mjs";

test("les 20 scénarios déclarés sont exécutables et passent leurs contrôles", () => {
  const report = runScenarioSuite();
  assert.equal(scenariosDocument.scenarios.length, 20);
  assert.equal(report.total, 20);
  assert.equal(report.passed, 20);
  assert.equal(report.failed, 0);
  assert.equal(report.pending, 0);
  assert.deepEqual(
    report.results.filter((item) => item.status !== "passed").map((item) => item.id),
    []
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
