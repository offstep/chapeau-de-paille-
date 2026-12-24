import test from "node:test";
import assert from "node:assert/strict";
import { createAgentExecutionRepository } from "../src/repositories/agent-execution-repository.mjs";

const ids = {
  missionId: "11111111-1111-4111-8111-111111111111",
  poleId: "22222222-2222-4222-8222-222222222222",
  agentId: "33333333-3333-4333-8333-333333333333",
  profileInstanceId: "44444444-4444-4444-8444-444444444444",
  executionId: "55555555-5555-4555-8555-555555555555"
};

function fakeDatabase(handler = async () => []) {
  const calls = [];
  const db = {
    calls,
    unsafe: async (query, values) => { calls.push({ query, values }); return handler(query, values); },
    begin: async callback => callback({
      unsafe: async (query, values) => { calls.push({ query, values }); return handler(query, values); }
    })
  };
  return db;
}

test("requires explicit Presidential approval evidence before creating a profile instance", async () => {
  const db = fakeDatabase();
  const repository = createAgentExecutionRepository(db);
  await assert.rejects(repository.createProfileInstance({
    ...ids, profileId: "security-reviewer", profileBlobSha: "a".repeat(40), sourceRef: "b".repeat(40),
    sourceRepository: "https://github.com/affaan-m/ECC", createdBy: "president"
  }), error => error.statusCode === 400);
  assert.equal(db.calls.length, 0);
});

test("creates an instance only with recorded approval evidence", async () => {
  const db = fakeDatabase(async query => query.includes("SELECT id,status,decided_by,decided_at FROM decisions")
    ? [{ id: "66666666-6666-4666-8666-666666666666", status: "approved", decided_by: "president-user", decided_at: "2026-12-24T10:00:00Z" }]
    : [{ id: ids.profileInstanceId, status: "approved" }]);
  const repository = createAgentExecutionRepository(db);
  const row = await repository.createProfileInstance({
    ...ids, profileId: "security-reviewer", profileBlobSha: "a".repeat(40), sourceRef: "b".repeat(40),
    sourceRepository: "https://github.com/affaan-m/ECC", approvalDecisionId: "66666666-6666-4666-8666-666666666666",
    createdBy: "president-user"
  });
  assert.equal(row.status, "approved");
  assert.match(db.calls[1].query, /INSERT INTO agent_profile_instances/);
  assert.match(db.calls[1].query, /'approved'/);
});

test("execution idempotency replays same payload and rejects key reuse with a different hash", async () => {
  let inserted = true;
  const db = fakeDatabase(async query => {
    if (query.includes("INSERT INTO agent_executions")) {
      if (inserted) { inserted = false; return [{ id: ids.executionId, request_hash: "a".repeat(64) }]; }
      return [];
    }
    return [{ id: ids.executionId, request_hash: "a".repeat(64) }];
  });
  const repository = createAgentExecutionRepository(db);
  const input = {
    ...ids, profileInstanceId: ids.profileInstanceId,
    idempotencyKey: "mission-run-001", requestHash: "a".repeat(64),
    limits: { maxSteps: 3 }, createdBy: "president-user"
  };
  assert.equal((await repository.createExecution(input)).duplicate, false);
  assert.equal((await repository.createExecution(input)).duplicate, true);
  await assert.rejects(repository.createExecution({ ...input, requestHash: "b".repeat(64) }), error => error.statusCode === 409);
});

test("rejects invalid lifecycle transitions before database mutation", async () => {
  const db = fakeDatabase();
  const repository = createAgentExecutionRepository(db);
  await assert.rejects(repository.transition({ executionId: ids.executionId, from: "completed", to: "running" }), error => error.statusCode === 409);
  assert.equal(db.calls.length, 0);
});

test("appends a numbered execution step and requests stop without claiming completion", async () => {
  const db = fakeDatabase(async query => query.includes("INSERT INTO agent_execution_steps")
    ? [{ id: "step-1", step_no: 1 }]
    : [{ id: ids.executionId, status: "running", stop_requested_at: "2026-12-24T10:00:00Z" }]);
  const repository = createAgentExecutionRepository(db);
  const step = await repository.appendStep({ executionId: ids.executionId, stepNo: 1, stepType: "inference", status: "completed" });
  assert.equal(step.step_no, 1);
  const stopped = await repository.requestStop(ids.executionId);
  assert.equal(stopped.status, "running");
  assert.ok(stopped.stop_requested_at);
});


test("writes a minimal audit event tied to the execution", async () => {
  const db = fakeDatabase(async () => [{ id: "audit-1", occurred_at: "2026-12-24T10:00:00Z" }]);
  const repository = createAgentExecutionRepository(db);
  const event = await repository.recordAudit({ actorId: "president-user", action: "ecc_execution.started", executionId: ids.executionId, metadata: { stepNo: 1, model: "gpt-test" } });
  assert.equal(event.id, "audit-1");
  assert.match(db.calls[0].query, /INSERT INTO audit_events/);
  assert.equal(db.calls[0].values[0], "president-user");
});
