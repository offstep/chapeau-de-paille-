import test from "node:test";
import assert from "node:assert/strict";
import {
  getApinexPaidModelAuthorization,
  setApinexPaidModelAuthorization
} from "../src/application/apinex-model-authorization-service.mjs";

const president = { role: "president", status: "active", actorId: "president-1" };
const agent = { role: "agent", status: "active", actorId: "agent-1" };

test("authorization read is President-only and fails closed when setting row is absent", async () => {
  let query;
  const database = { unsafe: async (...args) => { query = args; return []; } };
  assert.deepEqual(await getApinexPaidModelAuthorization({ database, actor: president }), {
    enabled: false, updatedBy: null, updatedAt: null
  });
  assert.match(query[0], /apinex_model_authorization/);
  await assert.rejects(
    getApinexPaidModelAuthorization({ database, actor: agent }),
    error => error.statusCode === 403
  );
});

test("authorization update accepts only a President and a strict boolean", async () => {
  let writes = 0;
  const database = { begin: async fn => fn({ unsafe: async () => { writes++; return [{ paid_models_enabled: true, updated_by: "president-1", updated_at: "now" }]; } }) };
  await assert.rejects(
    setApinexPaidModelAuthorization({ database, actor: agent, enabled: true }),
    error => error.statusCode === 403
  );
  await assert.rejects(
    setApinexPaidModelAuthorization({ database, actor: president, enabled: "true" }),
    error => error.statusCode === 400
  );
  assert.equal(writes, 0);
});

test("authorization update persists the setting and audit event in one transaction", async () => {
  const calls = [];
  const database = {
    begin: async fn => fn({
      unsafe: async (sql, params) => {
        calls.push({ sql, params });
        if (sql.includes("INSERT INTO apinex_model_authorization")) {
          return [{ paid_models_enabled: true, updated_by: "president-1", updated_at: "2027-01-01T00:00:00Z" }];
        }
        return [];
      }
    })
  };
  const result = await setApinexPaidModelAuthorization({ database, actor: president, enabled: true });
  assert.deepEqual(result, { enabled: true, updatedBy: "president-1", updatedAt: "2027-01-01T00:00:00Z" });
  assert.equal(calls.length, 2);
  assert.match(calls[0].sql, /ON CONFLICT/);
  assert.match(calls[1].sql, /apinex.paid_models.authorization_toggled/);
  assert.deepEqual(JSON.parse(calls[1].params[1]), { enabled: true });
});

test("authorization can be disabled and the audit record reflects false", async () => {
  const calls = [];
  const database = {
    begin: async fn => fn({
      unsafe: async (sql, params) => {
        calls.push({ sql, params });
        return sql.includes("INSERT INTO apinex_model_authorization")
          ? [{ paid_models_enabled: false, updated_by: "president-1", updated_at: "2027-01-01T00:01:00Z" }]
          : [];
      }
    })
  };
  const result = await setApinexPaidModelAuthorization({ database, actor: president, enabled: false });
  assert.equal(result.enabled, false);
  assert.deepEqual(JSON.parse(calls[1].params[1]), { enabled: false });
});
