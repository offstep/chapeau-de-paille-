import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mission provider migration persists a verified connection and model", async () => {
  const sql = await readFile(new URL("../migrations/025_mission_provider_selection.sql", import.meta.url), "utf8");
  assert.match(sql, /ai_provider_connection_id uuid REFERENCES public\.integration_connections/);
  assert.match(sql, /ai_provider_id text/);
  assert.match(sql, /ai_model text/);
  assert.match(sql, /missions_ai_provider_selection_complete/);
  assert.match(sql, /reserve_ai_usage_for_provider/);
  assert.match(sql, /settle_ai_usage_reservation_for_provider/);
  assert.match(sql, /allowed_key=ANY\(a.allowed_models\)/);
  assert.match(sql, /Mission AI usage budget exceeded/);
  assert.match(sql, /VALUES\(p_provider,r\.model/);
  assert.match(sql, /REVOKE EXECUTE ON FUNCTION/);
});
