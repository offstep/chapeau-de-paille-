import test from "node:test";
import assert from "node:assert/strict";
import { authenticateBearer } from "../src/http/auth.mjs";

test("refuse les en-têtes non Bearer et les jetons vides", async () => {
  assert.equal(await authenticateBearer("Basic abc", {}), null);
  assert.equal(await authenticateBearer("Bearer ", {}), null);
});

test("exige la configuration Supabase côté serveur", async () => {
  await assert.rejects(
    authenticateBearer("Bearer test-token", {}),
    /SUPABASE_URL et SUPABASE_PUBLISHABLE_KEY sont requis/
  );
});
