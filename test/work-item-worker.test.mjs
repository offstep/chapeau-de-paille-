import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLeaseSeconds, validateWorkItemWorkerInput, validateWorkItemDispatcherInput } from "../src/domain/work-items.mjs";

const agentId = "123e4567-e89b-42d3-a456-426614174000";

test("validates agent and worker identity before a work-item claim", () => {
  assert.deepEqual(validateWorkItemWorkerInput({agentId,workerId:"worker-01"}),{agentId,workerId:"worker-01"});
  assert.deepEqual(validateWorkItemDispatcherInput({workerId:"dispatcher-01"}),{workerId:"dispatcher-01"});
  assert.throws(() => validateWorkItemWorkerInput({agentId:"not-a-uuid",workerId:"worker-01"}),/agent/);
  assert.throws(() => validateWorkItemWorkerInput({agentId,workerId:"x"}),/worker/);
  assert.throws(() => validateWorkItemDispatcherInput({workerId:"x"}),/worker/);
});

test("clamps assigned work-item leases to safe bounds", () => {
  assert.equal(normalizeLeaseSeconds(1),30);
  assert.equal(normalizeLeaseSeconds(9999),900);
  assert.equal(normalizeLeaseSeconds("invalid"),120);
});


test("normalizes bounded director delegation plans", async () => {
  const { normalizeDirectorDelegations } = await import("../src/domain/work-items.mjs");
  const directorAgentId = "123e4567-e89b-42d3-a456-426614174000";
  const assignedAgentId = "123e4567-e89b-42d3-a456-426614174001";
  const tasks = normalizeDirectorDelegations({directorAgentId,delegations:[{
    assignedAgentId,title:"Étude marché",objective:"Comparer les concurrents et résumer les écarts.",priority:"high",requiredCapabilities:["recherche","analyse"]
  }]});
  assert.equal(tasks[0].assignedAgentId,assignedAgentId);
  assert.deepEqual(tasks[0].requiredCapabilities,["recherche","analyse"]);
  assert.equal(tasks[0].priority,"high");
});

test("rejects duplicate recipients and self-delegation", async () => {
  const { normalizeDirectorDelegations } = await import("../src/domain/work-items.mjs");
  const directorAgentId = "123e4567-e89b-42d3-a456-426614174000";
  const otherAgentId = "123e4567-e89b-42d3-a456-426614174001";
  const task = {assignedAgentId:otherAgentId,title:"Analyse",objective:"Faire une analyse utile."};
  assert.throws(() => normalizeDirectorDelegations({directorAgentId,delegations:[task,task]}),/répété/);
  assert.throws(() => normalizeDirectorDelegations({directorAgentId,delegations:[{...task,assignedAgentId:directorAgentId}]}),/invalide/);
  assert.throws(() => normalizeDirectorDelegations({directorAgentId,delegations:[{...task,assignedAgentId:directorAgentId.toUpperCase()}]}),/invalide/);
});
