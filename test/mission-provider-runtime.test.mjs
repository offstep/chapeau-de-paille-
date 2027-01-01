import test from "node:test";
import assert from "node:assert/strict";
import { runConnectedProviderForAgent } from "../src/ai/connected-provider-runtime.mjs";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";
import { encryptSecret } from "../src/integrations/secret-vault.mjs";

const connectionId = "11111111-1111-4111-8111-111111111111";
const agentId = "22222222-2222-4222-8222-222222222222";
const missionId = "33333333-3333-4333-8333-333333333333";
const vaultKey = "a".repeat(64);

test("mission provider runtime validates the connection and executes without budget tables", async () => {
  const env = {
    INTEGRATION_VAULT_KEY: vaultKey,
  };
  const encrypted = encryptSecret({ apiKey: "mock-provider-secret" }, env);
  const statements = [];
  const connection = {
    id: connectionId, provider_id: "anthropic", status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const database = {
    async unsafe(query) {
      statements.push(query);
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("UPDATE ai_inference_idempotency")) return [{ id: "claim-1" }];
      return [];
    },
    async begin(callback) {
      return callback({
        async unsafe(query) {
          statements.push(query);
          if (query.includes("INSERT INTO ai_inference_idempotency")) return [{ id: "claim-1" }];
          if (query.includes("UPDATE ai_inference_idempotency")) return [{ id: "claim-1" }];
          return [];
        }
      });
    }
  };
  let calls = 0;
  const unregister = registerIntegrationAdapter("anthropic", {
    test: async () => ({ ok: true }),
    listModels: async ({ secret }) => {
      assert.equal(secret.apiKey, "mock-provider-secret");
      return [{ id: "claude-test", name: "Claude Test" }];
    },
    execute: async ({ toolKey, input, secret }) => {
      calls += 1;
      assert.equal(toolKey, "generate_text");
      assert.equal(input.model, "claude-test");
      assert.equal(secret.apiKey, "mock-provider-secret");
      return { ok: true, output: { text: "Analyse terminée." }, usage: { input_tokens: 10, output_tokens: 20 }, diagnostic: { responseId: "provider-request-1" } };
    }
  });
  try {
    const result = await runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "anthropic",
      model: "claude-test", input: "Analyse ce marché.", maxOutputTokens: 100,
      idempotencyKey: "mission-work-test-123", database, env
    });
    assert.equal(calls, 1);
    assert.equal(result.provider, "anthropic");
    assert.equal(result.model, "claude-test");
    assert.equal(result.text, "Analyse terminée.");
    assert.equal(result.usage.inputTokens, 10);
    assert.equal(result.usage.outputTokens, 20);
    assert.equal(result.usage.costMicroUsd, null);
    assert.equal(statements.some(query => /reserve_ai_usage|settle_ai_usage_reservation/.test(query)), false);
    assert.equal(JSON.stringify(result).includes("mock-provider-secret"), false);
  } finally {
    unregister();
  }
});

test("mission provider runtime rejects a disconnected or untested connection before dispatch", async () => {
  const database = {
    async unsafe() { return [{ id: connectionId, provider_id: "anthropic", status: "revoked" }]; },
    async begin(callback) { return callback({ unsafe: async () => [] }); }
  };
  await assert.rejects(
    runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "anthropic", model: "claude-test",
      input: "Analyse.", idempotencyKey: "mission-work-test-456", database, env: { INTEGRATION_VAULT_KEY: vaultKey }
    }),
    error => error.statusCode === 409
  );
});

test("mission provider runtime requires model pricing only when API pricing is enabled", async () => {
  const encrypted = encryptSecret({ apiKey: "mock-provider-secret" }, { INTEGRATION_VAULT_KEY: vaultKey });
  const connection = {
    id: connectionId, provider_id: "anthropic", status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const database = {
    async unsafe(query) {
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("FROM api_pricing_settings")) return [{ enabled: true }];
      return [];
    },
    async begin(callback) { return callback({ unsafe: async () => [] }); }
  };
  await assert.rejects(
    runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId: "anthropic", model: "claude-test",
      input: "Analyse.", idempotencyKey: "mission-work-priced-123", database,
      env: { INTEGRATION_VAULT_KEY: vaultKey }
    }),
    error => error.statusCode === 503 && error.message.includes("Tarification")
  );
});


