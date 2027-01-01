import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";
import { registerIntegrationAdapter } from "../src/integrations/adapter-registry.mjs";
import { registerBuiltInIntegrationAdapters } from "../src/integrations/provider-adapters.mjs";
import { encryptSecret } from "../src/integrations/secret-vault.mjs";

const token = "president-direct-chat-test-token-123456789";
const connectionId = "11111111-1111-4111-8111-111111111111";
const conversationId = "22222222-2222-4222-8222-222222222222";
const userMessageId = "33333333-3333-4333-8333-333333333333";
const assistantMessageId = "44444444-4444-4444-8444-444444444444";
const vaultKey = "a".repeat(64);

function createDatabase({ spent = 0 } = {}) {
  const env = {
    INTEGRATION_VAULT_KEY: vaultKey,
    DIRECT_AI_MODEL_PRICING_JSON: JSON.stringify({
      "apinex:free/model-a": { inputRateMicroUsdPerMillion: 3000000, outputRateMicroUsdPerMillion: 15000000 }
    })
  };
  const encrypted = encryptSecret({ apiKey: "mock-provider-secret" }, env);
  const connection = {
    id: connectionId, connection_id: connectionId, provider_id: "apinex",
    provider_name: "APInex", display_name: "APInex — test", status: "connected",
    last_tested_at: "2026-12-24T00:00:00.000Z", secret_ref: "55555555-5555-4555-8555-555555555555",
    ciphertext: encrypted.ciphertext, iv: encrypted.iv, auth_tag: encrypted.authTag
  };
  const conversation = {
    id: conversationId, title: "Question test", provider_id: "apinex",
    model: "free/model-a", connection_id: connectionId,
    created_at: "2026-12-24T00:00:00.000Z", updated_at: "2026-12-24T00:00:00.000Z"
  };
  const database = {
    async unsafe(query) {
      if (query.includes("FROM integration_connections c JOIN integration_providers")) return [connection];
      if (query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault")) return [connection];
      if (query.includes("FROM direct_ai_messages u JOIN direct_ai_conversations")) return [];
      if (query.includes("sum(COALESCE(actual_cost_micro_usd,estimated_cost_micro_usd))")) return [{ spent }];
      if (query.startsWith("INSERT INTO direct_ai_conversations")) return [conversation];
      if (query.startsWith("INSERT INTO direct_ai_messages(conversation_id,actor_id,role,content,status,idempotency_key")) return [{ id: userMessageId }];
      if (query.startsWith("INSERT INTO direct_ai_messages(conversation_id,actor_id,role,content,status,reply_to_message_id")) return [{ id: assistantMessageId }];
      return [];
    },
    async begin(callback) { return callback(this); }
  };
  return { env, database };
}

async function withServer(env, database, run) {
  const server = createAppServer({
    env: { ...env, AUTH_TOKENS_JSON: JSON.stringify([{ token, role: ROLE.PRESIDENT, actorId: "president-direct-test" }]) },
    databaseFactory: () => database,
    logger: { error() {} }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

test("direct conversation calls only the selected mock provider and persists both messages", async () => {
  const { env, database } = createDatabase();
  let calls = 0;
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }),
    listModels: async ({ secret }) => {
      assert.equal(secret.apiKey, "mock-provider-secret");
      return [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }];
    },
    execute: async ({ toolKey, input, secret }) => {
      calls += 1;
      assert.equal(toolKey, "generate_text");
      assert.equal(input.model, "free/model-a");
      assert.equal(input.maxOutputTokens, 8192);
      assert.equal(secret.apiKey, "mock-provider-secret");
      return { ok: true, output: { text: "Réponse simulée de Claude." }, usage: { input_tokens: 10, output_tokens: 20 } };
    }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "direct-chat-123456" },
        body: JSON.stringify({ connectionId, model: "free/model-a", message: "Bonjour Claude" })
      });
      assert.equal(response.status, 201);
      const payload = await response.json();
      assert.equal(payload.assistantMessage.content, "Réponse simulée de Claude.");
      assert.equal(payload.conversation.model, "free/model-a");
      assert.equal(payload.usage.inputTokens, 10);
      assert.equal(JSON.stringify(payload).includes("mock-provider-secret"), false);
      assert.equal(calls, 1);
    });
  } finally {
    unregister();
    registerBuiltInIntegrationAdapters();
  }
});

test("direct conversation does not block provider execution when historical spend exceeds the former ceiling", async () => {
  const { env, database } = createDatabase({ spent: 100000000 });
  let calls = 0;
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }),
    listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => { calls += 1; return { ok: true, output: { text: "should not run" } }; }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "direct-chat-budget-123" },
        body: JSON.stringify({ connectionId, model: "free/model-a", message: "Encore une question" })
      });
      assert.equal(response.status, 201);
      assert.equal((await response.json()).assistantMessage.content, "should not run");
      assert.equal(calls, 1);
    });
  } finally {
    unregister();
    registerBuiltInIntegrationAdapters();
  }
});

test("direct conversation rejects a model absent from the live provider catalogue", async () => {
  const { env, database } = createDatabase();
  let calls = 0;
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }), listModels: async () => [],
    execute: async () => { calls += 1; return { ok: true, output: { text: "no" } }; }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "invalid-model-1234" },
        body: JSON.stringify({ connectionId, model: "free/model-a", message: "Bonjour" })
      });
      assert.equal(response.status, 400);
      assert.match((await response.json()).error, /catalogue actuel/);
      assert.equal(calls, 0);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});

