import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAiCall, calculateAiUsageCost, createAiUsageEvent } from "../src/ai/usage-governor.mjs";

const pricing = { inputRateMicroUsdPerMillion: 750000, outputRateMicroUsdPerMillion: 4500000 };
const policy = { globalMonthlyLimitMicroUsd: 50_000_000, agents: { "agent-marketing": { enabled: true, models: ["gpt-test"], monthlyLimitMicroUsd: 15_000_000 } } };
const usage = { globalMonthlySpentMicroUsd: 1_000_000, agents: { "agent-marketing": { monthlySpentMicroUsd: 500_000 } } };
const call = (overrides = {}) => evaluateAiCall({ actorId: "agent-marketing", model: "gpt-test", estimatedInputTokens: 1000, maxOutputTokens: 500, pricing, policy, usage, ...overrides });

test("allows calls within the agent quota regardless of global monthly spend", () => assert.equal(call({ usage: { globalMonthlySpentMicroUsd: 9_000_000_000, agents: { "agent-marketing": { monthlySpentMicroUsd: 500_000 } } } }).allowed, true));
test("rejects unknown, disabled agents and unauthorized models", () => {
  assert.equal(call({ actorId: "unknown" }).allowed, false);
  assert.match(call({ model: "other" }).reason, /not allowed/);
});
test("does not enforce a global monthly ceiling", () => { const p = structuredClone(policy); p.agents["agent-marketing"].monthlyLimitMicroUsd = 1_000_000_000; assert.equal(call({ estimatedInputTokens: 10_000_000, maxOutputTokens: 10_000_000, policy: p }).allowed, true); });
test("rejects agent quota overflow", () => {
  const p = structuredClone(policy);
  p.agents["agent-marketing"].monthlyLimitMicroUsd = 500_001;
  assert.match(call({ policy: p }).reason, /Agent monthly/);
});
test("calculates actual input and output cost", () => assert.equal(calculateAiUsageCost({ inputTokens: 1_000_000, outputTokens: 1_000_000, pricing }), 5_250_000));
test("creates auditable usage event", () => {
  const event = createAiUsageEvent({ actorId: "agent-marketing", model: "gpt-test", missionId: "mission-42", inputTokens: 100, outputTokens: 50, pricing, providerRequestId: "req_demo" });
  assert.equal(event.eventType, "ai_model_usage");
  assert.equal(event.costMicroUsd, 300);
});
test("rejects invalid usage counters and token counts", () => {
  assert.equal(call({ usage: { globalMonthlySpentMicroUsd: 0, agents: {} } }).allowed, false);
  assert.throws(() => calculateAiUsageCost({ inputTokens: -1, outputTokens: 0, pricing }));
});
