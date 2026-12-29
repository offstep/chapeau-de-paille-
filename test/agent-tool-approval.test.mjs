import test from "node:test";
import assert from "node:assert/strict";
import { createAgentExecutionService } from "../src/application/agent-execution-service.mjs";

const ids = {
  missionId: "11111111-1111-4111-8111-111111111111",
  profileInstanceId: "22222222-2222-4222-8222-222222222222",
  agentId: "33333333-3333-4333-8333-333333333333",
  executionId: "44444444-4444-4444-8444-444444444444",
  decisionId: "55555555-5555-4555-8555-555555555555"
};
const president = { role: "president", status: "active", actorId: "president-user" };
const mcpToolKey = "mcp_77777777777747778777777777777777_0123456789abcdef";
const limits = { maxSteps: 3, maxDurationMs: 5000, maxInputTokens: 4000, maxOutputTokens: 500, maxCostMicroUsd: 1000 };
const instance = {
  id: ids.profileInstanceId, profile_id: "security-reviewer", profile_blob_sha: "a".repeat(40),
  source_ref: "b".repeat(40), mission_id: ids.missionId, pole_id: "66666666-6666-4666-8666-666666666666",
  agent_id: ids.agentId, instance_status: "active", approval_reference: "decision-1",
  approved_by: "president-user", approved_at: "2026-12-24T10:00:00Z",
  title: "Review", objective: "Review security", instructions: "Review this change",
  mission_status: "approved", priority: "normal", agent_status: "active",
  agent_pole_id: "66666666-6666-4666-8666-666666666666"
};

test("ECC tool proposals are persisted pending and only execute after President approval", async () => {
  const calls = [];
  let dispatchAttemptStatus = null;
  let decisionStatus = "pending";
  let executionStatus = "queued";
  let decisionPayload;
  let toolCalls = 0;
  const database = {
    unsafe: async (query, values = []) => {
      calls.push({ query, values });
      if (query.includes("INSERT INTO decisions")) {
        decisionPayload = JSON.parse(values[3]);
        return [{ id: ids.decisionId }];
      }
      if (query.includes("SELECT id,status,decision_type,payload FROM decisions")) {
        return [{ id: ids.decisionId, status: decisionStatus, decision_type: "ecc_tool_execution", payload: decisionPayload }];
      }
      if (query.includes("UPDATE decisions SET status='approved'")) {
        decisionStatus = "approved";
        return [{ id: ids.decisionId }];
      }
      if (query.includes("SELECT t.tool_key")) return [];
      if (query.includes("FROM agent_profile_instances i")) return [instance];
      return [];
    }
  };
  const repository = {
    createExecution: async () => ({ duplicate: false, execution: { id: ids.executionId, status: "queued" } }),
    transition: async input => {
      executionStatus = input.to;
      return { id: ids.executionId, status: input.to, mission_id: ids.missionId, agent_id: ids.agentId };
    },
    appendStep: async input => { calls.push({ step: input }); return input; },
    recordAudit: async input => { calls.push({ audit: input }); return { id: "audit" }; },
    getExecution: async () => ({
      id: ids.executionId, status: executionStatus, mission_id: ids.missionId, agent_id: ids.agentId,
      profile_instance_id: ids.profileInstanceId,
      metrics_json: { steps: 1, elapsedMs: 100, inputTokens: 10, outputTokens: 5, costMicroUsd: 1 },
      limits_json: limits,
      result_json: { proposal: { decisionId: ids.decisionId, tool: mcpToolKey, input: { arguments: { query: "quarterly report" } }, reason: "Search the approved document server" } }
    }),
    isStopRequested: async () => false,
    withAuthorizedDispatch: async ({ dispatch }) => dispatch(),
    reserveToolDispatch: async input => {
      assert.equal(input.executionId, ids.executionId);
      assert.equal(input.decisionId, ids.decisionId);
      assert.equal(input.providerId, "mcp");
      assert.equal(input.toolKey, mcpToolKey);
      dispatchAttemptStatus = "reserved";
      return { dispatchKey: "77777777-7777-4777-8777-777777777777", duplicate: false };
    },
    finishToolDispatch: async input => {
      assert.equal(input.executionId, ids.executionId);
      assert.equal(input.decisionId, ids.decisionId);
      dispatchAttemptStatus = input.status;
      return { status: input.status };
    }
  };
  const service = createAgentExecutionService({
    database, repository,
    profileRepository: { loadProfile: async () => ({ id: "security-reviewer", blobSha: "a".repeat(40), sourceRef: "b".repeat(40), content: "review" }) },
    inferenceGateway: {
      estimateCost: () => 1,
      run: async () => ({
        text: JSON.stringify({ type: "action_proposal", action: { tool: mcpToolKey, input: { arguments: { query: "quarterly report" } }, reason: "Search the approved document server" } }),
        id: "provider-response", usage: { inputTokens: 10, outputTokens: 5, costMicroUsd: 1 }
      })
    },
    toolExecutor: { executeForAgent: async input => {
      await input.beforeDispatch?.(
        async ({ idempotencyKey } = {}) => {
          assert.equal(idempotencyKey, "77777777-7777-4777-8777-777777777777");
          toolCalls++;
          return { ok: true, provider: "mcp", output: { result: { content: [{ type: "text", text: "Found report" }] } } };
        },
        {
          toolId: "88888888-8888-4888-8888-888888888888",
          providerId: "mcp",
          toolKey: mcpToolKey,
          connectionId: "99999999-9999-4999-8999-999999999999"
        }
      );
      toolCalls = Math.max(toolCalls, 1);
      assert.equal(decisionStatus, "approved");
      assert.equal(input.missionId, ids.missionId);
      assert.equal(input.toolKey, mcpToolKey);
      assert.deepEqual(input.input, { arguments: { query: "quarterly report" } });
      return { provider: "mcp", output: { result: { content: [{ type: "text", text: "Found report" }] } } };
    } },
    limits, model: "gpt-test", enabled: true
  });
  const started = await service.start({
    missionId: ids.missionId, profileInstanceId: ids.profileInstanceId,
    idempotencyKey: "mission-run-approval", actor: president
  });
  assert.equal(started.execution.status, "awaiting_approval");
  assert.equal(started.outcome.proposal.decisionId, ids.decisionId);
  assert.equal(toolCalls, 0);
  assert.equal(decisionStatus, "pending");
  assert.equal(decisionPayload.executionId, ids.executionId);

  const approved = await service.approveProposal({
    decisionId: ids.decisionId, rationale: "Approved for mission research.", actor: president
  });
  assert.equal(approved.execution.status, "completed");
  assert.equal(toolCalls, 1);
  assert.equal(dispatchAttemptStatus, "succeeded");
  assert.ok(calls.some(call => call.audit?.action === "ecc_tool.dispatch_requested"));
  assert.ok(calls.some(call => call.step?.stepType === "tool"));
});

test("ECC tool proposal approval rejects non-President actors", async () => {
  const service = createAgentExecutionService({
    database: { unsafe: async () => [] },
    repository: { getExecution: async () => null },
    profileRepository: { loadProfile: async () => null },
    inferenceGateway: { estimateCost: () => 1, run: async () => null },
    limits, model: "gpt-test", enabled: true
  });
  await assert.rejects(service.approveProposal({
    decisionId: ids.decisionId, rationale: "Approved because safe.", actor: { role: "agent", status: "active", actorId: ids.agentId }
  }), error => error.statusCode === 403);
});
