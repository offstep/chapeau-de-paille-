import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-reconciliation-tests-012345";
const agentToken = "agent-token-for-reconciliation-tests-012345";
const adminToken = "admin-token-for-reconciliation-tests-012345";
const reservationId = "22222222-2222-4222-8222-222222222222";

async function withServer(env, run) {
  const server = createAppServer({ env, logger: { error() {} } });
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
