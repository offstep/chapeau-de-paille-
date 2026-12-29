import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { createAgentExecutionRepository } from "../src/repositories/agent-execution-repository.mjs";

const databaseUrl = process.env.MCP_E2E_DATABASE_URL;

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function waitForDispatchStart(entered, dispatchPromise, label) {
  let timer;
  try {
    await Promise.race([
      entered.promise,
      dispatchPromise.then(() => { throw new Error(`${label} completed without entering the adapter callback`); }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out before adapter dispatch`)), 10_000);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}


test("PostgreSQL serializes ECC dispatch against stop, profile, approval and integration authorization revocation", {
  skip: !databaseUrl ? "MCP_E2E_DATABASE_URL absent: race test needs an isolated PostgreSQL database with migrations 001–018." : false
}, async () => {
  const sql = postgres(databaseUrl, {
    max: 20,
    connect_timeout: 10,
    connection: { lock_timeout: "5s", statement_timeout: "20s", application_name: "chapeau-t037-race-test" }
  });
  const unitId = randomUUID();
  const agentId = randomUUID();
  const missionId = randomUUID();
  const approvalId = randomUUID();
  const toolDecisionId = randomUUID();
  const profileInstanceId = randomUUID();
  const connectionId = randomUUID();
  const integrationToolId = randomUUID();
  const integrationToolKey = "mcp_" + connectionId.replaceAll("-", "") + "_0123456789abcdef";
  let stopExecutionId;
  let revokeExecutionId;
  let approvalRevokedExecutionId;
  let raceExecutionId;
  let approvalRaceExecutionId;
  let authorizationRaceExecutionId;
  const repository = createAgentExecutionRepository(sql);
  let stage = "fixture setup";
  const watchdog = setTimeout(() => {
    console.error("T037 PostgreSQL race test watchdog:", stage);
    process.exit(1);
  }, 30_000);

  async function insertExecution(key) {
    const limits = { maxSteps: 3, maxDurationMs: 5000, maxInputTokens: 4000, maxOutputTokens: 500, maxCostMicroUsd: 1000 };
    const created = await repository.createExecution({
      profileInstanceId, missionId, agentId, idempotencyKey: key,
      requestHash: "a".repeat(64),
      limits,
      createdBy: "t037-integration"
    });
    assert.deepEqual(created.execution.limits_json, limits, "limits_json must round-trip as a JSON object, not a JSON-encoded string");
    const executionId = created.execution.id;
    await repository.transition({
      executionId, from: "queued", to: "running",
      metrics: { steps: 0, elapsedMs: 0, inputTokens: 0, outputTokens: 0, costMicroUsd: 0 }
    });
    return executionId;
  }

  async function dispatch(id) {
    return repository.withAuthorizedDispatch({
      executionId: id, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
      dispatch: async () => ({ dispatched: true })
    });
  }

  try {
    await sql.unsafe(
      "INSERT INTO organizational_units(id,name,unit_type,status) VALUES ($1,'T037 race fixture','team','active')",
      [unitId]
    );
    await sql.unsafe(
      "INSERT INTO agents(id,name,role,unit_id,status) VALUES ($1,'T037 race agent','researcher',$2,'active')",
      [agentId,unitId]
    );
    await sql.unsafe(
      `INSERT INTO decisions(id,title,description,decision_type,status,decided_by,decided_at)
       VALUES ($1,'T037 approval','Isolated approval fixture','profile_activation','approved','t037-president',now())`,
      [approvalId]
    );
    await sql.unsafe(
      `INSERT INTO decisions(id,title,description,decision_type,status,decided_by,decided_at,payload)
       VALUES ($1,'T037 tool approval','Isolated approved tool proposal','ecc_tool_execution','approved','t037-president',now(),'{}'::jsonb)`,
      [toolDecisionId]
    );
    await sql.unsafe(
      "INSERT INTO integration_connections(id,provider_id,display_name,auth_type,status) VALUES ($1,'mcp','T037 race connection','none','connected')",
      [connectionId]
    );
    await sql.unsafe(
      "INSERT INTO integration_tools(id,provider_id,tool_key,name,enabled,input_schema) VALUES ($1,'mcp',$2,'T037 race tool',true,'{}'::jsonb)",
      [integrationToolId,integrationToolKey]
    );
    await sql.unsafe(
      "INSERT INTO integration_permissions(agent_id,provider_id,allowed,scopes) VALUES ($1,'mcp',true,ARRAY['*'])",
      [agentId]
    );
    await sql.unsafe(
      "INSERT INTO integration_grants(agent_id,tool_id,granted) VALUES ($1,$2,true)",
      [agentId,integrationToolId]
    );
    await sql.unsafe(
      `INSERT INTO integration_mcp_tool_bindings
        (connection_id,tool_id,remote_tool_name,input_schema,schema_sha256,trust_status,approved_by,approved_at)
       VALUES ($1,$2,'t037.race','{}'::jsonb,$3,'reviewed','t037-president',now())`,
      [connectionId,integrationToolId,"d".repeat(64)]
    );
    await sql.unsafe(
      `INSERT INTO missions(id,title,objective,instructions,status,unit_id,lead_agent_id)
       VALUES ($1,'T037 mission','Race testing','Isolated PostgreSQL race fixture','approved',$2,$3)`,
      [missionId,unitId,agentId]
    );
    await sql.unsafe(
      `INSERT INTO agent_profile_instances
        (id,profile_id,profile_blob_sha,source_repository,source_ref,mission_id,pole_id,agent_id,
         status,approval_decision_id,approval_reference,approved_by,approved_at,created_by)
       VALUES ($1,'t037-fixture',$2,'https://example.invalid/t037',$3,$4,$5,$6,
         'active',$7,'t037-approval','t037-president',now(),'t037-integration')`,
      [profileInstanceId,"b".repeat(40),"c".repeat(40),missionId,unitId,agentId,approvalId]
    );
    stage = "create execution fixtures";
    stopExecutionId = await insertExecution("t037-stop-first");
    revokeExecutionId = await insertExecution("t037-revoke-first");
    approvalRevokedExecutionId = await insertExecution("t037-approval-revoked");
    raceExecutionId = await insertExecution("t037-dispatch-first");
    approvalRaceExecutionId = await insertExecution("t037-approval-race");
    authorizationRaceExecutionId = await insertExecution("t037-authorization-race");

    stage = "durable dispatch reservation prevents duplicate external calls";
    const reserved = await repository.reserveToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId
    });
    assert.equal(reserved.duplicate, false);
    assert.match(reserved.dispatchKey, /^[0-9a-f-]{36}$/i);
    await assert.rejects(repository.reserveToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId
    }), error => error.statusCode === 409);
    await repository.finishToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId, status: "not_dispatched"
    });
    const retryable = await repository.reserveToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId
    });
    assert.notEqual(retryable.dispatchKey, reserved.dispatchKey);
    await repository.finishToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId,
      status: "unknown", errorCode: "simulated_network_timeout"
    });
    await assert.rejects(repository.reserveToolDispatch({
      executionId: approvalRevokedExecutionId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId
    }), error => error.statusCode === 409);

    stage = "stop wins before dispatch";
    // Stop wins and commits first: the adapter callback must never run.
    await repository.requestStop(stopExecutionId);
    let stopDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: stopExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
        dispatch: async () => { stopDispatchCount++; }
      }),
      error => error.statusCode === 409
    );
    assert.equal(stopDispatchCount, 0, "a committed stop must prevent adapter dispatch");

    stage = "profile revocation wins before dispatch";
    // Revocation wins and commits first: the adapter callback must never run.
    await sql.unsafe("UPDATE agent_profile_instances SET status='paused',updated_at=now() WHERE id=$1", [profileInstanceId]);
    let revokedDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: revokeExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
        dispatch: async () => { revokedDispatchCount++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(revokedDispatchCount, 0, "a committed profile revocation must prevent adapter dispatch");

    stage = "tool approval revocation wins before dispatch";
    // Revoking the Presidential approval decision also wins over dispatch.
    await sql.unsafe("UPDATE agent_profile_instances SET status='active',updated_at=now() WHERE id=$1", [profileInstanceId]);
    await sql.unsafe("UPDATE decisions SET status='cancelled',updated_at=now() WHERE id=$1", [toolDecisionId]);
    let approvalRevokedDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: approvalRevokedExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
        dispatch: async () => { approvalRevokedDispatchCount++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(approvalRevokedDispatchCount, 0, "a cancelled Presidential approval must prevent adapter dispatch");
    await sql.unsafe("UPDATE decisions SET status='approved',decided_at=now(),updated_at=now() WHERE id=$1", [toolDecisionId]);

    stage = "dispatch wins stop race";
    // Reset only the fixture instance. The dispatch transaction now wins the
    // row-lock race; stop cannot commit until the external dispatch has returned.
    await sql.unsafe("UPDATE agent_profile_instances SET status='active',updated_at=now() WHERE id=$1", [profileInstanceId]);
    const enteredDispatch = deferred();
    let dispatchFinishedAt = 0;
    const dispatchPromise = repository.withAuthorizedDispatch({
      executionId: raceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
      dispatch: async () => {
        enteredDispatch.resolve();
        await new Promise(resolve => setTimeout(resolve, 300));
        dispatchFinishedAt = Date.now();
        return { dispatched: true };
      }
    });
    await waitForDispatchStart(enteredDispatch, dispatchPromise, "Stop race dispatch");
    let stopResolvedAt = 0;
    const concurrentStop = repository.requestStop(raceExecutionId).then(row => {
      stopResolvedAt = Date.now();
      return row;
    });
    const dispatched = await dispatchPromise;
    const stopped = await concurrentStop;
    assert.equal(dispatched.dispatched, true);
    assert.ok(dispatchFinishedAt > 0, "the adapter callback should finish");
    assert.ok(stopResolvedAt >= dispatchFinishedAt, "stop cannot commit before the in-flight authorized dispatch returns");
    assert.ok(stopped.stop_requested_at, "the waiting stop commits after dispatch returns");

    // Once that stop has committed, another process cannot dispatch again.
    let afterStopDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: raceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
        dispatch: async () => { afterStopDispatchCount++; }
      }),
      error => error.statusCode === 409
    );
    assert.equal(afterStopDispatchCount, 0);

    stage = "dispatch wins approval revocation race";
    // Dispatch wins the approval-revocation race: cancellation cannot commit
    // while the approved decision row is locked by the dispatch transaction.
    const enteredApprovedDispatch = deferred();
    let approvedDispatchFinishedAt = 0;
    const approvedDispatchPromise = repository.withAuthorizedDispatch({
      executionId: approvalRaceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
      dispatch: async () => {
        enteredApprovedDispatch.resolve();
        await new Promise(resolve => setTimeout(resolve, 300));
        approvedDispatchFinishedAt = Date.now();
        return { dispatched: true };
      }
    });
    await waitForDispatchStart(enteredApprovedDispatch, approvedDispatchPromise, "Approval race dispatch");
    let approvalRevocationResolvedAt = 0;
    const revokeApproval = sql.unsafe(
      "UPDATE decisions SET status='cancelled',updated_at=now() WHERE id=$1",
      [toolDecisionId]
    ).then(result => { approvalRevocationResolvedAt = Date.now(); return result; });
    const approvalDispatchResult = await approvedDispatchPromise;
    await revokeApproval;
    assert.equal(approvalDispatchResult.dispatched, true);
    assert.ok(approvedDispatchFinishedAt > 0, "the approved adapter callback should finish");
    assert.ok(approvalRevocationResolvedAt >= approvedDispatchFinishedAt, "approval revocation cannot commit before the authorized dispatch returns");

    let dispatchAfterApprovalRevocation = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: approvalRaceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
        dispatch: async () => { dispatchAfterApprovalRevocation++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(dispatchAfterApprovalRevocation, 0, "a committed tool-approval revocation must prevent later dispatch");
    await sql.unsafe("UPDATE decisions SET status='approved',decided_at=now(),updated_at=now() WHERE id=$1", [toolDecisionId]);

    stage = "integration authorization revocation wins before dispatch";
    await sql.unsafe("UPDATE integration_permissions SET allowed=false WHERE agent_id=$1 AND provider_id='mcp'", [agentId]);
    await assert.rejects(dispatch(approvalRevokedExecutionId), error => error.statusCode === 403);
    await sql.unsafe("UPDATE integration_permissions SET allowed=true WHERE agent_id=$1 AND provider_id='mcp'", [agentId]);

    await sql.unsafe("UPDATE integration_grants SET granted=false WHERE agent_id=$1 AND tool_id=$2", [agentId,integrationToolId]);
    await assert.rejects(dispatch(approvalRevokedExecutionId), error => error.statusCode === 403);
    await sql.unsafe("UPDATE integration_grants SET granted=true WHERE agent_id=$1 AND tool_id=$2", [agentId,integrationToolId]);

    await sql.unsafe("UPDATE integration_connections SET status='revoked' WHERE id=$1", [connectionId]);
    await assert.rejects(dispatch(approvalRevokedExecutionId), error => error.statusCode === 403);
    await sql.unsafe("UPDATE integration_connections SET status='connected' WHERE id=$1", [connectionId]);

    await sql.unsafe("UPDATE integration_mcp_tool_bindings SET trust_status='untrusted',approved_by=NULL,approved_at=NULL WHERE connection_id=$1 AND tool_id=$2", [connectionId,integrationToolId]);
    await assert.rejects(dispatch(approvalRevokedExecutionId), error => error.statusCode === 403);
    await sql.unsafe("UPDATE integration_mcp_tool_bindings SET trust_status='reviewed',approved_by='t037-president',approved_at=now() WHERE connection_id=$1 AND tool_id=$2", [connectionId,integrationToolId]);

    await sql.unsafe("UPDATE integration_tools SET enabled=false WHERE id=$1", [integrationToolId]);
    await assert.rejects(dispatch(approvalRevokedExecutionId), error => error.statusCode === 403);
    await sql.unsafe("UPDATE integration_tools SET enabled=true WHERE id=$1", [integrationToolId]);

    stage = "dispatch wins integration grant revocation race";
    const enteredAuthorizedDispatch = deferred();
    let authorizedDispatchFinishedAt = 0;
    const authorizedDispatchPromise = repository.withAuthorizedDispatch({
      executionId: authorizationRaceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      toolId: integrationToolId, providerId: "mcp", toolKey: integrationToolKey, connectionId,
      dispatch: async () => {
        enteredAuthorizedDispatch.resolve();
        await new Promise(resolve => setTimeout(resolve, 300));
        authorizedDispatchFinishedAt = Date.now();
        return { dispatched: true };
      }
    });
    await waitForDispatchStart(enteredAuthorizedDispatch, authorizedDispatchPromise, "Integration authorization race dispatch");
    let grantRevocationResolvedAt = 0;
    const revokeGrant = sql.unsafe(
      "UPDATE integration_grants SET granted=false WHERE agent_id=$1 AND tool_id=$2",
      [agentId,integrationToolId]
    ).then(result => { grantRevocationResolvedAt = Date.now(); return result; });
    const authorizedDispatchResult = await authorizedDispatchPromise;
    await revokeGrant;
    assert.equal(authorizedDispatchResult.dispatched, true);
    assert.ok(authorizedDispatchFinishedAt > 0);
    assert.ok(grantRevocationResolvedAt >= authorizedDispatchFinishedAt,
      "grant revocation cannot commit before the authorized dispatch returns");
    await assert.rejects(dispatch(authorizationRaceExecutionId), error => error.statusCode === 403);

  } finally {
    clearTimeout(watchdog);
    stage = "cleanup";
    await sql.unsafe("DELETE FROM agent_executions WHERE id = ANY($1::uuid[])", [[stopExecutionId,revokeExecutionId,approvalRevokedExecutionId,raceExecutionId,approvalRaceExecutionId,authorizationRaceExecutionId]]);
    await sql.unsafe("DELETE FROM agent_profile_instances WHERE id=$1", [profileInstanceId]);
    await sql.unsafe("DELETE FROM missions WHERE id=$1", [missionId]);
    await sql.unsafe("DELETE FROM decisions WHERE id = ANY($1::uuid[])", [[approvalId,toolDecisionId]]);
    await sql.unsafe("DELETE FROM integration_grants WHERE agent_id=$1", [agentId]);
    await sql.unsafe("DELETE FROM integration_permissions WHERE agent_id=$1", [agentId]);
    await sql.unsafe("DELETE FROM integration_mcp_tool_bindings WHERE connection_id=$1 AND tool_id=$2", [connectionId,integrationToolId]);
    await sql.unsafe("DELETE FROM integration_tools WHERE id=$1", [integrationToolId]);
    await sql.unsafe("DELETE FROM integration_connections WHERE id=$1", [connectionId]);
    await sql.unsafe("DELETE FROM agents WHERE id=$1", [agentId]);
    await sql.unsafe("DELETE FROM organizational_units WHERE id=$1", [unitId]);
    await sql.end({ timeout: 5 });
  }
});
