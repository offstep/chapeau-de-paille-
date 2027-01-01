import test from "node:test";
import assert from "node:assert/strict";
import { createAgentExecutionService } from "../src/application/agent-execution-service.mjs";

const ids = {
  missionId: "11111111-1111-4111-8111-111111111111",
  profileInstanceId: "22222222-2222-4222-8222-222222222222",
  agentId: "33333333-3333-4333-8333-333333333333",
  executionId: "44444444-4444-4444-8444-444444444444"
};
const president = { role: "president", status: "active", actorId: "president-user" };
const limits = { maxSteps: 2, maxDurationMs: 5000, maxInputTokens: 4000, maxOutputTokens: 500, maxCostMicroUsd: 1000 };
const instance = {
  id: ids.profileInstanceId, profile_id: "security-reviewer", profile_blob_sha: "a".repeat(40),
  source_ref: "b".repeat(40), mission_id: ids.missionId, pole_id: "55555555-5555-4555-8555-555555555555",
  agent_id: ids.agentId, instance_status: "active", approval_reference: "decision-1",
  approved_by: "president-user", approved_at: "2026-12-24T10:00:00Z",
  title: "Review", objective: "Review security", instructions: "Review this change",
  mission_status: "approved", priority: "normal", agent_status: "active",
  agent_pole_id: "55555555-5555-4555-8555-555555555555"
};
function setup({ enabled = true, instanceRow = instance, resultText = '{"type":"final","result":"done"}', auditFails = false, availableTools = [], stopRequested = false } = {}) {
  const calls = [];
  const database = { unsafe: async (query, values) => { calls.push({ query, values }); if (query.includes("FROM agent_profile_instances i")) return [instanceRow]; if (query.includes("SELECT t.tool_key")) return availableTools; if (query.includes("INSERT INTO decisions")) return [{ id: "decision-1" }]; return []; } };
  const repository = {
    createExecution: async input => { calls.push({ createExecution: input }); return { duplicate: false, execution: { id: ids.executionId, status: "queued" } }; },
    transition: async input => { calls.push({ transition: input }); return { id: ids.executionId, status: input.to }; },
    appendStep: async input => { calls.push({ step: input }); return input; },
    recordAudit: async input => { calls.push({ audit: input }); if (auditFails) throw new Error("audit unavailable"); return { id: "audit-1" }; },
    getExecution: async () => ({ id: ids.executionId, status: "completed", request_hash: "a".repeat(64), idempotency_key: "private-key", profile_id: "security-reviewer" }),
    isStopRequested: async () => stopRequested,
    requestStop: async () => ({ id: ids.executionId, status: "running", stop_requested_at: "now" })
  };
  const profileRepository = { loadProfile: async () => ({ id: "security-reviewer", blobSha: "a".repeat(40), sourceRef: "b".repeat(40), content: "review" }) };
  const inferenceGateway = {
    estimateCost: () => 1,
    run: async input => { calls.push({ providerCall: true, provider: input.provider, model: input.model, maxOutputTokens: input.maxOutputTokens, promptPayload: JSON.parse(input.input[1].content[0].text) }); return { text: resultText, id: "response-1", usage: { inputTokens: 10, outputTokens: 5, costMicroUsd: 1 } }; }
  };
  return {
    calls,
    service: createAgentExecutionService({ database, repository, profileRepository, inferenceGateway, limits, model: "gpt-test", enabled })
  };
}

test("keeps the execution service disabled by default", async () => {
  const { service, calls } = setup({ enabled: false });
  await assert.rejects(service.start({ ...ids, idempotencyKey: "mission-run-001", actor: president }), error => error.statusCode === 503);
  assert.equal(calls.length, 0);
});

test("rejects non-President actors before reading mission or instance data", async () => {
  const { service, calls } = setup();
  await assert.rejects(service.start({ ...ids, idempotencyKey: "mission-run-001", actor: { role: "agent", status: "active", actorId: ids.agentId } }), error => error.statusCode === 403);
  assert.equal(calls.length, 0);
});

test("requires an already active and approved profile instance", async () => {
  const { service, calls } = setup({ instanceRow: { ...instance, instance_status: "approved" } });
  await assert.rejects(service.start({ ...ids, idempotencyKey: "mission-run-001", actor: president }), error => error.statusCode === 403);
  assert.equal(calls.some(call => call.createExecution), false);
});

test("runs an approved specialist, persists redacted steps and final state", async () => {
  const { service, calls } = setup();
  const result = await service.start({ ...ids, idempotencyKey: "mission-run-001", actor: president });
  assert.equal(result.execution.status, "completed");
  assert.ok(calls.some(call => call.step?.outputSummary?.resultType === "string"));
  assert.ok(calls.some(call => call.transition?.to === "completed"));
  assert.equal(calls.some(call => call.step?.inputSummary?.rawPrompt), false);
});

