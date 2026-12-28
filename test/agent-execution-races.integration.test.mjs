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

async function waitForBlockedQuery(sql, fragment) {
  for (let attempt = 0; attempt < 100; attempt++) {
    const rows = await sql.unsafe(
      "SELECT count(*)::int AS count FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE $1",
      [`%${fragment}%`]
    );
    if (rows[0]?.count > 0) return true;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  return false;
}

async function waitForDispatchStart(entered, dispatchPromise, label) {
  let timer;
  try {
    await Promise.race([
      entered.promise,
      dispatchPromise.then(() => { throw new Error(`${label} returned without entering its adapter callback`); }),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} did not reach its adapter callback`)), 5_000);
      })
    ]);
  } finally {
    clearTimeout(timer);
  }
}

test("PostgreSQL serializes ECC dispatch against committed stop and profile revocation", {
  skip: !databaseUrl ? "MCP_E2E_DATABASE_URL absent: race test needs an isolated PostgreSQL database with migrations 001–018." : false
}, async () => {
  const sql = postgres(databaseUrl, { max: 6, connect_timeout: 10 });
  const unitId = randomUUID();
  const agentId = randomUUID();
  const missionId = randomUUID();
  const approvalId = randomUUID();
  const toolDecisionId = randomUUID();
  const profileInstanceId = randomUUID();
  let stopExecutionId;
  let revokeExecutionId;
  let approvalRevokedExecutionId;
  let raceExecutionId;
  let approvalRaceExecutionId;
  const repository = createAgentExecutionRepository(sql);

  async function insertExecution(key) {
    const created = await repository.createExecution({
      profileInstanceId, missionId, agentId, idempotencyKey: key,
      requestHash: "a".repeat(64),
      limits: { maxSteps: 3, maxDurationMs: 5000, maxInputTokens: 4000, maxOutputTokens: 500, maxCostMicroUsd: 1000 },
      createdBy: "t037-integration"
    });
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
    stopExecutionId = await insertExecution("t037-stop-first");
    revokeExecutionId = await insertExecution("t037-revoke-first");
    approvalRevokedExecutionId = await insertExecution("t037-approval-revoked");
    raceExecutionId = await insertExecution("t037-dispatch-first");
    approvalRaceExecutionId = await insertExecution("t037-approval-race");

    // Stop wins and commits first: the adapter callback must never run.
    await repository.requestStop(stopExecutionId);
    let stopDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: stopExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        dispatch: async () => { stopDispatchCount++; }
      }),
      error => error.statusCode === 409
    );
    assert.equal(stopDispatchCount, 0, "a committed stop must prevent adapter dispatch");

    // Revocation wins and commits first: the adapter callback must never run.
    await sql.unsafe("UPDATE agent_profile_instances SET status='paused',updated_at=now() WHERE id=$1", [profileInstanceId]);
    let revokedDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: revokeExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        dispatch: async () => { revokedDispatchCount++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(revokedDispatchCount, 0, "a committed profile revocation must prevent adapter dispatch");

    // Revoking the Presidential approval decision also wins over dispatch.
    await sql.unsafe("UPDATE agent_profile_instances SET status='active',updated_at=now() WHERE id=$1", [profileInstanceId]);
    await sql.unsafe("UPDATE decisions SET status='cancelled',updated_at=now() WHERE id=$1", [toolDecisionId]);
    let approvalRevokedDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: approvalRevokedExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        dispatch: async () => { approvalRevokedDispatchCount++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(approvalRevokedDispatchCount, 0, "a cancelled Presidential approval must prevent adapter dispatch");
    await sql.unsafe("UPDATE decisions SET status='approved',decided_at=now(),updated_at=now() WHERE id=$1", [toolDecisionId]);

    // Reset only the fixture instance. The dispatch transaction now wins the
    // row-lock race; stop cannot commit until the external dispatch has returned.
    await sql.unsafe("UPDATE agent_profile_instances SET status='active',updated_at=now() WHERE id=$1", [profileInstanceId]);
    const enteredDispatch = deferred();
    const releaseDispatch = deferred();
    let dispatchFinished = false;
    const dispatchPromise = repository.withAuthorizedDispatch({
      executionId: raceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      dispatch: async () => {
        enteredDispatch.resolve();
        await releaseDispatch.promise;
        dispatchFinished = true;
        return { dispatched: true };
      }
    });
    try {
      await waitForDispatchStart(enteredDispatch, dispatchPromise, "Stop race dispatch");
    } catch (error) {
      releaseDispatch.resolve();
      await dispatchPromise.catch(() => {});
      throw error;
    }
    let stopCommitted = false;
    const concurrentStop = repository.requestStop(raceExecutionId).then(row => {
      stopCommitted = true;
      return row;
    });
    const stopWasBlocked = await waitForBlockedQuery(sql, "UPDATE agent_executions");
    const stopWasPendingDuringDispatch = !stopCommitted;
    releaseDispatch.resolve();
    const dispatched = await dispatchPromise;
    const stopped = await concurrentStop;
    assert.equal(stopWasBlocked, true, "the concurrent stop should block on the execution row lock");
    assert.equal(stopWasPendingDuringDispatch, true, "stop must wait while the authorized dispatch holds the execution row lock");
    assert.equal(dispatched.dispatched, true);
    assert.equal(dispatchFinished, true);
    assert.ok(stopped.stop_requested_at, "the waiting stop commits after dispatch returns");

    // Once that stop has committed, another process cannot dispatch again.
    let afterStopDispatchCount = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: raceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        dispatch: async () => { afterStopDispatchCount++; }
      }),
      error => error.statusCode === 409
    );
    assert.equal(afterStopDispatchCount, 0);

    // Dispatch wins the approval-revocation race: cancellation cannot commit
    // while the approved decision row is locked by the dispatch transaction.
    const enteredApprovedDispatch = deferred();
    const releaseApprovedDispatch = deferred();
    let approvalRevocationCommitted = false;
    const approvedDispatchPromise = repository.withAuthorizedDispatch({
      executionId: approvalRaceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
      dispatch: async () => {
        enteredApprovedDispatch.resolve();
        await releaseApprovedDispatch.promise;
        return { dispatched: true };
      }
    });
    try {
      await waitForDispatchStart(enteredApprovedDispatch, approvedDispatchPromise, "Approval race dispatch");
    } catch (error) {
      releaseApprovedDispatch.resolve();
      await approvedDispatchPromise.catch(() => {});
      throw error;
    }
    const revokeApproval = sql.unsafe(
      "UPDATE decisions SET status='cancelled',updated_at=now() WHERE id=$1",
      [toolDecisionId]
    ).then(result => { approvalRevocationCommitted = true; return result; });
    const approvalRevocationWasBlocked = await waitForBlockedQuery(sql, "UPDATE decisions SET status='cancelled'");
    const approvalRevocationWasPending = !approvalRevocationCommitted;
    releaseApprovedDispatch.resolve();
    const approvalDispatchResult = await approvedDispatchPromise;
    await revokeApproval;
    assert.equal(approvalRevocationWasBlocked, true, "approval revocation should block on the approval row lock");
    assert.equal(approvalRevocationWasPending, true, "approval revocation must wait while dispatch holds the approval row lock");
    assert.equal(approvalDispatchResult.dispatched, true);
    assert.equal(approvalRevocationCommitted, true);

    let dispatchAfterApprovalRevocation = 0;
    await assert.rejects(
      repository.withAuthorizedDispatch({
        executionId: approvalRaceExecutionId, missionId, agentId, profileInstanceId, decisionId: toolDecisionId,
        dispatch: async () => { dispatchAfterApprovalRevocation++; }
      }),
      error => error.statusCode === 403
    );
    assert.equal(dispatchAfterApprovalRevocation, 0, "a committed tool-approval revocation must prevent later dispatch");
  } finally {
    await sql.unsafe("DELETE FROM agent_executions WHERE id = ANY($1::uuid[])", [[stopExecutionId,revokeExecutionId,approvalRevokedExecutionId,raceExecutionId,approvalRaceExecutionId]]);
    await sql.unsafe("DELETE FROM agent_profile_instances WHERE id=$1", [profileInstanceId]);
    await sql.unsafe("DELETE FROM missions WHERE id=$1", [missionId]);
    await sql.unsafe("DELETE FROM decisions WHERE id = ANY($1::uuid[])", [[approvalId,toolDecisionId]]);
    await sql.unsafe("DELETE FROM agents WHERE id=$1", [agentId]);
    await sql.unsafe("DELETE FROM organizational_units WHERE id=$1", [unitId]);
    await sql.end({ timeout: 5 });
  }
});
