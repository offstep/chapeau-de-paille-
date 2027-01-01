import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

async function withServer(env, run) {
  const server = createAppServer({ env, logger: { error() {} } });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

test("AI budget administration rejects agents and technical admins before database access", async () => {
  const agentToken = "agent-token-for-ai-admin-test-123456";
  const adminToken = "admin-token-for-ai-admin-test-123456";
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-user" },
    { token: adminToken, role: ROLE.ADMIN, actorId: "admin-user" }
  ]) };
  await withServer(env, async baseUrl => {
    for (const token of [agentToken, adminToken]) {
      const response = await fetch(`${baseUrl}/api/ai/budgets`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.status, 403);
      assert.match((await response.json()).error, /Président/);
    }
  });
});

test("AI budget administration accepts an unlimited global budget and reaches the database layer", async () => {
  const token = "president-token-for-ai-admin-test-123456";
  const env = { AUTH_TOKENS_JSON: JSON.stringify([{ token, role: ROLE.PRESIDENT, actorId: "president-user" }]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/budgets/global`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ enabled: true, monthlyLimitMicroUsd: 0 })
    });
    assert.equal(response.status, 500); // no database configured in this route-level test; 0 passed validation.
  });
});
