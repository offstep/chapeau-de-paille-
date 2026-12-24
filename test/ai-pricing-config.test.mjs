import test from "node:test";
import assert from "node:assert/strict";
import { parseOpenAiPricing } from "../src/server.mjs";

test("accepts complete, integer server-side model pricing", () => {
  const pricing = parseOpenAiPricing({
    OPENAI_MODEL_PRICING_JSON: JSON.stringify({
      "gpt-test": { inputRateMicroUsdPerMillion: 750_000, outputRateMicroUsdPerMillion: 4_500_000 }
    })
  });
  assert.equal(pricing["gpt-test"].inputRateMicroUsdPerMillion, 750_000);
});

test("rejects empty, incomplete, negative, fractional and zero-priced model catalogs", () => {
  const invalid = [
    "{}",
    "[]",
    JSON.stringify({ "gpt-test": { inputRateMicroUsdPerMillion: 1 } }),
    JSON.stringify({ "gpt-test": { inputRateMicroUsdPerMillion: -1, outputRateMicroUsdPerMillion: 1 } }),
    JSON.stringify({ "gpt-test": { inputRateMicroUsdPerMillion: 1.5, outputRateMicroUsdPerMillion: 1 } }),
    JSON.stringify({ "gpt-test": { inputRateMicroUsdPerMillion: 0, outputRateMicroUsdPerMillion: 0 } })
  ];
  for (const value of invalid) {
    assert.throws(() => parseOpenAiPricing({ OPENAI_MODEL_PRICING_JSON: value }), error => error.statusCode === 503);
  }
});

test("rejects malformed and absent model pricing configuration", () => {
  assert.throws(() => parseOpenAiPricing({ OPENAI_MODEL_PRICING_JSON: "{" }), error => error.statusCode === 503);
  assert.throws(() => parseOpenAiPricing({}), error => error.statusCode === 503);
});
