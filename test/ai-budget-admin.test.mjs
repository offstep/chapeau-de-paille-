import test from "node:test";
import assert from "node:assert/strict";
import { validateGlobalAiBudget, validateAgentAiBudget, validateAiIdentity } from "../src/ai/budget-admin.mjs";

test("global budget accepts zero as unlimited while retaining the explicit switch", () => {
  assert.deepEqual(validateGlobalAiBudget({ enabled: true, monthlyLimitMicroUsd: 5_000_000 }), { enabled: true, monthlyLimitMicroUsd: 5_000_000 });
  assert.deepEqual(validateGlobalAiBudget({ enabled: true, monthlyLimitMicroUsd: 0 }), { enabled: true, monthlyLimitMicroUsd: 0 });
  assert.throws(() => validateGlobalAiBudget({ enabled: "true", monthlyLimitMicroUsd: 5 }), /booléen/);
  assert.throws(() => validateGlobalAiBudget({ enabled: true, monthlyLimitMicroUsd: 1.5 }), /entier/);
});

test("agent budget requires unique priced models when enabled", () => {
  assert.deepEqual(validateAgentAiBudget({ enabled: true, monthlyLimitMicroUsd: 2_000_000, allowedModels: ["gpt-test"] }, ["gpt-test"]), {
    enabled: true, monthlyLimitMicroUsd: 2_000_000, allowedModels: ["gpt-test"]
  });
  assert.throws(() => validateAgentAiBudget({ enabled: true, monthlyLimitMicroUsd: 2, allowedModels: [] }, ["gpt-test"]), /au moins un modèle/);
  assert.throws(() => validateAgentAiBudget({ enabled: true, monthlyLimitMicroUsd: 2, allowedModels: ["gpt-test"] }, []), /tarification serveur/);
  assert.throws(() => validateAgentAiBudget({ enabled: true, monthlyLimitMicroUsd: 2, allowedModels: ["gpt-unknown"] }, ["gpt-test"]), /tarification/);
  assert.throws(() => validateAgentAiBudget({ enabled: false, monthlyLimitMicroUsd: 2, allowedModels: ["gpt-test", "gpt-test"] }, ["gpt-test"]), /doublon/);
});

test("identity mapping accepts only valid agent UUIDs and explicit states", () => {
  const agentId = "123e4567-e89b-42d3-a456-426614174000";
  assert.deepEqual(validateAiIdentity({ authUserId: "neon-user-123", agentId }), { authUserId: "neon-user-123", agentId, status: "active" });
  assert.throws(() => validateAiIdentity({ authUserId: "neon-user-123", agentId: "not-a-uuid" }), /Identifiant d'agent/);
  assert.throws(() => validateAiIdentity({ authUserId: "neon-user-123", agentId, status: "deleted" }), /Statut/);
});
