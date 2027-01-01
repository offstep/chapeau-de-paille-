import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("mission lifecycle migration allows archived and reversible soft-deleted states without removing history", async () => {
  const sql = await readFile(new URL("../migrations/028_mission_lifecycle_statuses.sql", import.meta.url), "utf8");
  assert.match(sql, /DROP CONSTRAINT IF EXISTS missions_status_check/);
  assert.match(sql, /'archived'::text/);
  assert.match(sql, /'deleted'::text/);
  assert.match(sql, /ALTER TABLE public\.missions/);
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE/i);
});
