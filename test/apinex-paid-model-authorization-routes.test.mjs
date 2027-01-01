import test from "node:test";
import assert from "node:assert/strict";
import { handleApinexPaidModelAuthorizationRequest } from "../src/http/apinex-paid-model-authorization-routes.mjs";

const president = { role: "president", status: "active", actorId: "president-1" };
const agent = { role: "agent", status: "active", actorId: "agent-1" };

test("unmatched path is left to the main router", async () => {
  assert.equal(await handleApinexPaidModelAuthorizationRequest({
    method: "GET", pathname: "/api/me", actor: president
  }), null);
});

test("GET returns the server-persisted setting for the President", async () => {
  const database = { unsafe: async () => [{ paid_models_enabled: true, updated_by: "president-1", updated_at: "now" }] };
  const result = await handleApinexPaidModelAuthorizationRequest({
    method: "GET", pathname: "/api/admin/apinex-paid-model-authorization", actor: president, database
  });
  assert.equal(result.status, 200);
  assert.equal(result.payload.enabled, true);
});

test("GET refuses non-President actors", async () => {
  await assert.rejects(handleApinexPaidModelAuthorizationRequest({
    method: "GET", pathname: "/api/admin/apinex-paid-model-authorization", actor: agent,
    database: { unsafe: async () => [] }
  }), error => error.statusCode === 403);
});

test("PUT persists the new value using the President-only service", async () => {
  const calls = [];
  const database = {
    begin: async fn => fn({
      unsafe: async (sql, params) => {
        calls.push({ sql, params });
        return sql.includes("INSERT INTO apinex_model_authorization")
          ? [{ paid_models_enabled: false, updated_by: "president-1", updated_at: "now" }]
          : [];
      }
    })
  };
  const result = await handleApinexPaidModelAuthorizationRequest({
    method: "PUT", pathname: "/api/admin/apinex-paid-model-authorization",
    actor: president, database, readBody: async () => ({ enabled: false })
  });
  assert.equal(result.status, 200);
  assert.equal(result.payload.enabled, false);
  assert.equal(calls.length, 2);
});

test("PUT rejects invalid payloads and non-President actors", async () => {
  const database = { begin: async () => { throw new Error("must not execute"); } };
  await assert.rejects(handleApinexPaidModelAuthorizationRequest({
    method: "PUT", pathname: "/api/admin/apinex-paid-model-authorization",
    actor: president, database, readBody: async () => ({ enabled: "false" })
  }), error => error.statusCode === 400);
  await assert.rejects(handleApinexPaidModelAuthorizationRequest({
    method: "PUT", pathname: "/api/admin/apinex-paid-model-authorization",
    actor: agent, database, readBody: async () => ({ enabled: true })
  }), error => error.statusCode === 403);
});

test("unsupported methods are rejected", async () => {
  const result = await handleApinexPaidModelAuthorizationRequest({
    method: "POST", pathname: "/api/admin/apinex-paid-model-authorization", actor: president
  });
  assert.equal(result.status, 405);
});
