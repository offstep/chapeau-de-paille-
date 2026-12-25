import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresRunStore } from "../src/skills/postgres-run-store.mjs";

test("refuse un client PostgreSQL absent", () => {
  assert.throws(() => createPostgresRunStore(), /postgres.js connecté/);
  assert.throws(() => createPostgresRunStore({ sql: async () => [] }), /postgres.js connecté/);
});

test("le store expose le contrat durable attendu", () => {
  const calls = [];
  const sql = async (strings, ...values) => {
    calls.push({ query: strings.join("?"), values });
    if (strings.join("?").includes("SELECT * FROM skill_runs")) return [];
    if (strings.join("?").includes("SELECT event_type")) return [];
    return [];
  };
  sql.begin = async (callback) => callback(sql);

  const store = createPostgresRunStore({ sql });
  assert.equal(typeof store.create, "function");
  assert.equal(typeof store.update, "function");
  assert.equal(typeof store.get, "function");
  assert.equal(typeof store.findByIdempotencyKey, "function");
  assert.equal(typeof store.listEvents, "function");
});

test("recherche une clé d'idempotence sans résultat lorsqu'elle est inconnue", async () => {
  const sql = async () => [];
  sql.begin = async (callback) => callback(sql);
  const store = createPostgresRunStore({ sql });
  assert.equal(await store.findByIdempotencyKey("unknown-key-0001"), null);
  assert.deepEqual(await store.listEvents("00000000-0000-4000-8000-000000000000"), []);
});
