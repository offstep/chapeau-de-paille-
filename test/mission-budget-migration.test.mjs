import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../migrations/021_remove_global_ai_spend_ceiling.sql", import.meta.url), "utf8");

test("mission AI reservations enforce the positive mission budget atomically", () => {
  assert.match(migration, /PERFORM 1 FROM agents WHERE id=p_agent_id AND status='active' FOR UPDATE/);
  assert.match(migration, /PERFORM 1 FROM agent_runtime_identities WHERE agent_id=p_agent_id AND status='active' FOR UPDATE/);
  assert.match(migration, /SELECT budget_limit INTO mission_budget[\s\S]*FROM missions WHERE id=p_mission_id FOR UPDATE/);
  assert.match(migration, /status IN \('reserved','settled'\)/);
  assert.match(migration, /mission_usage_micro_usd \+ p_estimated_cost_micro_usd > ROUND\(mission_budget \* 1000000\)/);
  assert.match(migration, /Mission AI usage budget exceeded/);
});

test("global monthly ceiling remains unlimited in the reservation function", () => {
  assert.match(migration, /No global spend ceiling/);
  assert.doesNotMatch(migration, /g\.monthly_spent_micro_usd \+ g\.monthly_reserved_micro_usd \+ p_estimated_cost_micro_usd > g\.monthly_limit_micro_usd/);
});
