import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { generateKeyPair, exportJWK, SignJWT } from "jose";
import { authenticateBearer } from "../src/http/auth.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-tests-0123456789";
const env = {
  AUTH_TOKENS_JSON: JSON.stringify([
    { token: presidentToken, role: ROLE.PRESIDENT, actorId: "president-test" },
    { token: "minister-token-for-tests-0123456789", role: ROLE.MINISTER }
  ])
};

test("authentifie un jeton et retourne son rôle serveur", async () => {
  assert.deepEqual(
    await authenticateBearer("Bearer " + presidentToken, env),
    { role: ROLE.PRESIDENT, actorId: "president-test", status: "active" }
  );
});

test("refuse les jetons inconnus et les en-têtes non Bearer", async () => {
  assert.equal(await authenticateBearer("Bearer token-inconnu-0123456789012345", env), null);
  assert.equal(await authenticateBearer("Basic abc", env), null);
});

test("refuse une configuration d'identités invalide", async () => {
  await assert.rejects(
    authenticateBearer("Bearer test", { AUTH_TOKENS_JSON: "{" }),
    /AUTH_TOKENS_JSON invalide/
  );
});

async function withNeonJwks(run) {
  const { publicKey, privateKey } = await generateKeyPair("EdDSA");
  const jwk = await exportJWK(publicKey);
  jwk.kid = "chapeau-test-key";
  jwk.alg = "EdDSA";
  jwk.use = "sig";

  const server = createServer((request, response) => {
    if (request.url !== "/jwks") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": "application/json", "cache-control": "public, max-age=60" });
    response.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const issuer = "http://127.0.0.1:" + address.port;
  const neonEnv = { NEON_AUTH_BASE_URL: issuer + "/database/auth", NEON_AUTH_JWKS_URL: "http://127.0.0.1:" + address.port + "/jwks" };

  const sign = (subject, claims = {}, tokenIssuer = issuer) => new SignJWT(claims)
    .setProtectedHeader({ alg: "EdDSA", kid: jwk.kid })
    .setIssuer(tokenIssuer)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);

  try {
    await run({ neonEnv, sign });
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

test("Neon Auth vérifie le JWT et dérive le rôle depuis la base, jamais depuis les claims client", async () => {
  await withNeonJwks(async ({ neonEnv, sign }) => {
    const assignedToken = await sign("neon-user-1", { email: "assigned@example.com", role: ROLE.PRESIDENT });
    const assigned = await authenticateBearer("Bearer " + assignedToken, neonEnv, {
      getDatabase: () => ({
        unsafe: async (_query, params) => {
          assert.deepEqual(params, ["neon-user-1"]);
          return [{ auth_user_id: "neon-user-1", email: "assigned@example.com", role: ROLE.MINISTER, status: "active" }];
        }
      })
    });
    assert.equal(assigned.role, ROLE.MINISTER);
    assert.equal(assigned.status, "active");

    const unassignedToken = await sign("neon-user-2", { email: "new@example.com", role: ROLE.PRESIDENT });
    const unassigned = await authenticateBearer("Bearer " + unassignedToken, neonEnv, {
      getDatabase: () => ({ unsafe: async () => [] })
    });
    assert.equal(unassigned.role, null);
    assert.equal(unassigned.status, "unassigned");

    const wrongIssuerToken = await sign("neon-user-3", { email: "wrong@example.com", role: ROLE.PRESIDENT }, "https://wrong-issuer.invalid");
    assert.equal(await authenticateBearer("Bearer " + wrongIssuerToken, neonEnv, {
      getDatabase: () => ({ unsafe: async () => { throw new Error("must not query database"); } })
    }), null);
  });
});


test("authentifie un credential de service sans transmettre le secret brut à la base", async () => {
  const token = "cpa_" + "a".repeat(43);
  let querySeen = "";
  let paramsSeen = [];
  const database = {
    async unsafe(query, params) {
      querySeen = query;
      paramsSeen = params;
      return [{ agent_id: "11111111-1111-4111-8111-111111111111" }];
    }
  };
  const actor = await authenticateBearer(`Bearer ${token}`, {}, { database });
  assert.deepEqual(actor, {
    role: ROLE.AGENT,
    actorId: "11111111-1111-4111-8111-111111111111",
    status: "active",
    identityType: "service"
  });
  assert.deepEqual(paramsSeen, [createHash("sha256").update(token).digest("hex")]);
  assert.ok(!paramsSeen.includes(token));
  assert.match(querySeen, /revoked_at IS NULL/);
  assert.match(querySeen, /c2\.expires_at > now\(\)/);
  assert.match(querySeen, /a\.status='active'/);
  assert.match(querySeen, /last_used_at=now\(\)/);
});

test("refuse un credential de service inconnu ou révoqué", async () => {
  const database = { async unsafe() { return []; } };
  assert.equal(
    await authenticateBearer(`Bearer cpa_${"b".repeat(43)}`, {}, { database }),
    null
  );
});

test("ne masque pas une panne de base de données pendant l'authentification service", async () => {
  const database = { async unsafe() { throw new Error("database unavailable"); } };
  await assert.rejects(
    authenticateBearer(`Bearer cpa_${"c".repeat(43)}`, {}, { database }),
    /database unavailable/
  );
});
