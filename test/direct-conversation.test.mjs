import test from "node:test";
import assert from "node:assert/strict";
import {
  validateDirectMessage, validateIdempotencyKey, getDirectAiBudgetConfig,
  estimateDirectCostMicroUsd, normalizeDirectUsage, calculateDirectActualCost
} from "../src/integrations/direct-conversation.mjs";

const pricing = {
  "anthropic:claude-test": {
    inputRateMicroUsdPerMillion: 3_000_000,
    outputRateMicroUsdPerMillion: 15_000_000
  }
};

test("direct messages are bounded and normalized", () => {
  assert.deepEqual(validateDirectMessage({ message: "  Bonjour  " }), { message: "Bonjour", maxOutputTokens: 1024 });
  assert.throws(() => validateDirectMessage({ message: " " }), /entre 1 et 16 000/);
  assert.throws(() => validateDirectMessage({ message: "x".repeat(16001) }), /entre 1 et 16 000/);
});

test("direct requests require a bounded idempotency key", () => {
  assert.equal(validateIdempotencyKey("request-1234"), "request-1234");
  assert.throws(() => validateIdempotencyKey("short"), /Idempotency-Key/);
  assert.throws(() => validateIdempotencyKey("x".repeat(129)), /Idempotency-Key/);
});

test("direct calls fail closed when monthly budget or verified prices are absent", () => {
  assert.throws(() => getDirectAiBudgetConfig({}), /DIRECT_AI_MONTHLY_BUDGET_MICRO_USD/);
  assert.throws(() => getDirectAiBudgetConfig({
    DIRECT_AI_MONTHLY_BUDGET_MICRO_USD: "1000000"
  }), /DIRECT_AI_MODEL_PRICING_JSON/);
});

test("direct request estimate reserves input and maximum output cost", () => {
  const config = getDirectAiBudgetConfig({
    DIRECT_AI_MONTHLY_BUDGET_MICRO_USD: "100000000",
    DIRECT_AI_MODEL_PRICING_JSON: JSON.stringify(pricing)
  });
  const estimate = estimateDirectCostMicroUsd({
    providerId: "anthropic", model: "claude-test", prompt: "abcd".repeat(100),
    maxOutputTokens: 1024, pricing: config.pricing
  });
  assert.equal(estimate.estimatedInputTokens, 100);
  assert.equal(estimate.estimatedCostMicroUsd, 15600);
  assert.throws(() => estimateDirectCostMicroUsd({
    providerId: "anthropic", model: "unknown", prompt: "hello",
    maxOutputTokens: 1024, pricing: config.pricing
  }), /Tarification vérifiée absente/);
});

test("provider usage is normalized and actual cost calculated from verified rates", () => {
  const usage = normalizeDirectUsage("anthropic", { input_tokens: 1000, output_tokens: 500 });
  assert.deepEqual(usage, { providerId: "anthropic", inputTokens: 1000, outputTokens: 500 });
  assert.equal(calculateDirectActualCost(usage, pricing["anthropic:claude-test"]), 10500);
  assert.equal(normalizeDirectUsage("anthropic", null), null);
  assert.equal(calculateDirectActualCost(null, pricing["anthropic:claude-test"]), null);
});
