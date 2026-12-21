import test from "node:test";
import assert from "node:assert/strict";
import { runAiForAgent } from "../src/ai/ai-runtime.mjs";

const agentId="11111111-1111-4111-8111-111111111111";
const reservationId="22222222-2222-4222-8222-222222222222";
const env={OPENAI_API_KEY:"openai-secret",ANTHROPIC_API_KEY:"anthropic-secret",XAI_API_KEY:"xai-secret"};

function fakeDb({providerEnabled=true,modelEnabled=true,reserveFails=false,settleFails=false,releaseFails=false,attemptFails=false,policy=null,candidates=[]}={}) {
  const calls=[];
  return {calls,async unsafe(query,params) {
    calls.push({query,params});
    if(query.includes("FROM ai_routing_policies")) return policy?[policy]:[];
    if(query.includes("FROM ai_model_catalog m")) return candidates;
    if(query.includes("FROM ai_provider_configs p")) return [{provider_enabled:providerEnabled,model_enabled:modelEnabled,input_rate_micro_usd_per_million:"1000000",output_rate_micro_usd_per_million:"2000000",pricing_version:"test-v1"}];
    if(query.includes("reserve_ai_usage_for_provider")) {
      if(reserveFails) throw new Error("Global AI usage budget exceeded");
      return [{reservation_id:reservationId}];
    }
    if(query.includes("release_ai_usage_reservation") && releaseFails) throw new Error("database down");
    if(query.includes("INSERT INTO ai_provider_attempts") && attemptFails) throw new Error("audit store down");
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

test("category policy routes an agent to its fixed primary model",async()=>{
  const policy={mission_category:"commerce",strategy:"fixed",primary_provider:"anthropic",primary_model:"claude-test",failover_enabled:false};
  const db=fakeDb({policy});
  const result=await runAiForAgent({...base,provider:null,model:null,requestCategory:"commerce",database:db,fetchImpl:async()=>response({id:"msg_route",model:"claude-test",content:[{type:"text",text:"routed"}],usage:{input_tokens:2,output_tokens:1}})});
  assert.equal(result.provider,"anthropic");
  assert.equal(result.model,"claude-test");
});

test("explicitly enabled presidential failover uses the configured secondary provider after HTTP 429",async()=>{
  const policy={mission_category:"commerce",strategy:"fixed",primary_provider:"anthropic",primary_model:"claude-test",fallback_provider:"openai",fallback_model:"gpt-fallback",failover_enabled:true};
  const db=fakeDb({policy});let calls=0;
  const result=await runAiForAgent({...base,requestCategory:"commerce",database:db,fetchImpl:async(url,init)=>{
    calls++;
    if(calls===1)return {ok:false,status:429,json:async()=>({error:{message:"busy",code:"rate_limit_exceeded"}})};
    assert.equal(url,"https://api.openai.com/v1/responses");
    return response({id:"resp_fallback",model:"gpt-fallback",output_text:"fallback response",usage:{input_tokens:5,output_tokens:3}});
  }});
  assert.equal(calls,2);
  assert.equal(result.provider,"openai");
  assert.equal(result.text,"fallback response");
  assert.equal(db.calls.filter(x=>x.query.includes("reserve_ai_usage_for_provider")).length,2);
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts")&&x.params[5]==="failed"));
});

test("lowest-cost routing chooses the cheapest allowed configured model",async()=>{
  const policy={mission_category:"commerce",strategy:"lowest_cost",primary_provider:null,primary_model:null,failover_enabled:false};
  const candidates=[
    {provider:"openai",model:"gpt-expensive",input_rate_micro_usd_per_million:2000000,output_rate_micro_usd_per_million:3000000,avg_quality:0,sample_size:0},
    {provider:"xai",model:"grok-cheap",input_rate_micro_usd_per_million:100000,output_rate_micro_usd_per_million:200000,avg_quality:0,sample_size:0}
  ];
  const db=fakeDb({policy,candidates});
  const result=await runAiForAgent({...base,provider:null,model:null,requestCategory:"commerce",database:db,fetchImpl:async(url)=>{assert.equal(url,"https://api.x.ai/v1/responses");return response({id:"grok_routed",model:"grok-cheap",output:[{content:[{type:"output_text",text:"cheap route"}]}],usage:{input_tokens:2,output_tokens:1}});}});
  assert.equal(result.provider,"xai");
  assert.equal(result.model,"grok-cheap");
});

test("presidential failover never follows an ambiguous timeout",async()=>{
  const policy={mission_category:"commerce",strategy:"fixed",primary_provider:"anthropic",primary_model:"claude-test",fallback_provider:"openai",fallback_model:"gpt-fallback",failover_enabled:true};
  const db=fakeDb({policy});let calls=0;
  await assert.rejects(runAiForAgent({...base,requestCategory:"commerce",database:db,fetchImpl:async()=>{calls++;throw new Error("network timeout");}}),e=>e.statusCode===504);
  assert.equal(calls,1);
  assert.equal(db.calls.filter(x=>x.query.includes("release_ai_usage_reservation")).length,0);
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts")&&x.params[5]==="reconciliation_required"));
});

test("provider failover is blocked when the primary reservation cannot be released",async()=>{
  const policy={mission_category:"commerce",strategy:"fixed",primary_provider:"anthropic",primary_model:"claude-test",fallback_provider:"openai",fallback_model:"gpt-fallback",failover_enabled:true};
  const db=fakeDb({policy,releaseFails:true});let calls=0;
  await assert.rejects(runAiForAgent({...base,requestCategory:"commerce",database:db,fetchImpl:async()=>{calls++;return {ok:false,status:429,json:async()=>({error:{message:"busy",code:"rate_limit_exceeded"}})};}}),e=>e.statusCode===429);
  assert.equal(calls,1);
  assert.ok(db.calls.some(x=>x.query.includes("INSERT INTO ai_provider_attempts")&&x.params[5]==="reconciliation_required"));
});

test("provider failover is blocked if the primary failure cannot be audited",async()=>{
  const policy={mission_category:"commerce",strategy:"fixed",primary_provider:"anthropic",primary_model:"claude-test",fallback_provider:"openai",fallback_model:"gpt-fallback",failover_enabled:true};
  const db=fakeDb({policy,attemptFails:true});let calls=0;
  await assert.rejects(runAiForAgent({...base,requestCategory:"commerce",database:db,fetchImpl:async()=>{calls++;return {ok:false,status:429,json:async()=>({error:{message:"busy",code:"rate_limit_exceeded"}})};}}),e=>e.statusCode===429);
  assert.equal(calls,1);
});
