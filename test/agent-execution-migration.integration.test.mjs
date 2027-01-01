import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import postgres from "postgres";

const databaseUrl = process.env.TEST_DATABASE_URL;

test("ECC reasoning migration applies to the isolated test database", {
  skip: !databaseUrl ? "TEST_DATABASE_URL absent : migration integration test skipped" : false
}, async () => {
  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  try {
    const migration = await readFile(new URL("../migrations/016_ecc_reasoning_engine.sql", import.meta.url), "utf8");
    await sql.unsafe(migration);
    const tables = await sql.unsafe(
      "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name = ANY($1::text[]) ORDER BY table_name",
      [["agent_profile_instances","agent_executions","agent_execution_steps"]]
    );
    assert.deepEqual(tables.map(row => row.table_name), [
      "agent_execution_steps", "agent_executions", "agent_profile_instances"
    ]);
    const triggers = await sql.unsafe(
      "SELECT tgname FROM pg_trigger WHERE tgrelid='public.agent_execution_steps'::regclass AND tgname='agent_execution_steps_append_only' AND NOT tgisinternal"
    );
    assert.equal(triggers.length, 1);
  } finally {
    await sql.end({ timeout: 5 });
  }
});
