import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../migrations/023_mission_run_cost_precision.sql", import.meta.url), "utf8");

test("orchestration run costs retain six decimal places for micro-USD", () => {
  assert.match(migration, /ALTER COLUMN cost_amount TYPE numeric\(18,6\)/);
  assert.match(migration, /USING cost_amount::numeric\(18,6\)/);
});
