import test from "node:test";
import assert from "node:assert/strict";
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
