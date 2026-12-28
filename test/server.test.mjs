import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer, parseEccExecutionLimits } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-api-tests-0123456789";
const agentToken = "agent-token-for-api-tests-0123456789";
const adminToken = "admin-token-for-api-tests-0123456789";

async function withServer(env, run, databaseFactory, agentExecutionServiceFactory) {
  const server = createAppServer({ env, logger: { error() {} }, ...(databaseFactory ? { databaseFactory } : {}), ...(agentExecutionServiceFactory ? { agentExecutionServiceFactory } : {}) });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("health endpoint is public and reports process availability", async () => {
  await withServer({}, async baseUrl => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, service: "chapeau-de-paille" });
  });
});

test("protected endpoints reject missing and unknown bearer tokens", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const missing = await fetch(`${baseUrl}/api/wallet`);
    assert.equal(missing.status, 401);
    const unknown = await fetch(`${baseUrl}/api/wallet`, {
      headers: { authorization: "Bearer unknown-token-with-enough-length-123456" }
    });
    assert.equal(unknown.status, 401);
  });
});

test("protected endpoints fail closed when server authentication is misconfigured", async () => {
  await withServer({}, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/wallet`, {
      headers: { authorization: "Bearer token-present-but-config-missing-123456" }
    });
    assert.equal(response.status, 503);
  });
});

test("wallet access is denied to an agent before database access", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/wallet`, {
      headers: { authorization: `Bearer ${agentToken}` }
    });
    assert.equal(response.status, 403);
  });
});

test("technical admin cannot execute wallet operations reserved for the President", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: adminToken, role: ROLE.ADMIN, actorId: "admin-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/wallet`, {
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(response.status, 403);
  });
});

test("invalid wallet request payload returns 400 instead of an internal error", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/wallet/requests`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${agentToken}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ requestType: "expense", amount: "0", currency: "EUR", reason: "invalid" })
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /Type de demande invalide|montant|motif/i);
  });
});


test("CORS autorise exactement le domaine de production du dashboard", async () => {
  await withServer({}, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/me`, {
      method: "OPTIONS",
      headers: {
        origin: "https://chapeau-de-paille-dashboard.vercel.app",
        "access-control-request-method": "GET",
        "access-control-request-headers": "authorization"
      }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://chapeau-de-paille-dashboard.vercel.app");
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /Authorization/i);
    assert.match(response.headers.get("access-control-allow-headers") ?? "", /Idempotency-Key/i);
  });
});

test("CORS conserve les origines City existantes et refuse les origines inconnues", async () => {
  await withServer({}, async baseUrl => {
    const city = await fetch(`${baseUrl}/api/me`, {
      method: "OPTIONS",
      headers: { origin: "https://chapeau-de-paille-city.vercel.app" }
    });
    assert.equal(city.status, 204);
    assert.equal(city.headers.get("access-control-allow-origin"), "https://chapeau-de-paille-city.vercel.app");

    const unknown = await fetch(`${baseUrl}/api/me`, {
      method: "OPTIONS",
      headers: { origin: "https://not-allowed.example" }
    });
    assert.equal(unknown.status, 204);
    assert.equal(unknown.headers.get("access-control-allow-origin"), null);
  });
});


test("agent cannot list, issue or revoke internal service credentials", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const list = await fetch(`${baseUrl}/api/ai/credentials`, { headers: { authorization: `Bearer ${agentToken}` } });
    assert.equal(list.status, 403);
    const issue = await fetch(`${baseUrl}/api/ai/credentials`, {
      method: "POST",
      headers: { authorization: `Bearer ${agentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ agentId: "11111111-1111-4111-8111-111111111111" })
    });
    assert.equal(issue.status, 403);

    const revoke = await fetch(`${baseUrl}/api/ai/credentials/revoke`, {
      method: "POST",
      headers: { authorization: `Bearer ${agentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ credentialId: "11111111-1111-4111-8111-111111111111" })
    });
    assert.equal(revoke.status, 403);
  });
});

