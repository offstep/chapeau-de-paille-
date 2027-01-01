import test from "node:test";
import assert from "node:assert/strict";
import { runConnectedProviderForAgent } from "../src/ai/connected-provider-runtime.mjs";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";
import { encryptSecret } from "../src/integrations/secret-vault.mjs";

const connectionId = "11111111-1111-4111-8111-111111111111";
const agentId = "22222222-2222-4222-8222-222222222222";
const missionId = "33333333-3333-4333-8333-333333333333";
const vaultKey = "a".repeat(64);

function setup({ model, paidModelsEnabled = false, pricingEnabled = false } = {}) {
  const env = { INTEGRATION_VAULT_KEY: vaultKey };
  const encrypted = encryptSecret({ apiKey: "mock-apinex-secret" }, env);
  const connection = {
    id: connectionId, provider_id: "apinex", status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const statements = [];
  const database = {
    async unsafe(query) {
      statements.push(query);
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("FROM api_pricing_settings")) return [{ enabled: pricingEnabled }];
      if (query.includes("FROM apinex_model_authorization")) return [{ paid_models_enabled: paidModelsEnabled }];
      if (query.includes("UPDATE ai_inference_idempotency")) return [{ id: "claim-1" }];
      return [];
    },
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("INSERT INTO ai_inference_idempotency")) return [{ id: "claim-1" }];
          return [];
        }
      });
    }
  };
  let executions = 0;
  const adapter = {
    test: async () => ({ ok: true }),
    listModels: async ({ secret }) => {
      assert.equal(secret.apiKey, "mock-apinex-secret");
      return [model];
    },
    execute: async ({ toolKey, input, secret }) => {
      executions += 1;
      assert.equal(toolKey, "generate_text");
      assert.equal(input.model, model.id);
      assert.equal(secret.apiKey, "mock-apinex-secret");
      return {
        ok: true,
        output: { text: "Réponse APInex." },
        usage: { prompt_tokens: 10, completion_tokens: 20 },
        diagnostic: { responseId: "apinex-request-1" }
      };
    }
  };
  const unregister = registerIntegrationAdapter("apinex", adapter);
  return { env, database, statements, get executions() { return executions; }, unregister };
}

test("mission runtime executes a free model from the trusted APInex catalogue", async () => {
  const fixture = setup({ model: { id: "free/model-a", tier: "free", available: true } });
  try {
    const result = await runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "apinex",
      model: "free/model-a", input: "Analyse.", maxOutputTokens: 100,
      idempotencyKey: "mission-apinex-free-001", database: fixture.database, env: fixture.env
    });
    assert.equal(fixture.executions, 1);
    assert.equal(result.provider, "apinex");
    assert.equal(result.model, "free/model-a");
    assert.equal(result.text, "Réponse APInex.");
    assert.equal(result.usage.inputTokens, 10);
    assert.equal(result.usage.outputTokens, 20);
    assert.equal(result.usage.costMicroUsd, null);
    assert.equal(JSON.stringify(result).includes("mock-apinex-secret"), false);
  } finally {
    fixture.unregister();
  }
});

test("mission runtime rejects every direct model provider before dispatch", async () => {
  const fixture = setup({ model: { id: "claude-test", tier: "paid", available: true } });
  try {
    await assert.rejects(runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "anthropic",
      model: "claude-test", input: "Analyse.",
      idempotencyKey: "mission-direct-provider-001",
      database: fixture.database, env: fixture.env
    }), error => error.statusCode === 403 && error.message.includes("APInex-only"));
    assert.equal(fixture.executions, 0);
  } finally {
    fixture.unregister();
  }
});

test("paid APInex models are denied when presidential authorization is off", async () => {
  const fixture = setup({
    model: { id: "vendor/model-paid", tier: "paid", available: true },
    paidModelsEnabled: false
  });
  try {
    await assert.rejects(runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "apinex",
      model: "vendor/model-paid", input: "Analyse.",
      idempotencyKey: "mission-apinex-paid-off",
      database: fixture.database, env: fixture.env
    }), error => error.statusCode === 403 && error.message.includes("désactivés"));
    assert.equal(fixture.executions, 0);
  } finally {
    fixture.unregister();
  }
});

test("paid APInex models stay blocked even when authorized until wallet and budget gates exist", async () => {
  const fixture = setup({
    model: { id: "vendor/model-paid", tier: "paid", available: true },
    paidModelsEnabled: true
  });
  try {
    await assert.rejects(runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "apinex",
      model: "vendor/model-paid", input: "Analyse.",
      idempotencyKey: "mission-apinex-paid-gates-missing",
      database: fixture.database, env: fixture.env
    }), error => error.statusCode === 403 && error.message.includes("contrôles de solde"));
    assert.equal(fixture.executions, 0);
  } finally {
    fixture.unregister();
  }
});

test("mission runtime rejects an untested or revoked APInex connection before dispatch", async () => {
  const env = { INTEGRATION_VAULT_KEY: vaultKey };
  const database = {
    async unsafe() {
      return [{ id: connectionId, provider_id: "apinex", status: "revoked" }];
    },
    async begin(callback) { return callback({ unsafe: async () => [] }); }
  };
  await assert.rejects(runConnectedProviderForAgent({
    agentId, missionId, connectionId, providerId: "apinex",
    model: "free/model-a", input: "Analyse.",
    idempotencyKey: "mission-apinex-revoked",
    database, env
  }), error => error.statusCode === 409);
});
