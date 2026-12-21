import test from "node:test";
import assert from "node:assert/strict";
import { runAiForAgent } from "../src/ai/ai-runtime.mjs";

const agentId="11111111-1111-4111-8111-111111111111";
const reservationId="22222222-2222-4222-8222-222222222222";
const env={OPENAI_API_KEY:"openai-secret",ANTHROPIC_API_KEY:"anthropic-secret",XAI_API_KEY:"xai-secret"};

function fakeDb({providerEnabled=true,modelEnabled=true,reserveFails=false,settleFails=false}={}) {
  const calls=[];
  return {calls,async unsafe(query,params) {
    calls.push({query,params});
    if(query.includes("FROM ai_provider_configs")) return [{provider_enabled:providerEnabled,model_enabled:modelEnabled,input_rate_micro_usd_per_million:"1000000",output_rate_micro_usd_per_million:"2000000",pricing_version:"test-v1"}];
    if(query.includes("reserve_ai_usage_for_provider")) {
      if(reserveFails) throw new Error("Global AI usage budget exceeded");
      return [{reservation_id:reservationId}];
    }
    if(query.includes("settle_ai_usage_for_provider") && settleFails) throw new Error("database down");
    return [];
  }};
}
const response = payload => ({ok:true,status:200,headers:{get:()=>null},json:async()=>payload});
const base={agentId,missionId:null,provider:"anthropic",model:"claude-test",input:"hello",maxOutputTokens:100,env};

test("reserves centrally, calls Anthropic, settles actual cost and records latency",async()=>{
  const db=fakeDb(); let called=0;
  const result=await runAiForAgent({...base,database:db,fetchImpl:async(url,init)=>{
    called++; assert.equal(url,"https://api.anthropic.com/v1/messages");
    assert.equal(init.headers["x-api-key"],"anthropic-secret");
    return response({id:"msg_1",model:"claude-test",content:[{type:"text",text:"done"}],usage:{input_tokens:12,output_tokens:8}});
  }});
  assert.equal(called,1); assert.equal(result.text,"done"); assert.equal(result.provider,"anthropic");
  assert.ok(result.usage.latencyMs>=0);
  assert.ok(db.calls.some(x=>x.query.includes("reserve_ai_usage_for_provider")));
  assert.ok(db.calls.some(x=>x.query.includes("settle_ai_usage_for_provider")));
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts")));
});

test("disabled provider/model is blocked before reservation and network",async()=>{
  const db=fakeDb({providerEnabled:false}); let called=0;
  await assert.rejects(runAiForAgent({...base,database:db,fetchImpl:async()=>{called++;}}),e=>e.statusCode===403);
  assert.equal(called,0);
  assert.equal(db.calls.filter(x=>x.query.includes("reserve_ai_usage_for_provider")).length,0);
});

test("budget denial blocks provider call",async()=>{
  const db=fakeDb({reserveFails:true}); let called=0;
  await assert.rejects(runAiForAgent({...base,database:db,fetchImpl:async()=>{called++;}}),e=>e.statusCode===429);
  assert.equal(called,0);
});

test("definitive provider rejection releases reservation",async()=>{
  const db=fakeDb();
  await assert.rejects(runAiForAgent({...base,database:db,fetchImpl:async()=>({ok:false,status:429,json:async()=>({error:{message:"busy",code:"rate_limit_exceeded"}})})}),e=>e.statusCode===429);
  assert.ok(db.calls.some(x=>x.query.includes("release_ai_usage_reservation")));
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts") && x.params[5]==="failed"));
});

test("ambiguous network timeout keeps reservation for reconciliation",async()=>{
  const db=fakeDb();
  await assert.rejects(runAiForAgent({...base,database:db,fetchImpl:async()=>{throw new Error("timeout");}}),e=>e.statusCode===504);
  assert.equal(db.calls.filter(x=>x.query.includes("release_ai_usage_reservation")).length,0);
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts") && x.params[5]==="reconciliation_required"));
});

test("settlement failure is marked for reconciliation and is not retried",async()=>{
  const db=fakeDb({settleFails:true}); let called=0;
  await assert.rejects(runAiForAgent({...base,database:db,fetchImpl:async()=>{called++;return response({id:"msg_2",model:"claude-test",content:[],usage:{input_tokens:1,output_tokens:1}});}}),e=>e.statusCode===503 && Boolean(e.reservationId));
  assert.equal(called,1);
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts") && x.params[5]==="reconciliation_required"));
});