test("custom-provider mission runtime consumes the direct rate-limit bucket before dispatch", async () => {
  const providerId = "custom-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const env = { INTEGRATION_VAULT_KEY: vaultKey };
  const encrypted = encryptSecret({ apiKey: "mock-apinex-secret" }, env);
  const statements = [];
  const connection = {
    id: connectionId, provider_id: providerId, status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const database = {
    async unsafe(query, values) {
      statements.push({ query, values });
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("INSERT INTO integration_rate_limits")) return [{ request_count: 1 }];
      if (query.includes("UPDATE ai_inference_idempotency")) return [{ id: "claim-custom-1" }];
      return [];
    },
    async begin(callback) {
      return callback({
        async unsafe(query, values) {
          statements.push({ query, values });
          if (query.includes("INSERT INTO ai_inference_idempotency")) return [{ id: "claim-custom-1" }];
          return [];
        }
      });
    }
  };
  let dispatched = 0;
  const unregister = registerIntegrationAdapter(providerId, {
    test: async () => ({ ok: true }),
    listModels: async ({ secret }) => {
      assert.equal(secret.apiKey, "mock-apinex-secret");
      return [{ id: "apn-model-v1", name: "APInex model v1" }];
    },
    execute: async ({ input }) => {
      dispatched += 1;
      assert.equal(input.model, "apn-model-v1");
      return { ok: true, output: { text: "Mission exécutée." }, usage: null };
    }
  });
  try {
    const result = await runConnectedProviderForAgent({
      agentId, missionId, connectionId, providerId,
      model: "apn-model-v1", input: "Exécute la mission.",
      idempotencyKey: "mission-apinex-direct-001", database, env
    });
    const rateLimitCall = statements.find(item => item.query.includes("INSERT INTO integration_rate_limits"));
    assert.ok(rateLimitCall, "the direct rate limiter must be called");
    assert.equal(dispatched, 1);
    assert.equal(result.text, "Mission exécutée.");
  } finally {
    unregister();
  }
});

test("custom-provider mission runtime rejects a model ID absent from the live provider catalog", async () => {
  const providerId = "custom-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const env = { INTEGRATION_VAULT_KEY: vaultKey };
  const encrypted = encryptSecret({ apiKey: "mock-apinex-secret" }, env);
  const connection = {
    id: connectionId, provider_id: providerId, status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const database = {
    async unsafe(query) {
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("INSERT INTO integration_rate_limits")) return [{ request_count: 1 }];
      return [];
    },
    async begin(callback) { return callback({ unsafe: async () => [] }); }
  };
  const unregister = registerIntegrationAdapter(providerId, {
    test: async () => ({ ok: true }),
    listModels: async () => [{ id: "apn-model-v1", name: "APInex model v1" }],
    execute: async () => { throw new Error("must not dispatch an unknown model"); }
  });
  try {
    await assert.rejects(
      runConnectedProviderForAgent({
        agentId, missionId, connectionId, providerId,
        model: "not-in-catalog", input: "Exécute.",
        idempotencyKey: "mission-apinex-model-002", database, env
      }),
      error => error.statusCode === 409 && error.message.includes("modèle choisi")
    );
  } finally {
    unregister();
  }
});


test("custom-provider mission runtime labels catalogue failures without exposing provider secrets", async () => {
  const providerId = "custom-cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const env = { INTEGRATION_VAULT_KEY: vaultKey };
  const encrypted = encryptSecret({ apiKey: "mock-apinex-secret", baseUrl: "https://api.example.com/v1" }, env);
  const connection = {
    id: connectionId, provider_id: providerId, status: "connected",
    last_tested_at: "2027-01-01T00:00:00.000Z",
    secret_ref: "44444444-4444-4444-8444-444444444444",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const database = {
    async unsafe(query) {
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("INSERT INTO integration_rate_limits")) return [{ request_count: 1 }];
      return [];
    },
    async begin(callback) { return callback({ unsafe: async () => [] }); }
  };
  const unregister = registerIntegrationAdapter(providerId, {
    test: async () => ({ ok: true }),
    listModels: async () => { throw Object.assign(new Error("Catalogue indisponible."), { statusCode: 400 }); },
    execute: async () => { throw new Error("must not dispatch"); }
  });
  try {
    await assert.rejects(
      runConnectedProviderForAgent({
        agentId, missionId, connectionId, providerId,
        model: "model-a", input: "Exécute.", idempotencyKey: "mission-catalogue-fail-003",
        database, env
      }),
      error => error.statusCode === 400 &&
        error.providerStage === "model_catalogue" &&
        !String(error.message).includes("mock-apinex-secret")
    );
  } finally {
    unregister();
  }
});
