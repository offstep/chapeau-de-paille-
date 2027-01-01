import test from "node:test";
import assert from "node:assert/strict";
import { createCustomOpenAiAdapter, validateCustomBaseUrl } from "../src/integrations/custom-openai-adapter.mjs";

const publicLookup = async () => [{ address: "203.0.113.10", family: 4 }];
const response = (status, value) => ({ ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(value) });

test("custom API base URL requires HTTPS and public DNS", async () => {
  await assert.rejects(validateCustomBaseUrl("http://api.example.com", publicLookup), /HTTPS/);
  await assert.rejects(validateCustomBaseUrl("https://localhost", publicLookup), /HTTPS/);
  await assert.rejects(validateCustomBaseUrl("https://api.example.com", async () => [{ address: "127.0.0.1", family: 4 }]), /adresses IP publiques/);
  assert.equal(await validateCustomBaseUrl("https://api.example.com/v1/", publicLookup), "https://api.example.com/v1");
});

test("connection test lists models without generating a paid completion", async () => {
  const calls = [];
  const adapter = createCustomOpenAiAdapter({ lookupImpl: publicLookup, fetchImpl: async (url, options) => { calls.push({url,options}); return response(200,{data:[{id:"model-a"}]}); } });
  assert.deepEqual(await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123",lookupImpl:publicLookup}), {
    ok:true, message:"API personnalisée joignable : catalogue de modèles reçu."
  });
  assert.equal(calls.length,1);
  assert.match(calls[0].url,/\/models$/);
  assert.equal(calls[0].options.method,"GET");
  assert.equal(calls[0].options.redirect,"error");
});

test("model listing and completion normalize OpenAI-compatible responses", async () => {
  const adapter = createCustomOpenAiAdapter({ lookupImpl: publicLookup, fetchImpl: async (url, options) => {
    if (url.endsWith("/models")) return response(200,{data:[{id:"model-a"},{id:"model-a"}]});
    assert.equal(options.method,"POST");
    assert.equal(JSON.parse(options.body).model,"model-a");
    return response(200,{choices:[{message:{content:"Bonjour"}}],usage:{total_tokens:4}});
  }});
  assert.deepEqual(await adapter.listModels({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123"}),[{id:"model-a",name:"model-a"}]);
  assert.deepEqual(await adapter.execute({baseUrl:"https://api.example.com/v1",apiKey:"secret-key-123",model:"model-a",prompt:"Salut"}),{ok:true,text:"Bonjour",usage:{total_tokens:4}});
});

test("redirects and provider errors do not expose credentials", async () => {
  const secret="top-secret-api-key";
  const adapter=createCustomOpenAiAdapter({lookupImpl:publicLookup,fetchImpl:async()=>{throw new Error(secret)}});
  const result=await adapter.test({baseUrl:"https://api.example.com/v1",apiKey:secret});
  assert.equal(result.ok,false);
  assert.equal(result.message.includes(secret),false);
});
