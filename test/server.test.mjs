import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-api-tests-0123456789";
const agentToken = "agent-token-for-api-tests-0123456789";
const adminToken = "admin-token-for-api-tests-0123456789";

async function withServer(env, run) {
  const server = createAppServer({ env, logger: { error() {} } });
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
    assert.match(response.headers.get("access-control-allow-methods") ?? "", /DELETE/i);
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


test("agents and technical admins cannot access direct President-to-model conversations", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" },
    { token: adminToken, role: ROLE.ADMIN, actorId: "admin-test" }
  ]) };
  await withServer(env, async baseUrl => {
    for (const token of [agentToken, adminToken]) {
      const response = await fetch(`${baseUrl}/api/direct-ai/catalog`, {
        headers: { authorization: `Bearer ${token}` }
      });
      assert.equal(response.status, 403);
      assert.match((await response.json()).error, /Président actif/);
    }
  });
});


test("agents and technical admins cannot create, test or discover custom integration providers", async () => {
  const env = { AUTH_TOKENS_JSON: JSON.stringify([
    { token: agentToken, role: ROLE.AGENT, actorId: "agent-test" },
    { token: adminToken, role: ROLE.ADMIN, actorId: "admin-test" }
  ]) };
  await withServer(env, async baseUrl => {
    for (const token of [agentToken, adminToken]) {
      const create = await fetch(`${baseUrl}/api/integrations/custom-provider/custom`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ name: "Test", baseUrl: "https://api.example.com/v1", apiKey: "secret-key-123", model: "model-a" })
      });
      assert.equal(create.status, 403);

      const models = await fetch(`${baseUrl}/api/connections/11111111-1111-4111-8111-111111111111/models`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}"
      });
      assert.equal(models.status, 403);

      const connectionTest = await fetch(`${baseUrl}/api/connections/11111111-1111-4111-8111-111111111111/test`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: "{}"
      });
      assert.equal(connectionTest.status, 403);
    }
  });
});
