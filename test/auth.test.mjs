import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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
    await authenticateBearer(`Bearer ${presidentToken}`, env),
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
  assert.match(querySeen, /expires_at IS NULL OR c2\.expires_at > now\(\)/);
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