test("persists a proposal as awaiting approval and does not execute it", async () => {
  let toolCalls = 0;
  const { service, calls } = setup({ resultText: JSON.stringify({
    type: "action_proposal", action: { tool: "web_search", input: { query: "docs" }, reason: "Need a source" }
  }) });
  const result = await service.start({ ...ids, idempotencyKey: "mission-run-002", actor: president });
  assert.equal(result.execution.status, "awaiting_approval");
  assert.equal(toolCalls, 0);
  assert.ok(calls.some(call => call.transition?.to === "awaiting_approval"));
});

test("status and stop operations require the President", async () => {
  const { service, calls } = setup();
  await assert.rejects(service.status({ executionId: ids.executionId, actor: { role: "agent", status: "active", actorId: ids.agentId } }), error => error.statusCode === 403);
  await assert.rejects(service.stop({ executionId: ids.executionId, actor: { role: "agent", status: "active", actorId: ids.agentId } }), error => error.statusCode === 403);
  const status = await service.status({ executionId: ids.executionId, actor: president });
  assert.equal(status.id, ids.executionId);
  assert.equal(status.profile_id, "security-reviewer");
  assert.equal(Object.hasOwn(status, "request_hash"), false);
  assert.equal(Object.hasOwn(status, "idempotency_key"), false);
  const stopped = await service.stop({ executionId: ids.executionId, actor: president });
  assert.equal(stopped.stopRequested, true);
  assert.equal(stopped.auditRecorded, true);
  assert.equal(stopped.execution.status, "running");
  assert.ok(calls.some(call => call.audit?.action === "ecc_execution.stop_requested"));
});


test("fails closed before provider dispatch when the audit ledger is unavailable", async () => {
  const { service, calls } = setup({ auditFails: true });
  await assert.rejects(service.start({ ...ids, idempotencyKey: "mission-run-003", actor: president }), /audit unavailable/);
  assert.equal(calls.some(call => call.providerCall), false);
  assert.ok(calls.some(call => call.transition?.to === "failed"));
});


test("redacts credential-like fields and bearer strings from specialist output", async () => {
  const resultText = JSON.stringify({
    type: "final",
    result: { apiKey: "sk-12345678901234567890", note: "Bearer abcdefghijklmnop" }
  });
  const { service } = setup({ resultText });
  const result = await service.start({ ...ids, idempotencyKey: "mission-run-004", actor: president });
  assert.equal(result.outcome.result.apiKey, "[REDACTED]");
  assert.equal(result.outcome.result.note, "Bearer [REDACTED]");
});


test("ignores client-supplied model, provider, budgets and tool grants", async () => {
  const { service, calls } = setup();
  await service.start({
    ...ids, idempotencyKey: "mission-run-005", actor: president,
    model: "unapproved-model", provider: "anthropic",
    limits: { maxSteps: 999999, maxCostMicroUsd: 999999999 },
    toolGrants: ["*"]
  });
  const created = calls.find(call => call.createExecution)?.createExecution;
  assert.deepEqual(created.limits, limits);
  const dispatch = calls.find(call => call.providerCall);
  assert.equal(dispatch.provider, "openai");
  assert.equal(dispatch.model, "gpt-test");
});


test("reasoning receives only the MCP tools already granted and reviewed for its agent", async () => {
  const availableTools = [{
    tool_key: "mcp_33333333333343338333333333333333_0123456789abcdef",
    name: "documents.search",
    description: "Search approved documents",
    input_schema: { type: "object", properties: { query: { type: "string" } } },
    remote_tool_name: "documents.search",
    server_name: "approved-docs"
  }];
  const { service, calls } = setup({ availableTools });
  await service.start({ ...ids, idempotencyKey: "mission-run-006", actor: president });
  const prompt = calls.find(call => call.providerCall)?.promptPayload;
  assert.deepEqual(prompt.mission.context.availableTools.map(tool => tool.tool), [availableTools[0].tool_key]);
  assert.equal(prompt.mission.context.availableTools[0].server, "approved-docs");
});


test("honors a durable stop request before inference dispatch", async () => {
  const { service, calls } = setup({ stopRequested: true });
  const result = await service.start({ ...ids, idempotencyKey: "mission-run-stop-001", actor: president });
  assert.equal(result.execution.status, "stopped");
  assert.equal(calls.some(call => call.providerCall), false);
  assert.ok(calls.some(call => call.transition?.to === "stopped"));
});
