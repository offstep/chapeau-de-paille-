import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLeaseSeconds, validateWorkItemWorkerInput } from "../src/domain/work-items.mjs";

const agentId = "123e4567-e89b-42d3-a456-426614174000";

test("validates agent and worker identity before a work-item claim", () => {
  assert.deepEqual(validateWorkItemWorkerInput({agentId,workerId:"worker-01"}),{agentId,workerId:"worker-01"});
  assert.throws(() => validateWorkItemWorkerInput({agentId:"not-a-uuid",workerId:"worker-01"}),/agent/);
  assert.throws(() => validateWorkItemWorkerInput({agentId,workerId:"x"}),/worker/);
});

test("clamps assigned work-item leases to safe bounds", () => {
  assert.equal(normalizeLeaseSeconds(1),30);
  assert.equal(normalizeLeaseSeconds(9999),900);
  assert.equal(normalizeLeaseSeconds("invalid"),120);
});
