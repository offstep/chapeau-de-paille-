import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

const presidentToken = "president-token-for-idempotency-recovery-012345";
const agentToken = "agent-token-for-idempotency-recovery-012345";
const presidentId = "president-idempotency-recovery";
const firstId = "33333333-3333-4333-8333-333333333333";
const secondId = "44444444-4444-4444-8444-444444444444";

async function withServer(env, run, databaseFactory) {
  const server = createAppServer({ env, logger: { error() {} }, databaseFactory });
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const address = server.address();
  try { await run(`http://127.0.0.1:${address.port}`); }
  finally { await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve())); }
}

function recoveryDatabase({ failAudit = false } = {}) {
  const state = {
    requests: [
      { id:firstId,agent_id:"11111111-1111-4111-8111-111111111111",reservation_id:null,status:"processing",error_code:null },
      { id:secondId,agent_id:"11111111-1111-4111-8111-111111111111",reservation_id:"22222222-2222-4222-8222-222222222222",status:"processing",error_code:null }
    ],
    audits:[]
  };
  const unsafe = async (query,params=[]) => {
    if (query.includes("SELECT i.id,i.agent_id")) {
      return state.requests.filter(x=>["processing","ambiguous"].includes(x.status)).map(x=>({
        ...x,agent_name:"Agent de test",age_minutes:45,
        recovery_class:x.status==="ambiguous" ? "quarantined_requires_operator_review" : x.reservation_id ? "ambiguous_requires_reservation_reconciliation" : "safe_to_mark_failed_no_provider_dispatch"
      })).slice(0,params[1]);
    }
    if (query.includes("SELECT id,agent_id,reservation_id,status,updated_at")) {
      return state.requests.filter(x=>x.status==="processing").slice(0,params[1]).map(x=>({...x,updated_at:"2026-12-22T00:00:00.000Z"}));
    }
    if (query.includes("UPDATE ai_inference_idempotency")) {
      const row=state.requests.find(x=>x.id===params[0]&&x.status==="processing");
      if(!row) return [];
      row.status=params[1]; row.error_code=params[2];
      return [{...row,updated_at:"2026-12-22T00:00:00.000Z"}];
    }
    if (query.includes("INSERT INTO audit_events")) {
      if(failAudit) throw new Error("audit store unavailable");
      state.audits.push({action:params[2],entityId:params[3]});
      return [];
    }
    return [];
  };
  return {
    state,
    async unsafe(query,params){return unsafe(query,params);},
    async begin(callback){
      const snapshot=structuredClone(state);
      try{return await callback({unsafe});}
      catch(error){state.requests=snapshot.requests;state.audits=snapshot.audits;throw error;}
    }
  };
}

test("only an active President can inspect or recover stale inference claims", async()=>{
  const env={AUTH_TOKENS_JSON:JSON.stringify([
    {token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId},
    {token:agentToken,role:ROLE.AGENT,actorId:"agent-user"}
  ])};
  await withServer(env,async base=>{
    for(const token of [agentToken]){
      const list=await fetch(`${base}/api/ai/idempotency/recovery`,{headers:{authorization:`Bearer ${token}`}});
      assert.equal(list.status,403);
      const recover=await fetch(`${base}/api/ai/idempotency/recovery`,{method:"POST",headers:{authorization:`Bearer ${token}`}});
      assert.equal(recover.status,403);
    }
  });
});

test("recovery inventory is read-only and classifies claims by dispatch safety",async()=>{
  const db=recoveryDatabase();
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId}])};
  await withServer(env,async base=>{
    const response=await fetch(`${base}/api/ai/idempotency/recovery?olderThanMinutes=15&limit=20`,{headers:{authorization:`Bearer ${presidentToken}`}});
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.requests.length,2);
    assert.equal(body.automaticRecovery,false);
    assert.equal(body.requests.find(x=>x.id===firstId).recovery_class,"safe_to_mark_failed_no_provider_dispatch");
    assert.equal(body.requests.find(x=>x.id===secondId).recovery_class,"ambiguous_requires_reservation_reconciliation");
    assert.equal(db.state.requests.every(x=>x.status==="processing"),true);
    assert.equal(db.state.audits.length,0);
  },()=>db);
});

test("recovery closes no-reservation claims and quarantines claims with reservations",async()=>{
  const db=recoveryDatabase();
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId}])};
  await withServer(env,async base=>{
    const response=await fetch(`${base}/api/ai/idempotency/recovery?olderThanMinutes=15&limit=20`,{
      method:"POST",headers:{authorization:`Bearer ${presidentToken}`}
    });
    assert.equal(response.status,200);
    const body=await response.json();
    assert.equal(body.count,2);
    assert.equal(body.automaticProviderRetry,false);
    assert.equal(body.automaticBudgetRelease,false);
    assert.equal(db.state.requests.find(x=>x.id===firstId).status,"failed");
    assert.equal(db.state.requests.find(x=>x.id===secondId).status,"ambiguous");
    assert.equal(db.state.audits.length,2);
  },()=>db);
});

test("audit failure rolls back every stale-claim recovery update",async()=>{
  const db=recoveryDatabase({failAudit:true});
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId}])};
  await withServer(env,async base=>{
    const response=await fetch(`${base}/api/ai/idempotency/recovery`,{
      method:"POST",headers:{authorization:`Bearer ${presidentToken}`}
    });
    assert.equal(response.status,500);
    assert.equal(db.state.requests.every(x=>x.status==="processing"),true);
    assert.equal(db.state.audits.length,0);
  },()=>db);
});

test("recovery filters reject unsafe age and batch sizes",async()=>{
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId}])};
  await withServer(env,async base=>{
    for(const query of ["?olderThanMinutes=0","?olderThanMinutes=999999","?limit=501"]){
      const response=await fetch(`${base}/api/ai/idempotency/recovery${query}`,{headers:{authorization:`Bearer ${presidentToken}`}});
      assert.equal(response.status,400);
    }
  });
});


test("quarantined ambiguous claims remain visible in the operator inventory",async()=>{
  const db=recoveryDatabase();
  db.state.requests[1].status="ambiguous";
  db.state.requests[1].error_code="provider_transport_ambiguous";
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token:presidentToken,role:ROLE.PRESIDENT,actorId:presidentId}])};
  await withServer(env,async base=>{
    const response=await fetch(`${base}/api/ai/idempotency/recovery`,{headers:{authorization:`Bearer ${presidentToken}`}});
    assert.equal(response.status,200);
    const body=await response.json();
    const quarantined=body.requests.find(x=>x.id===secondId);
    assert.equal(quarantined.status,"ambiguous");
    assert.equal(quarantined.recovery_class,"quarantined_requires_operator_review");
  },()=>db);
});
