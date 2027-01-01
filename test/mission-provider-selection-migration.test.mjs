import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mission provider migration persists provider selection without requiring budget tables", async () => {
  const sql = await readFile(new URL("../migrations/025_mission_provider_selection.sql", import.meta.url), "utf8");
  assert.match(sql, /ai_provider_connection_id uuid REFERENCES public\.integration_connections/);
  assert.match(sql, /ai_provider_id text/);
  assert.match(sql, /ai_model text/);
  assert.match(sql, /missions_ai_provider_selection_complete/);
  assert.match(sql, /idx_missions_ai_provider_connection/);
  assert.doesNotMatch(sql, /ai_usage_global_budget|ai_usage_agent_budgets|ai_usage_reservations|reserve_ai_usage|settle_ai_usage/);
});
