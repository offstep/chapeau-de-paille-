import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProviderTokenUsage, validateSkillUsage } from "../src/domain/skill-usage.mjs";

const agentId = "123e4567-e89b-42d3-a456-426614174000";

test("skill usage validates no-token discovery and loading events", () => {
  const usage = validateSkillUsage({
    agentId, phase: "discovery", tokenCountSource: "not_applicable",
    requestReference: "skill-search-001"
  });
  assert.equal(usage.inputTokens, null);
  assert.equal(usage.outputTokens, null);
  assert.equal(usage.phase, "discovery");
});

test("skill usage rejects fabricated token counts for local-only events", () => {
  assert.throws(() => validateSkillUsage({
    agentId, phase: "loading", tokenCountSource: "not_applicable",
    inputTokens: 12, requestReference: "skill-load-001"
  }), /ne doit pas déclarer de tokens/);
});

test("skill usage requires a valid agent and phase", () => {
  assert.throws(() => validateSkillUsage({
    agentId: "bad", phase: "search", requestReference: "skill-001"
  }), /identifiant d'agent valide/);
});

test("provider usage normalizes OpenAI and Anthropic token fields", () => {
  assert.deepEqual(normalizeProviderTokenUsage("openai", { input_tokens: 42, output_tokens: 9 }), {
    inputTokens: 42, outputTokens: 9, tokenCountSource: "provider"
  });
  assert.deepEqual(normalizeProviderTokenUsage("anthropic", { input_tokens: 20, output_tokens: 5 }), {
    inputTokens: 20, outputTokens: 5, tokenCountSource: "provider"
  });
});

test("provider usage normalizes Gemini and Mistral token fields", () => {
  assert.deepEqual(normalizeProviderTokenUsage("google-gemini", { promptTokenCount: 8, candidatesTokenCount: 3 }), {
    inputTokens: 8, outputTokens: 3, tokenCountSource: "provider"
  });
  assert.deepEqual(normalizeProviderTokenUsage("mistral", { prompt_tokens: 6, completion_tokens: 4 }), {
    inputTokens: 6, outputTokens: 4, tokenCountSource: "provider"
  });
});

test("missing provider usage is unknown rather than estimated", () => {
  assert.deepEqual(normalizeProviderTokenUsage("openai", null), {
    inputTokens: null, outputTokens: null, tokenCountSource: "unknown"
  });
});
