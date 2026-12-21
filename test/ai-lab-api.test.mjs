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