test("direct conversation refuses a connection whose secret is missing", async () => {
  const { env, database } = createDatabase();
  const originalUnsafe = database.unsafe.bind(database);
  database.unsafe = async query => query.includes("FROM integration_connections c LEFT JOIN integration_secret_vault") ? [] : originalUnsafe(query);
  let calls = 0;
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }), listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => { calls += 1; return { ok: true, output: { text: "no" } }; }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "missing-secret-1234" },
        body: JSON.stringify({ connectionId, model: "free/model-a", message: "Bonjour" })
      });
      assert.equal(response.status, 409);
      assert.match((await response.json()).error, /connexion fournisseur active et testée/);
      assert.equal(calls, 0);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});

test("direct conversation replays a completed idempotent request without a second provider call", async () => {
  const { env, database } = createDatabase();
  const originalUnsafe = database.unsafe.bind(database);
  database.unsafe = async (query, params) => {
    if (query.includes("SELECT u.id,u.content,u.status,u.conversation_id,c.connection_id")) {
      return [{
        id: userMessageId, content: "Bonjour", status: "completed", conversation_id: conversationId,
        connection_id: connectionId, provider_id: "apinex", model: "free/model-a",
        assistant_id: assistantMessageId, assistant_content: "Réponse déjà enregistrée.",
        usage: { inputTokens: 1, outputTokens: 2 }, actual_cost_micro_usd: 33
      }];
    }
    if (query.startsWith("SELECT id,title,provider_id,model,created_at,updated_at FROM direct_ai_conversations")) {
      return [{ id: conversationId, title: "Bonjour", provider_id: "apinex", model: "free/model-a",
        created_at: "2026-12-24T00:00:00.000Z", updated_at: "2026-12-24T00:00:00.000Z" }];
    }
    return originalUnsafe(query, params);
  };
  let calls = 0;
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }), listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => { calls += 1; return { ok: true, output: { text: "should not run" } }; }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "replay-request-1234" },
        body: JSON.stringify({ connectionId, model: "free/model-a", message: "Bonjour" })
      });
      assert.equal(response.status, 200);
      const payload = await response.json();
      assert.equal(payload.duplicate, true);
      assert.equal(payload.assistantMessage.content, "Réponse déjà enregistrée.");
      assert.equal(calls, 0);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});

test("direct conversation marks a thrown provider timeout uncertain and reserves its estimate", async () => {
  const { env, database } = createDatabase();
  const originalUnsafe = database.unsafe.bind(database);
  let uncertainUpdate = false;
  database.unsafe = async (query, params) => {
    if (query.startsWith("SELECT id,title,provider_id,model,connection_id FROM direct_ai_conversations")) {
      return [{ id: conversationId, title: "Question test", provider_id: "apinex", model: "free/model-a", connection_id: connectionId }];
    }
    if (query.startsWith("UPDATE direct_ai_messages SET status=$2,error_message=$3")) uncertainUpdate = params[1] === "uncertain";
    return originalUnsafe(query, params);
  };
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }), listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => { throw new Error("timeout"); }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "timeout-request-1234" },
        body: JSON.stringify({ message: "Continue" })
      });
      assert.equal(response.status, 502);
      assert.match((await response.json()).error, /Notre API a perdu la confirmation/);
      assert.equal(uncertainUpdate, true);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});

test("direct conversation treats pre-dispatch adapter validation errors as definite local failures", async () => {
  const { env, database } = createDatabase();
  const originalUnsafe = database.unsafe.bind(database);
  let failedUpdate = false;
  database.unsafe = async (query, params) => {
    if (query.startsWith("SELECT id,title,provider_id,model,connection_id FROM direct_ai_conversations")) {
      return [{ id: conversationId, title: "Question test", provider_id: "apinex", model: "free/model-a", connection_id: connectionId }];
    }
    if (query.startsWith("UPDATE direct_ai_messages SET status=$2,error_message=$3")) {
      failedUpdate = params[1] === "failed";
    }
    return originalUnsafe(query, params);
  };
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }),
    listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => { throw Object.assign(new Error("Limite locale invalide."), { statusCode: 400 }); }
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "local-validation-1234" },
        body: JSON.stringify({ message: "Continue" })
      });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error, "Limite locale invalide.");
      assert.equal(failedUpdate, true);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});

test("direct conversation records a definite provider rejection as failed", async () => {
  const { env, database } = createDatabase();
  const originalUnsafe = database.unsafe.bind(database);
  let failedUpdate = false;
  database.unsafe = async (query, params) => {
    if (query.startsWith("SELECT id,title,provider_id,model,connection_id FROM direct_ai_conversations")) {
      return [{ id: conversationId, title: "Question test", provider_id: "apinex", model: "free/model-a", connection_id: connectionId }];
    }
    if (query.startsWith("UPDATE direct_ai_messages SET status=$2")) failedUpdate = params[1] === "failed";
    return originalUnsafe(query, params);
  };
  const unregister = registerIntegrationAdapter("apinex", {
    test: async () => ({ ok: true }), listModels: async () => [{ id: "free/model-a", name: "APInex Free Test", tier: "free", available: true }],
    execute: async () => ({ ok: false, statusCode: 400, message: "Requête refusée." })
  });
  try {
    await withServer(env, database, async baseUrl => {
      const response = await fetch(`${baseUrl}/api/direct-conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "idempotency-key": "provider-error-1234" },
        body: JSON.stringify({ message: "Continue" })
      });
      assert.equal(response.status, 502);
      assert.equal((await response.json()).error, "Requête refusée.");
      assert.equal(failedUpdate, true);
    });
  } finally { unregister(); registerBuiltInIntegrationAdapters(); }
});
