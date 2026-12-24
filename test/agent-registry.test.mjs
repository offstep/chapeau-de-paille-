import test from "node:test";
import assert from "node:assert/strict";
import { AGENT_PROFILE_IDS, AGENT_REGISTRY, getAgentProfile, isKnownAgentProfile, listAgentProfiles } from "../src/domain/agent-registry.mjs";

test("loads exactly 83 canonical standby profiles", () => {
  assert.equal(AGENT_REGISTRY.rosterCount, 83);
  assert.equal(listAgentProfiles().length, 83);
  assert.equal(new Set(AGENT_PROFILE_IDS).size, 83);
  assert.ok(listAgentProfiles().every(profile => profile.status === "standby" && profile.enabled === false && profile.activation === "on-demand"));
});

test("retains the three consolidation decisions without duplicate canonical IDs", () => {
  assert.equal(getAgentProfile("reviewer"), null);
  assert.equal(getAgentProfile("security-auditor"), null);
  assert.equal(getAgentProfile("database-reviewer"), null);
  assert.deepEqual(getAgentProfile("code-reviewer").mergedFrom, ["reviewer"]);
  assert.deepEqual(getAgentProfile("security-reviewer").mergedFrom, ["security-auditor"]);
  assert.deepEqual(getAgentProfile("postgres-pro").mergedFrom, ["database-reviewer"]);
});

test("rejects unknown profile IDs", () => {
  assert.equal(isKnownAgentProfile("not-a-real-agent"), false);
  assert.equal(getAgentProfile(null), null);
});
