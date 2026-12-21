import test from "node:test";
import assert from "node:assert/strict";
import { invokeProvider } from "../src/ai/provider-adapters.mjs";
import { resolveProviderSelection } from "../src/ai/provider-registry.mjs";

const ok = payload => ({ ok:true,status:200,headers:{get:()=>null},json:async()=>payload });

test("OpenAI Responses adapter normalizes output and usage without storing responses", async () => {
  let request;
  const result = await invokeProvider({
    provider:"openai",model:"gpt-test",input:"hello",maxOutputTokens:100,apiKey:"server-secret",
    fetchImpl:async (url,init) => { request={url,init}; return ok({id:"resp_1",model:"gpt-test",output_text:"hello back",usage:{input_tokens:10,output_tokens:5}}); }
  });
  assert.equal(request.url,"https://api.openai.com/v1/responses");
  assert.equal(request.init.headers.authorization,"Bearer server-secret");
  assert.equal(JSON.parse(request.init.body).store,false);
  assert.equal(result.text,"hello back");
  assert.equal(result.inputTokens,10);
  assert.equal(result.outputTokens,5);
});

test("Anthropic Messages adapter uses native headers and extracts text usage", async () => {
  let request;
  const result = await invokeProvider({
    provider:"anthropic",model:"claude-test",input:"hello",maxOutputTokens:100,apiKey:"anthropic-secret",
    fetchImpl:async (url,init) => { request={url,init}; return ok({id:"msg_1",model:"claude-test",content:[{type:"text",text:"bonjour"}],usage:{input_tokens:12,output_tokens:7}}); }
  });
  assert.equal(request.url,"https://api.anthropic.com/v1/messages");
  assert.equal(request.init.headers["x-api-key"],"anthropic-secret");
  assert.equal(request.init.headers["anthropic-version"],"2023-06-01");
  assert.deepEqual(JSON.parse(request.init.body).messages,[{role:"user",content:"hello"}]);
  assert.equal(result.text,"bonjour");
  assert.equal(result.inputTokens,12);
  assert.equal(result.outputTokens,7);
});

test("xAI Responses adapter normalizes the same internal contract", async () => {
  const result = await invokeProvider({
    provider:"xai",model:"grok-test",input:"hello",maxOutputTokens:100,apiKey:"xai-secret",
    fetchImpl:async (url,init) => {
      assert.equal(url,"https://api.x.ai/v1/responses");
      assert.equal(init.headers.authorization,"Bearer xai-secret");
      return ok({id:"grok_1",model:"grok-test",output:[{content:[{type:"output_text",text:"salut"}]}],usage:{input_tokens:8,output_tokens:3}});
    }
  });
  assert.equal(result.text,"salut");
  assert.equal(result.provider,"xai");
  assert.equal(result.inputTokens,8);
});

test("provider errors and unsupported providers are explicit", async () => {
  await assert.rejects(invokeProvider({provider:"unknown",model:"x",input:"x",maxOutputTokens:1,apiKey:"x"}),e=>e.statusCode===400);
  await assert.rejects(invokeProvider({
    provider:"openai",model:"x",input:"x",maxOutputTokens:1,apiKey:"x",
    fetchImpl:async()=>({ok:false,status:429,json:async()=>({error:{message:"rate limited",code:"rate_limit_exceeded"}})})
  }),e=>e.statusCode===429 && e.providerCode==="rate_limit_exceeded");
  await assert.rejects(invokeProvider({
    provider:"anthropic",model:"x",input:[{type:"text",text:"not a message"}],maxOutputTokens:1,apiKey:"x",
    fetchImpl:async()=>{throw new Error("must not fetch");}
  }),e=>e.statusCode===400);
});


test("legacy model-only requests default to OpenAI and preserve explicit provider selection",()=>{
  assert.deepEqual(resolveProviderSelection({model:"  gpt-legacy  "}),{provider:"openai",model:"gpt-legacy"});
  assert.deepEqual(resolveProviderSelection({provider:"anthropic",model:"claude-model"}),{provider:"anthropic",model:"claude-model"});
  assert.deepEqual(resolveProviderSelection({requestCategory:"commerce"}),{provider:null,model:null});
});

test("provider selection rejects incomplete, unknown and oversized requests",()=>{
  assert.throws(()=>resolveProviderSelection({provider:"xai"}),e=>e.statusCode===400);
  assert.throws(()=>resolveProviderSelection({model:"gpt-test",provider:"unknown"}),e=>e.statusCode===400);
  assert.throws(()=>resolveProviderSelection({}),e=>e.statusCode===400);
  assert.throws(()=>resolveProviderSelection({model:"g".repeat(161)}),e=>e.statusCode===400);
});
