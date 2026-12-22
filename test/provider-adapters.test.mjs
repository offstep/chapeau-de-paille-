import test from "node:test";
import assert from "node:assert/strict";
import { createProviderAdapters } from "../src/integrations/provider-adapters.mjs";

const providers = [
  ["openai", "https://api.openai.com/v1/models", "authorization"],
  ["anthropic", "https://api.anthropic.com/v1/models?limit=1", "x-api-key"],
  ["google-gemini", "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", "x-goog-api-key"],
  ["mistral", "https://api.mistral.ai/v1/models", "authorization"],
  ["tavily", "https://api.tavily.com/search", "authorization"],
  ["brave-search", "https://api.search.brave.com/res/v1/web/search?q=Chapeau%20de%20Paille%20API%20connection%20check&count=1", "x-subscription-token"],
  ["firecrawl", "https://api.firecrawl.dev/v2/team/credit-usage", "authorization"]
];

test("all seven built-in adapters call only their fixed provider endpoint", async () => {
  for (const [providerId, expectedUrl, authHeader] of providers) {
    let called;
    const adapters = createProviderAdapters({
      fetchImpl: async (url, options) => {
        called = { url, options };
        return { ok: true, status: 200 };
      }
    });
    const result = await adapters[providerId].test({ secret: { apiKey: "test-secret-value" } });
    assert.deepEqual(result, { ok: true, message: "Clé API vérifiée auprès du fournisseur." });
    assert.equal(called.url, expectedUrl);
    assert.equal(typeof called.options.headers[authHeader], "string");
    assert.equal(called.options.redirect, "error");
    assert.ok(called.options.signal);
  }
});

test("provider checks never expose credentials or upstream response bodies", async () => {
  const adapters = createProviderAdapters({
    fetchImpl: async () => ({ ok: false, status: 401, text: async () => "secret leaked by upstream" })
  });
  const result = await adapters.openai.test({ secret: { apiKey: "super-secret-token" } });
  assert.deepEqual(result, { ok: false, message: "Clé API refusée : vérifiez la clé et ses autorisations." });
  assert.equal(JSON.stringify(result).includes("super-secret-token"), false);
  assert.equal(JSON.stringify(result).includes("secret leaked"), false);
});

test("provider checks handle missing credentials and network failures safely", async () => {
  const missing = createProviderAdapters().openai;
  assert.equal((await missing.test({ secret: {} })).ok, false);

  const unavailable = createProviderAdapters({ fetchImpl: async () => { throw new Error("network error containing secret"); } });
  assert.deepEqual(await unavailable.firecrawl.test({ secret: { apiKey: "test-secret-value" } }), {
    ok: false,
    message: "Impossible de joindre le fournisseur. Vérifiez sa disponibilité et réessayez."
  });
});

test("Tavily connectivity check is deliberately bounded to one basic result", async () => {
  let request;
  const adapters = createProviderAdapters({ fetchImpl: async (url, options) => {
    request = { url, options };
    return { ok: true, status: 200 };
  } });
  await adapters.tavily.test({ secret: { apiKey: "test-secret-value" } });
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body), {
    query: "Chapeau de Paille API connection check",
    search_depth: "basic",
    max_results: 1,
    include_answer: false
  });
});

test("refresh uses the same safe provider handshake as test", async () => {
  let calls = 0;
  const adapters = createProviderAdapters({ fetchImpl: async () => { calls += 1; return { ok: true, status: 200 }; } });
  await adapters.mistral.refresh({ secret: { apiKey: "test-secret-value" } });
  assert.equal(calls, 1);
});
