import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mission lifecycle migration preserves every existing state and adds archive/soft-delete states non-destructively", async () => {
  const sql = await readFile(new URL("../migrations/028_mission_lifecycle_statuses.sql", import.meta.url), "utf8");
  const allowedStatuses = [
    "draft", "proposed", "approved", "in_progress", "blocked",
    "completed", "failed", "cancelled", "archived", "deleted"
  ];
  for (const status of allowedStatuses) assert.match(sql, new RegExp("'" + status + "'::text"));
  assert.match(sql, /DROP CONSTRAINT IF EXISTS missions_status_check/);
  assert.match(sql, /ADD CONSTRAINT missions_status_check/);
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /COMMIT;/);
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE|UPDATE public\.missions/i);
});
