import test from "node:test";
import assert from "node:assert/strict";
import { calculateAiMaximumCost, validateAiBudgetQuoteInput, validateAiPricingRecord } from "../src/domain/ai-budget.mjs";

test("calculates a conservative maximum cost with decimal-safe arithmetic", () => {
  assert.equal(calculateAiMaximumCost({
    maxInputTokens:1_000_000,maxOutputTokens:500_000,
    inputPricePerMillion:"2.50",outputPricePerMillion:"10"
  }),"7.50000000");
  assert.equal(calculateAiMaximumCost({
    maxInputTokens:1,maxOutputTokens:1,
    inputPricePerMillion:"0.00000001",outputPricePerMillion:"0.00000001"
  }),"0.00000002");
});

test("validates provider, model, token ceilings, currency and idempotency reference", () => {
  const input = validateAiBudgetQuoteInput({
    provider:"anthropic",model:"claude-sonnet",maxInputTokens:12000,maxOutputTokens:2048,
    currency:"USD",requestReference:"director-run-0001"
  });
  assert.equal(input.currency,"USD");
  assert.throws(() => validateAiBudgetQuoteInput({...input,maxOutputTokens:2_000_001}),/maxOutputTokens/);
  assert.throws(() => validateAiBudgetQuoteInput({...input,currency:"BTC"}),/Devise/);
  assert.throws(() => validateAiBudgetQuoteInput({...input,requestReference:"short"}),/référence/);
});

test("validates explicit provider price records without inventing rates", () => {
  assert.deepEqual(validateAiPricingRecord({
    provider:"openai",model:"model-x",currency:"EUR",
    inputPricePerMillion:"1.25",outputPricePerMillion:"5"
  }),{
    provider:"openai",model:"model-x",currency:"EUR",
    inputPricePerMillion:"1.25",outputPricePerMillion:"5"
  });
  assert.throws(() => validateAiPricingRecord({
    provider:"openai",model:"model-x",currency:"EUR",
    inputPricePerMillion:"-1",outputPricePerMillion:"5"
  }),/montant décimal/);
});
