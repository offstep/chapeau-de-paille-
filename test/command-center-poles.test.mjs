import test from "node:test";
import assert from "node:assert/strict";
import { ROLE } from "../src/domain/policy.mjs";
import { handleCommandCenterRequest } from "../src/application/command-center-service.mjs";

const president = { role: ROLE.PRESIDENT, actorId: "president-test", status: "active" };
const poleId = "11111111-1111-4111-8111-111111111111";
const ministryId = "22222222-2222-4222-8222-222222222222";

test("GET /api/pole-parents returns only active ministry and prime-minister choices", async () => {
  const parents = [
    { id: ministryId, name: "Économie & Commerce", unit_type: "ministry", status: "active" }
  ];
  const database = {
    async unsafe(query) {
      assert.match(query, /unit_type IN \('ministry','prime_minister'\)/);
      assert.match(query, /status='active'/);
      return parents;
    }
  };
  const result = await handleCommandCenterRequest({
    method: "GET", pathname: "/api/pole-parents", actor: president, database
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.payload.parents, parents);
});

test("partial pole update preserves existing autonomy, cadence and budget mandates", async () => {
  const existing = {
    mandate: "Commerce et distribution",
    objectives: ["Vendre les produits propres", "Sourcer des produits"],
    director_agent_id: null,
    autonomy_enabled: true,
    cadence_minutes: 180,
    cycle_budget_limit: "12.50",
    monthly_budget_limit: "75.00"
  };
  let savedMandateValues;
  const database = {
    async begin(callback) {
      return callback({
        async unsafe(query, values = []) {
          if (query.includes("SELECT id,parent_id FROM organizational_units")) {
            return [{ id: poleId, parent_id: ministryId }];
          }
          if (query.includes("SELECT id FROM organizational_units WHERE id=$1")) {
            return [{ id: ministryId }];
          }
          if (query.includes("UPDATE organizational_units")) {
            return [{ id: poleId, name: "Commerce AI", status: "active", parent_id: ministryId }];
          }
          if (query.includes("SELECT * FROM pole_mandates")) return [existing];
          if (query.includes("INSERT INTO pole_mandates")) {
            savedMandateValues = values;
            return [{ ...existing, unit_id: poleId }];
          }
          if (query.includes("INSERT INTO audit_events")) return [];
          throw new Error("Unexpected SQL in test: " + query);
        }
      });
    }
  };
  const result = await handleCommandCenterRequest({
    method: "PUT",
    pathname: "/api/poles/" + poleId,
    actor: president,
    readBody: async () => ({ name: "Commerce AI", status: "active" }),
    database
  });
  assert.equal(result.status, 200);
  assert.ok(savedMandateValues);
  assert.equal(savedMandateValues[1], existing.mandate);
  assert.deepEqual(JSON.parse(savedMandateValues[2]), existing.objectives);
  assert.equal(savedMandateValues[3], null);
  assert.equal(savedMandateValues[4], true);
  assert.equal(savedMandateValues[5], 180);
  assert.equal(savedMandateValues[6], 12.5);
  assert.equal(savedMandateValues[7], 75);
});
