import test from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "../src/server.mjs";
import { ROLE } from "../src/domain/policy.mjs";

async function withServer(env,run){
  const server=createAppServer({env,logger:{error(){}}});
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const address=server.address();
  try{await run("http://127.0.0.1:"+address.port);}
  finally{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
}

test("agents cannot read provider governance or the model evaluation lab",async()=>{
  const token="agent-token-for-ai-lab-tests-123456789";
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token,role:ROLE.AGENT,actorId:"agent-1"}])};
  await withServer(env,async base=>{
    for(const path of ["/api/ai/providers","/api/ai/routing-policies","/api/ai/lab/overview"]){
      const response=await fetch(base+path,{headers:{authorization:"Bearer "+token}});
      assert.equal(response.status,403,path);
    }
    const evaluation=await fetch(base+"/api/ai/lab/evaluations",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({})});
    assert.equal(evaluation.status,403,"evaluation submission");
  });
});

test("technical admins cannot alter provider governance",async()=>{
  const token="admin-token-for-ai-lab-tests-123456789";
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token,role:ROLE.ADMIN,actorId:"admin-1"}])};
  await withServer(env,async base=>{
    const response=await fetch(base+"/api/ai/providers/openai",{method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify({enabled:true})});
    assert.equal(response.status,403);
  });
});


test("provider, model and agent-model budgets require explicit limits and server secrets",async()=>{
  const token="president-token-for-ai-lab-tests-123456789";
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token,role:ROLE.PRESIDENT,actorId:"president-1"}])};
  await withServer(env,async base=>{
    const providerWithoutBudget=await fetch(base+"/api/ai/providers/openai",{
      method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
      body:JSON.stringify({enabled:true,budgetEnabled:false,monthlyLimitMicroUsd:1000})
    });
    assert.equal(providerWithoutBudget.status,400);

    const providerWithoutSecret=await fetch(base+"/api/ai/providers/openai",{
      method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
      body:JSON.stringify({enabled:true,budgetEnabled:true,monthlyLimitMicroUsd:1000})
    });
    assert.equal(providerWithoutSecret.status,503);
    assert.equal((await providerWithoutSecret.json()).error,"Erreur interne du serveur.");

    const modelWithoutBudget=await fetch(base+"/api/ai/models",{
      method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
      body:JSON.stringify({provider:"openai",model:"gpt-test",enabled:true,budgetEnabled:false,monthlyLimitMicroUsd:1000,inputRateMicroUsdPerMillion:1,outputRateMicroUsdPerMillion:1})
    });
    assert.equal(modelWithoutBudget.status,400);

    const invalidAgentBudget=await fetch(base+"/api/ai/budgets/agent-models",{
      method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},
      body:JSON.stringify({provider:"openai",model:"gpt-test",agentId:"invalid",enabled:true,monthlyLimitMicroUsd:1000})
    });
    assert.equal(invalidAgentBudget.status,400);
  });
});

test("non-President agents cannot modify provider, model, routing or agent-model budgets",async()=>{
  const token="agent-token-for-ai-lab-tests-987654321";
  const env={AUTH_TOKENS_JSON:JSON.stringify([{token,role:ROLE.AGENT,actorId:"agent-1"}])};
  await withServer(env,async base=>{
    const requests=[
      ["/api/ai/providers/openai",{enabled:false,budgetEnabled:false,monthlyLimitMicroUsd:0}],
      ["/api/ai/models",{provider:"openai",model:"gpt-test",enabled:false,budgetEnabled:false,monthlyLimitMicroUsd:0,inputRateMicroUsdPerMillion:0,outputRateMicroUsdPerMillion:0}],
      ["/api/ai/budgets/agent-models",{provider:"openai",model:"gpt-test",agentId:"11111111-1111-4111-8111-111111111111",enabled:false,monthlyLimitMicroUsd:0}],
      ["/api/ai/routing-policies",{missionCategory:"commerce",strategy:"fixed",primaryProvider:"openai",primaryModel:"gpt-test",enabled:false,failoverEnabled:false,minEvaluationSamples:1}]
    ];
    for(const [path,body] of requests){
      const response=await fetch(base+path,{method:"PUT",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body)});
      assert.equal(response.status,403,path);
    }
  });
});
