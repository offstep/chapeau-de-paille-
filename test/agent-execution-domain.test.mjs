import test from "node:test";
import assert from "node:assert/strict";
import { evaluateExecutionLimits, transitionExecution } from "../src/domain/agent-execution.mjs";

test("enforces the execution lifecycle and rejects invalid transitions", () => {
  assert.equal(transitionExecution("queued", "running"), "running");
  assert.equal(transitionExecution("running", "awaiting_approval"), "awaiting_approval");
  assert.equal(transitionExecution("awaiting_approval", "running"), "running");
  assert.equal(transitionExecution("running", "completed"), "completed");
  assert.throws(() => transitionExecution("completed", "running"), error => error.statusCode === 409);
  assert.throws(() => transitionExecution("queued", "completed"), error => error.statusCode === 409);
});

test("allows stop from non-terminal states and keeps terminal states immutable", () => {
  assert.equal(transitionExecution("queued", "stopped"), "stopped");
  assert.equal(transitionExecution("running", "stopped"), "stopped");
  assert.equal(transitionExecution("awaiting_approval", "stopped"), "stopped");
  assert.throws(() => transitionExecution("stopped", "running"), error => error.statusCode === 409);
});

test("returns the first exceeded hard ceiling and permits work within every ceiling", () => {
  const limits = { maxSteps: 5, maxDurationMs: 10_000, maxInputTokens: 4_000, maxOutputTokens: 1_000, maxCostMicroUsd: 250_000 };
  assert.deepEqual(evaluateExecutionLimits({
    steps: 4, elapsedMs: 9_000, inputTokens: 3_000, outputTokens: 900, costMicroUsd: 200_000
  }, limits), { allowed: true });
  assert.deepEqual(evaluateExecutionLimits({
    steps: 6, elapsedMs: 1, inputTokens: 1, outputTokens: 1, costMicroUsd: 1
  }, limits), { allowed: false, reason: "max_steps" });
  assert.deepEqual(evaluateExecutionLimits({
    steps: 1, elapsedMs: 10_001, inputTokens: 1, outputTokens: 1, costMicroUsd: 1
  }, limits), { allowed: false, reason: "max_duration" });
  assert.deepEqual(evaluateExecutionLimits({
    steps: 1, elapsedMs: 1, inputTokens: 4_001, outputTokens: 1, costMicroUsd: 1
  }, limits), { allowed: false, reason: "max_input_tokens" });
  assert.deepEqual(evaluateExecutionLimits({
    steps: 1, elapsedMs: 1, inputTokens: 1, outputTokens: 1_001, costMicroUsd: 1
  }, limits), { allowed: false, reason: "max_output_tokens" });
  assert.deepEqual(evaluateExecutionLimits({
    steps: 1, elapsedMs: 1, inputTokens: 1, outputTokens: 1, costMicroUsd: 250_001
  }, limits), { allowed: false, reason: "max_cost" });
});

test("fails closed for missing, zero or malformed limit configuration", () => {
  assert.throws(() => evaluateExecutionLimits({ steps: 0, elapsedMs: 0, inputTokens: 0, outputTokens: 0, costMicroUsd: 0 }, {}), /limits/i);
  assert.throws(() => evaluateExecutionLimits({ steps: -1 }, {
    maxSteps: 5, maxDurationMs: 10, maxInputTokens: 10, maxOutputTokens: 10, maxCostMicroUsd: 10
  }), /metrics/i);
});
