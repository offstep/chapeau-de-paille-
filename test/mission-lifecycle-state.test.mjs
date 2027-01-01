import test from "node:test";
import assert from "node:assert/strict";
import { restoredMissionStatus } from "../src/application/command-center-service.mjs";

test("mission restore preserves the previous state when it is still valid", () => {
  for (const status of ["draft", "proposed", "approved", "blocked", "completed", "failed", "cancelled", "archived"]) {
    assert.equal(restoredMissionStatus({ previousStatus: status, result: null }), status);
  }
});

test("mission restore does not revive an in-progress state after its work was cancelled", () => {
  assert.equal(restoredMissionStatus({ previousStatus: "in_progress", result: null }), "proposed");
});

test("mission restore falls back safely when no valid lifecycle state exists", () => {
  assert.equal(restoredMissionStatus({ previousStatus: "deleted", result: { text: "done" } }), "completed");
  assert.equal(restoredMissionStatus({ previousStatus: "unknown", result: null }), "proposed");
});
