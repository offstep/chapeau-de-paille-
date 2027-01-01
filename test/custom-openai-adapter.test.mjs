import test from "node:test";
import assert from "node:assert/strict";
import { createCustomOpenAiAdapter, createPinnedLookup, validateCustomBaseUrl } from "../src/integrations/custom-openai-adapter.mjs";

const publicLookup = async () => [{ address: "8.8.8.8", family: 4 }];
const response = (status, value) => ({ status, body: JSON.stringify(value) });

test("custom API base URL requires HTTPS and globally routable public DNS", async () => {
  await assert.rejects(validateCustomBaseUrl("http://api.example.com", publicLookup), /HTTPS/);
  await assert.rejects(validateCustomBaseUrl("https://localhost", publicLookup), /HTTPS/);
  for (const address of ["127.0.0.1","10.0.0.1","169.254.1.1","100.64.0.1","192.0.2.1","198.18.0.1","203.0.113.10","224.0.0.1","::1","fc00::1","fe80::1","2001:db8::1","::ffff:127.0.0.1","::ffff:8.8.8.8","64:ff9b::808:808","4000::1"]) {
    await assert.rejects(validateCustomBaseUrl("https://api.example.com", async () => [{ address }]), /adresses IP publiques/);
  }
  assert.equal(await validateCustomBaseUrl("https://api.example.com/v1/", publicLookup), "https://api.example.com/v1");
});


test("pinned DNS lookup supports Node's single and all-address callback contracts", () => {
  const lookup = createPinnedLookup("8.8.8.8");
  let single;
  lookup("api.example.com", { all: false }, (...args) => { single = args; });
  assert.deepEqual(single, [null, "8.8.8.8", 4]);

  let all;
  lookup("api.example.com", { all: true }, (...args) => { all = args; });
  assert.deepEqual(all, [null, [{ address: "8.8.8.8", family: 4 }]]);

  assert.throws(() => createPinnedLookup("not-an-ip"), /Adresse IP/);
});

test("connection test pins the validated DNS address and uses GET /models only", async () => {
  const calls = [];
  const adapter = createCustomOpenAiAdapter({ lookupImpl: publicLookup, requestImpl: async input => {
    calls.push(input); return response(200,{data:[{id:"model-a"}]});
  }});
  assert.deepEqual(await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"}), {
    ok:true, message:"API personnalisée joignable : catalogue de modèles reçu."
  });
  assert.equal(calls.length,1);
  assert.match(calls[0].url,/\/models$/);
  assert.equal(calls[0].method,"GET");
  assert.equal(calls[0].address,"8.8.8.8");
  assert.equal(calls[0].headers.authorization,"Bearer secret-key-123");
});

test("model listing and completion normalize OpenAI-compatible responses", async () => {
  const adapter = createCustomOpenAiAdapter({ lookupImpl: publicLookup, requestImpl: async input => {
    if (input.url.endsWith("/models")) return response(200,{data:[{id:"model-a"},{id:"model-a"}]});
    assert.equal(input.method,"POST");
    assert.equal(JSON.parse(input.body).model,"model-a");
    return response(200,{choices:[{message:{content:"Bonjour"}}],usage:{total_tokens:4}});
  }});
  assert.deepEqual(await adapter.listModels({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"}),[{id:"model-a",name:"model-a"}]);
  assert.deepEqual(await adapter.execute({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123",model:"model-a",prompt:"Salut"}),{ok:true,text:"Bonjour",usage:{total_tokens:4}});
});

test("DNS rebinding is rejected if any answer is non-public", async () => {
  let lookups = 0;
  const adapter = createCustomOpenAiAdapter({
    lookupImpl: async () => (++lookups === 1 ? [{address:"8.8.8.8",family:4}] : [{address:"127.0.0.1",family:4}]),
    requestImpl: async () => { throw new Error("must not connect"); }
  });
  const result = await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"});
  assert.equal(result.ok,false);
  assert.match(result.message,/adresses IP publiques/);
});

test("oversized and non-success responses fail with sanitized messages", async () => {
  const adapter = createCustomOpenAiAdapter({ lookupImpl: publicLookup, requestImpl: async () => response(401,{error:"secret-key-123"}) });
  const result = await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"});
  assert.equal(result.ok,false);
  assert.equal(result.message.includes("secret-key-123"),false);
  const huge = createCustomOpenAiAdapter({lookupImpl:publicLookup,maxResponseBytes:8,requestImpl:async()=>({status:200,body:"123456789"})});
  await assert.rejects(huge.listModels({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"}),/volumineuse/);
});

test("redirect responses are rejected and never followed", async () => {
  let calls = 0;
  const adapter = createCustomOpenAiAdapter({lookupImpl:publicLookup,requestImpl:async () => {
    calls++;
    return {status:302,body:"redirect"};
  }});
  const result = await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"});
  assert.equal(result.ok,false);
  assert.equal(calls,1);
  assert.equal(result.message.includes("redirect"),false);
});
