import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-reconciliation-tests-012345";
const agentToken = "agent-token-for-reconciliation-tests-012345";
const adminToken = "admin-token-for-reconciliation-tests-012345";
const reservationId = "22222222-2222-4222-8222-222222222222";

async function withServer(env, run, databaseFactory) {
  const server = createAppServer({ env, logger: { error() {} }, databaseFactory });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

test("only an active President can list or resolve AI usage reservations", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" },
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-reconciliation" },
    { token: adminToken, role: ROLE.ADMIN, actorId: "admin-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    for (const token of [agentToken, adminToken]) {
      const list = await fetch(`${baseUrl}/api/ai/reconciliation`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(list.status, 403);
      const settle = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/settle`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({})
      });
      assert.equal(settle.status, 403);
    }
  });
});

test("President reconciliation rejects missing evidence before database access", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const settle = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/settle`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        inputTokens: 1, outputTokens: 1, inputCostMicroUsd: 1, outputCostMicroUsd: 1,
        providerRequestId: "resp_123"
      })
    });
    assert.equal(settle.status, 400);
    assert.match((await settle.json()).error, /preuve/i);

    const release = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/release`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ evidenceType: "timeout", evidence: "A request timed out." })
    });
    assert.equal(release.status, 400);
    assert.match((await release.json()).error, /evidenceType/i);
  });
});


function reconciliationDatabase({ failAudit = false } = {}) {
  const state = {
    reservation: {
      id: reservationId, agent_id: "11111111-1111-4111-8111-111111111111",
      mission_id: null, model: "gpt-test", estimated_cost_micro_usd: "100",
      provider_request_id: null, status: "reserved", actual_cost_micro_usd: null
    },
    audits: []
  };
  const unsafe = async (query, params = []) => {
    if (query.includes("SELECT r.id,r.agent_id")) return [state.reservation.status === "reserved" ? { ...state.reservation, age_minutes: "30" } : null].filter(Boolean);
    if (query.includes("FROM ai_usage_reservations WHERE id=$1 FOR UPDATE")) {
      return state.reservation.id === params[0] ? [{ ...state.reservation }] : [];
    }
    if (query.includes("settle_ai_usage_reservation")) {
      state.reservation.status = "settled";
      state.reservation.actual_cost_micro_usd = String(params[3] + params[4]);
      state.reservation.provider_request_id = params[5];
      state.reservation.settled_at = "2026-12-22T00:00:00.000Z";
      return [];
    }
    if (query.includes("release_ai_usage_reservation")) {
      state.reservation.status = "released";
      state.reservation.settled_at = "2026-12-22T00:00:00.000Z";
      return [];
    }
    if (query.includes("UPDATE ai_usage_reservations") && query.includes("settled_from_provider_usage")) {
      Object.assign(state.reservation, {
        resolution_type: "settled_from_provider_usage",
        resolution_evidence: params[1], resolved_by: params[2], resolution_recorded_at: "2026-12-22T00:00:00.000Z"
      });
      return [{ id: state.reservation.id, status: state.reservation.status, actual_cost_micro_usd: state.reservation.actual_cost_micro_usd, provider_request_id: state.reservation.provider_request_id, settled_at: state.reservation.settled_at }];
    }
    if (query.includes("UPDATE ai_usage_reservations") && query.includes("released_after_no_charge_verification")) {
      Object.assign(state.reservation, {
        resolution_type: "released_after_no_charge_verification",
        resolution_evidence: params[1], resolved_by: params[2], resolution_recorded_at: "2026-12-22T00:00:00.000Z"
      });
      return [{ id: state.reservation.id, status: state.reservation.status, estimated_cost_micro_usd: state.reservation.estimated_cost_micro_usd, settled_at: state.reservation.settled_at }];
    }
    if (query.includes("INSERT INTO audit_events")) {
      if (failAudit) throw new Error("audit store unavailable");
      state.audits.push({ query, params });
      return [];
    }
    return [];
  };
  return {
    state,
    async unsafe(query, params) { return unsafe(query, params); },
    async begin(callback) {
      const snapshot = structuredClone(state);
      try { return await callback({ unsafe }); }
      catch (error) {
        state.reservation = snapshot.reservation;
        state.audits = snapshot.audits;
        throw error;
      }
    }
  };
}

test("President can inspect stale reservations without resolving them", async () => {
  const db = reconciliationDatabase();
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/reconciliation?olderThanMinutes=30&limit=25`, {
      headers: { authorization: `Bearer ${presidentToken}` }
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.reservations.length, 1);
    assert.equal(body.automaticResolution, false);
    assert.equal(db.state.reservation.status, "reserved");
  }, () => db);
});

test("settlement atomically records provider usage and audit evidence", async () => {
  const db = reconciliationDatabase();
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/settle`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        inputTokens: 12, outputTokens: 8, inputCostMicroUsd: 12, outputCostMicroUsd: 16,
        providerRequestId: "resp_verified_123", evidence: "Provider usage confirmed in billing record."
      })
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.resolution, "settled");
    assert.equal(db.state.reservation.status, "settled");
    assert.equal(db.state.reservation.actual_cost_micro_usd, "28");
    assert.equal(db.state.reservation.resolution_type, "settled_from_provider_usage");
    assert.equal(db.state.audits.length, 1);
  }, () => db);
});

test("release requires no-charge evidence and records an audit event", async () => {
  const db = reconciliationDatabase();
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/release`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        evidenceType: "provider_confirmed_not_processed",
        evidence: "Provider confirmed this request was not processed."
      })
    });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.resolution, "released");
    assert.equal(db.state.reservation.status, "released");
    assert.equal(db.state.reservation.resolution_type, "released_after_no_charge_verification");
    assert.equal(db.state.audits.length, 1);
  }, () => db);
});

test("audit failure rolls back reservation resolution", async () => {
  const db = reconciliationDatabase({ failAudit: true });
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/settle`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        inputTokens: 12, outputTokens: 8, inputCostMicroUsd: 12, outputCostMicroUsd: 16,
        providerRequestId: "resp_verified_123", evidence: "Provider usage confirmed in billing record."
      })
    });
    assert.equal(response.status, 500);
    assert.equal(db.state.reservation.status, "reserved");
    assert.equal(db.state.reservation.resolution_type, undefined);
    assert.equal(db.state.audits.length, 0);
  }, () => db);
});

test("a reservation cannot be resolved twice", async () => {
  const db = reconciliationDatabase();
  db.state.reservation.status = "settled";
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-reconciliation" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/reconciliation/${reservationId}/release`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        evidenceType: "provider_confirmed_not_processed",
        evidence: "Provider confirmed this request was not processed."
      })
    });
    assert.equal(response.status, 409);
    assert.equal(db.state.reservation.status, "settled");
    assert.equal(db.state.audits.length, 0);
  }, () => db);
});
