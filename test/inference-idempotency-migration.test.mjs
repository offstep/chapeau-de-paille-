import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("inference idempotency migration creates the durable store without requiring legacy budget tables", async () => {
  const sql = await readFile(new URL("../migrations/029_restore_ai_inference_idempotency.sql", import.meta.url), "utf8");
  assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.ai_inference_idempotency/);
  assert.match(sql, /agent_id uuid NOT NULL REFERENCES public\.agents/);
  assert.match(sql, /UNIQUE\s*\(agent_id,idempotency_key\)/);
  assert.match(sql, /request_hash text NOT NULL/);
  assert.match(sql, /status IN \('processing','completed','failed','ambiguous'\)/);
  assert.match(sql, /reservation_id uuid NULL/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_ai_inference_idempotency_recovery/);
  assert.match(sql, /BEGIN;/);
  assert.match(sql, /COMMIT;/);
  assert.doesNotMatch(sql, /REFERENCES public\.ai_usage_reservations|DELETE FROM|TRUNCATE|DROP TABLE/i);
});
