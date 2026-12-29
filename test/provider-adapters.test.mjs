import test from "node:test";
import assert from "node:assert/strict";
import { createProviderAdapters } from "../src/integrations/provider-adapters.mjs";

const key = { apiKey: "test-secret-value" };

test("all seven adapters perform a bounded provider-specific connection check", async () => {
  const providers = ["openai","anthropic","google-gemini","mistral","tavily","brave-search","firecrawl"];
  for (const providerId of providers) {
    let request;
    const adapter = createProviderAdapters({ fetchImpl: async (url, options) => { request={url,options}; return {ok:true,status:200}; } })[providerId];
    assert.equal((await adapter.test({secret:key})).ok,true);
    assert.equal(request.options.redirect,"error");
    assert.ok(request.options.signal);
  }
});

test("text generation calls fixed provider endpoints and normalizes output", async () => {
  const cases = [
    ["openai",{output_text:"hello"},"https://api.openai.com/v1/responses"],
    ["anthropic",{content:[{type:"text",text:"hello"}]},"https://api.anthropic.com/v1/messages"],
    ["google-gemini",{candidates:[{content:{parts:[{text:"hello"}]}}]},"https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent"],
    ["mistral",{choices:[{message:{content:"hello"}}]},"https://api.mistral.ai/v1/chat/completions"]
  ];
  for (const [providerId,responseBody,expectedUrl] of cases) {
    let request;
    const adapter=createProviderAdapters({fetchImpl:async(url,options)=>{request={url,options};return {ok:true,status:200,text:async()=>JSON.stringify(responseBody)};}})[providerId];
    const result=await adapter.execute({toolKey:"generate_text",input:{model:"gemini-test",prompt:"Say hello",maxOutputTokens:20},secret:key});
    assert.equal(result.ok,true);
    assert.equal(result.output.text,"hello");
    assert.equal(request.url,expectedUrl);
    assert.equal(request.options.redirect,"error");
  }
});

test("text generation accepts the configured 8,192-token output limit", async () => {
  let request;
  const adapter = createProviderAdapters({
    fetchImpl: async (_url, options) => {
      request = options;
      return { ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: "text", text: "ok" }] }) };
    }
  }).anthropic;
  const result = await adapter.execute({
    toolKey: "generate_text",
    input: { model: "claude-test", prompt: "hello", maxOutputTokens: 8192 },
    secret: key
  });
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(request.body).max_tokens, 8192);
  await assert.rejects(() => adapter.execute({
    toolKey: "generate_text",
    input: { model: "claude-test", prompt: "hello", maxOutputTokens: 8193 },
    secret: key
  }), /8 192/);
});

test("search providers normalize results and cap result count", async () => {
  for (const providerId of ["tavily","brave-search"]) {
    const payload=providerId==="tavily"?{results:[{title:"A",url:"https://example.com",content:"snippet"}]}:{web:{results:[{title:"A",url:"https://example.com",description:"snippet"}]}};
    const adapter=createProviderAdapters({fetchImpl:async()=>({ok:true,status:200,text:async()=>JSON.stringify(payload)})})[providerId];
    const result=await adapter.execute({toolKey:"web_search",input:{query:"test",maxResults:1},secret:key});
    assert.equal(result.ok,true);
    assert.equal(result.output.results.length,1);
  }
});

test("Firecrawl rejects non-public or non-HTTPS targets", async () => {
  let called=false;
  const adapter=createProviderAdapters({fetchImpl:async()=>{called=true;return {ok:true,status:200,text:async()=>"{}"};}}).firecrawl;
  for(const url of ["http://example.com","https://localhost","https://127.0.0.1","https://192.168.1.10","https://host.local"]) {
    const result=await adapter.execute({toolKey:"scrape_url",input:{url},secret:key});
    assert.equal(result.ok,false);
  }
  assert.equal(called,false);
});

test("provider failures and oversized input do not expose secrets", async () => {
  const adapter=createProviderAdapters({fetchImpl:async()=>({ok:false,status:401,text:async()=>"private-token-value"})}).openai;
  const denied=await adapter.execute({toolKey:"generate_text",input:{model:"model-x",prompt:"hello"},secret:key});
  assert.equal(denied.ok,false);
  assert.equal(JSON.stringify(denied).includes(key.apiKey),false);
  await assert.rejects(()=>adapter.execute({toolKey:"generate_text",input:{model:"model-x",prompt:"x".repeat(16001)},secret:key}),/16 000/);
});


test("model catalogues expose exact provider model identifiers without secrets", async () => {
  const cases = [
    ["openai", { data: [{ id: "gpt-test" }] }, "gpt-test"],
    ["anthropic", { data: [{ id: "claude-opus-test", display_name: "Claude Opus Test" }] }, "claude-opus-test"],
    ["google-gemini", { models: [{ name: "models/gemini-test", displayName: "Gemini Test" }] }, "gemini-test"],
    ["mistral", { data: [{ id: "mistral-test" }] }, "mistral-test"]
  ];
  for (const [providerId, payload, expectedId] of cases) {
    let request;
    const adapter = createProviderAdapters({
      fetchImpl: async (url, options) => {
        request = { url, options };
        return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
      }
    })[providerId];
    const models = await adapter.listModels({ secret: key });
    assert.equal(models.some(model => model.id === expectedId), true);
    assert.equal(JSON.stringify(models).includes(key.apiKey), false);
    assert.equal(request.options.redirect, "error");
  }
});


test("text generation receives a longer timeout than provider checks", async () => {
  const originalTimeout = AbortSignal.timeout;
  const durations = [];
  AbortSignal.timeout = milliseconds => {
    durations.push(milliseconds);
    return originalTimeout(milliseconds);
  };
  try {
    const adapter = createProviderAdapters({
      timeoutMs: 500,
      generationTimeoutMs: 120000,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ content: [{ type: "text", text: "ok" }] }) })
    }).anthropic;
    const result = await adapter.execute({
      toolKey: "generate_text",
      input: { model: "claude-test", prompt: "hello", maxOutputTokens: 10 },
      secret: key
    });
    assert.equal(result.ok, true);
    assert.ok(durations.includes(120000));
  } finally {
    AbortSignal.timeout = originalTimeout;
  }
});


test("Anthropic empty successful responses preserve safe diagnostics and usage", async () => {
  const payload = {
    id: "msg_test_123",
    type: "message",
    role: "assistant",
    model: "claude-opus-test",
    content: [{ type: "thinking", thinking: "hidden" }],
    stop_reason: "end_turn",
    usage: { input_tokens: 120, output_tokens: 18 }
  };
  const adapter = createProviderAdapters({
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(payload) })
  }).anthropic;
  const result = await adapter.execute({
    toolKey: "generate_text",
    input: { model: "claude-opus-test", prompt: "hello", maxOutputTokens: 20 },
    secret: key
  });
  assert.equal(result.ok, false);
  assert.equal(result.statusCode, 200);
  assert.equal(result.usage.input_tokens, 120);
  assert.equal(result.diagnostic.responseId, "msg_test_123");
  assert.equal(result.diagnostic.stopReason, "end_turn");
  assert.deepEqual(result.diagnostic.contentBlockTypes, ["thinking"]);
  assert.equal(JSON.stringify(result.diagnostic).includes("hidden"), false);
});