test("President credential issuance validates payload before database access", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/credentials`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ agentId: "not-a-uuid", expiresInDays: 90 })
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /Identifiant d'agent invalide/);
  });
});

test("President credential revocation validates credential ID before database access", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
  ]) };
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/ai/credentials/revoke`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}`, "content-type": "application/json" },
      body: JSON.stringify({ credentialId: "not-a-uuid" })
    });
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /Identifiant de credential invalide/);
  });
});


test("ECC execution service is reused across requests in one server process", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
  ]) };
  const executionId = "33333333-3333-4333-8333-333333333333";
  let factoryCalls = 0;
  await withServer(env, async baseUrl => {
    for (let i = 0; i < 2; i++) {
      const response = await fetch(`${baseUrl}/api/agent-executions/${executionId}`, {
        headers: { authorization: `Bearer ${presidentToken}` }
      });
      assert.equal(response.status, 200);
    }
  }, () => { throw new Error("database factory should not be called"); }, () => {
    factoryCalls++;
    return { status: async () => ({ id: executionId, status: "running" }) };
  });
  assert.equal(factoryCalls, 1);
});

test("ECC execution endpoint remains disabled by default before database access", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
  ]) };
  let databaseCalls = 0;
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/missions/11111111-1111-4111-8111-111111111111/agent-executions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${presidentToken}`,
        "content-type": "application/json",
        "idempotency-key": "mission-run-001"
      },
      body: JSON.stringify({ profileInstanceId: "22222222-2222-4222-8222-222222222222" })
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /Erreur interne/);
  }, () => { databaseCalls++; throw new Error("database must not be accessed"); });
  assert.equal(databaseCalls, 0);
});


test("ECC execution limits require explicit positive server configuration", () => {
  assert.throws(() => parseEccExecutionLimits({}), error => error.statusCode === 503);
  assert.throws(() => parseEccExecutionLimits({ ECC_REASONING_LIMITS_JSON: JSON.stringify({
    maxSteps: 0, maxDurationMs: 1000, maxInputTokens: 1000, maxOutputTokens: 100, maxCostMicroUsd: 100
  }) }), error => error.statusCode === 503);
  assert.deepEqual(parseEccExecutionLimits({ ECC_REASONING_LIMITS_JSON: JSON.stringify({
    maxSteps: 5, maxDurationMs: 30_000, maxInputTokens: 10_000,
    maxOutputTokens: 2_000, maxCostMicroUsd: 500_000, maxOutputTokensPerStep: 500
  }) }), {
    maxSteps: 5, maxDurationMs: 30_000, maxInputTokens: 10_000,
    maxOutputTokens: 2_000, maxCostMicroUsd: 500_000, maxOutputTokensPerStep: 500
  });
});


test("ECC execution status and stop routes enforce President access and accurate stop state", async () => {
  const executionId = "33333333-3333-4333-8333-333333333333";
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" },
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" }
  ]) };
  const database = {
    unsafe: async query => {
      if (query.includes("UPDATE agent_executions")) return [{ id: executionId, status: "running", stop_requested_at: "2026-12-24T10:00:00Z" }];
      if (query.includes("SELECT e.*, i.profile_id")) return [{ id: executionId, status: "completed" }];
      if (query.includes("SELECT * FROM agent_executions")) return [{ id: executionId, status: "completed" }];
      return [];
    },
    begin: async callback => callback({ unsafe: async () => [] })
  };
  await withServer(env, async baseUrl => {
    const denied = await fetch(`${baseUrl}/api/agent-executions/${executionId}`, {
      headers: { authorization: `Bearer ${agentToken}` }
    });
    assert.equal(denied.status, 403);

    const status = await fetch(`${baseUrl}/api/agent-executions/${executionId}`, {
      headers: { authorization: `Bearer ${presidentToken}` }
    });
    assert.equal(status.status, 200);
    assert.equal((await status.json()).execution.id, executionId);

    const stop = await fetch(`${baseUrl}/api/agent-executions/${executionId}/stop`, {
      method: "POST",
      headers: { authorization: `Bearer ${presidentToken}` }
    });
    assert.equal(stop.status, 202);
    assert.equal((await stop.json()).stopRequested, true);
  }, () => database);
});


test("ECC mission execution route forwards authenticated mission and idempotency data", async () => {
  const env = {
    ECC_REASONING_ENABLED: "true",
    AUTH_TOKENS_JSON: JSON.stringify([
      { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" }
    ])
  };
  const calls = [];
  const factory = () => ({
    start: async input => {
      calls.push(input);
      return { duplicate: false, execution: { id: "33333333-3333-4333-8333-333333333333", status: "completed" } };
    }
  });
  await withServer(env, async baseUrl => {
    const response = await fetch(`${baseUrl}/api/missions/11111111-1111-4111-8111-111111111111/agent-executions`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${presidentToken}`,
        "content-type": "application/json",
        "idempotency-key": "mission-run-001"
      },
      body: JSON.stringify({ profileInstanceId: "22222222-2222-4222-8222-222222222222" })
    });
    assert.equal(response.status, 201);
    assert.equal((await response.json()).execution.status, "completed");
  }, () => { throw new Error("test service factory should avoid the database"); }, factory);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].missionId, "11111111-1111-4111-8111-111111111111");
  assert.equal(calls[0].profileInstanceId, "22222222-2222-4222-8222-222222222222");
  assert.equal(calls[0].idempotencyKey, "mission-run-001");
  assert.equal(calls[0].actor.actorId, "president-test");
});
