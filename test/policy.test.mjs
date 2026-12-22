import test from "node:test";
import assert from "node:assert/strict";
import { ACTION, ROLE, authorize } from "../src/domain/policy.mjs";

test("technical admin can manage user accounts", () => {
  assert.equal(authorize({ role: ROLE.ADMIN, action: ACTION.MANAGE_USERS }).allowed, true);
});

test("technical admin can view general reports", () => {
  assert.equal(authorize({ role: ROLE.ADMIN, action: ACTION.VIEW_REPORTS }).allowed, true);
});

test("technical admin cannot exercise presidential decision powers", () => {
  for (const action of [
    ACTION.DECIDE_PROPOSAL,
    ACTION.APPROVE_STAFFING_REQUEST,
    ACTION.APPROVE_MAJOR_INVESTMENT,
    ACTION.REVIEW_WALLET_REQUEST,
    ACTION.EXECUTE_WALLET_REQUEST,
    ACTION.CONFIRM_REVENUE,
    ACTION.STOP_OPERATION,
    ACTION.APPOINT_STRATEGIC_ROLE
  ]) {
    assert.equal(authorize({ role: ROLE.ADMIN, action }).allowed, false, `admin must not receive ${action}`);
  }
});

test("unassigned role cannot manage users", () => {
  assert.equal(authorize({ role: null, action: ACTION.MANAGE_USERS }).allowed, false);
});

test("catalog management is restricted to President and technical admin", () => {
  assert.equal(authorize({ role: ROLE.PRESIDENT, action: ACTION.MANAGE_CATALOG }).allowed, true);
  assert.equal(authorize({ role: ROLE.ADMIN, action: ACTION.MANAGE_CATALOG }).allowed, true);
  for (const role of [ROLE.STATE_MAJOR, ROLE.PRIME_MINISTER, ROLE.MINISTER, ROLE.GOVERNOR, ROLE.MAYOR, ROLE.NEIGHBORHOOD_CHIEF, ROLE.AGENT]) {
    assert.equal(authorize({ role, action: ACTION.MANAGE_CATALOG }).allowed, false, `${role} must not manage catalog`);
  }
});


test("integration administration is restricted to President and technical admin", () => {
  assert.equal(authorize({ role: ROLE.PRESIDENT, action: ACTION.MANAGE_INTEGRATIONS }).allowed, true);
  assert.equal(authorize({ role: ROLE.ADMIN, action: ACTION.MANAGE_INTEGRATIONS }).allowed, true);
  for (const role of [ROLE.STATE_MAJOR, ROLE.PRIME_MINISTER, ROLE.MINISTER, ROLE.GOVERNOR, ROLE.MAYOR, ROLE.NEIGHBORHOOD_CHIEF, ROLE.AGENT]) {
    assert.equal(authorize({ role, action: ACTION.MANAGE_INTEGRATIONS }).allowed, false, `${role} must not manage integrations`);
  }
});
