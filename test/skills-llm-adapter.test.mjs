import test from "node:test";
import assert from "node:assert/strict";
import { createCompatibleLlmExecutor } from "../src/skills/llm/compatible-chat.mjs";

const request = {
  skill: { id: "research-verification", version: "1.0.0" },
  instructions: "Analyse les sources et retourne un JSON.",
  input: { question: "test" },
  mode: "evaluation",
  policy: { toolsAvailable: false, networkAvailable: false, externalEffectsAllowed: false }
};

test("refuse les configurations incomplètes et les URLs non HTTPS", () => {
  assert.throws(() => createCompatibleLlmExecutor(), /Clé API absente/);
  assert.throws(() => createCompatibleLlmExecutor({
    apiKey: "secret", baseUrl: "http://provider.example", model: "model"
  }), /HTTPS/);
});

test("appelle un endpoint compatible sans exposer d'outils et parse le JSON", async () => {
  let captured;
  const executor = createCompatibleLlmExecutor({
    apiKey: "test-secret",
    baseUrl: "https://llm.example/v1",
    model: "test-model",
    provider: "test-provider",
    fetchImpl: async (url, options) => {
      captured = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: '{"decision":"proceed"}' } }],
          usage: { prompt_tokens: 12, completion_tokens: 5 }
        })
      };
    }
  });
  const result = await executor(request);
  assert.equal(captured.url, "https://llm.example/v1/chat/completions");
  assert.equal(captured.options.headers.authorization, "Bearer test-secret");
  assert.equal(captured.body.model, "test-model");
  assert.equal(captured.body.tools, undefined);
  assert.equal(captured.body.messages.length, 2);
  assert.deepEqual(result.output, { decision: "proceed" });
  assert.equal(result.provider, "test-provider");
  assert.equal(result.usage.completion_tokens, 5);
});

test("refuse une réponse non JSON et masque les erreurs réseau", async () => {
  const invalid = createCompatibleLlmExecutor({
    apiKey: "secret", baseUrl: "https://llm.example/v1", model: "test",
    fetchImpl: async () => ({
      ok: true, json: async () => ({ choices: [{ message: { content: "not json" } }] })
    })
  });
  await assert.rejects(invalid(request), { code: "LLM_INVALID_JSON" });

  const broken = createCompatibleLlmExecutor({
    apiKey: "secret", baseUrl: "https://llm.example/v1", model: "test",
    fetchImpl: async () => { throw new Error("sensitive network detail"); }
  });
  await assert.rejects(broken(request), (error) => {
    assert.equal(error.code, "LLM_TRANSPORT_ERROR");
    assert.equal(error.message.includes("sensitive"), false);
    return true;
  });
});
