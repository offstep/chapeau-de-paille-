import test from "node:test";
import assert from "node:assert/strict";
import { handleSocialOAuthRequest } from "../src/application/social-oauth-service.mjs";

function responseStub() {
  return {
    status: 0, headers: {}, body: "",
    writeHead(status, headers) { this.status=status; this.headers=headers; },
    end(body="") { this.body=body; }
  };
}
const president={role:"president",status:"active",actorId:"president-test"};

test("Social Studio platforms endpoint lists five networks without exposing credentials", async()=>{
  const response=responseStub();
  const handled=await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.test/api/social/platforms"),actor:president,env:{}});
  assert.equal(handled,true);
  assert.equal(response.status,200);
  const payload=JSON.parse(response.body);
  assert.deepEqual(payload.platforms.map(x=>x.id),["instagram","facebook","tiktok","youtube","linkedin"]);
  assert.equal(JSON.stringify(payload).includes("CLIENT_SECRET"),false);
});

test("OAuth start fails closed when provider app credentials are missing", async()=>{
  const response=responseStub();
  await assert.rejects(
    ()=>handleSocialOAuthRequest({request:{method:"POST"},response,url:new URL("https://api.test/api/social/oauth/tiktok/start"),actor:president,env:{},databaseFactory:()=>{throw new Error("database must not be reached");}}),
    /Application OAuth tiktok non configurée/
  );
});

test("OAuth callback rejects missing state and redirects only to configured HTTPS success URL", async()=>{
  const response=responseStub();
  const handled=await handleSocialOAuthRequest({
    request:{method:"GET"},response,
    url:new URL("https://api.test/api/social/oauth/youtube/callback"),
    actor:null,env:{SOCIAL_OAUTH_SUCCESS_URL:"https://app.example/social"}
  });
  assert.equal(handled,true);
  assert.equal(response.status,302);
  const target=new URL(response.headers.location);
  assert.equal(target.origin,"https://app.example");
  assert.equal(target.searchParams.get("social_oauth"),"error");
  assert.equal(target.searchParams.get("provider"),"youtube");
});

test("social account routes reject non-president actors", async()=>{
  const response=responseStub();
  await assert.rejects(
    ()=>handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.test/api/social/accounts"),actor:{role:"agent",status:"active",actorId:"agent-1"},env:{}}),
    /Président actif/
  );
});

test("OAuth configuration is enabled only when HTTPS callback and success URLs are configured", async()=> {
  const response=responseStub();
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id", SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_TIKTOK_CLIENT_KEY:"tt-key", SOCIAL_TIKTOK_CLIENT_SECRET:"tt-secret",
    SOCIAL_GOOGLE_CLIENT_ID:"google-id", SOCIAL_GOOGLE_CLIENT_SECRET:"google-secret",
    SOCIAL_LINKEDIN_CLIENT_ID:"li-id", SOCIAL_LINKEDIN_CLIENT_SECRET:"li-secret",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/social"
  };
  await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/platforms"),actor:president,env});
  const payload=JSON.parse(response.body);
  assert.deepEqual(payload.platforms.map(p=>p.configured),[true,true,true,true,true]);
  const insecureResponse=responseStub();
  await handleSocialOAuthRequest({request:{method:"GET"},response:insecureResponse,url:new URL("https://api.example.com/api/social/platforms"),actor:president,env:{...env,SOCIAL_OAUTH_CALLBACK_BASE_URL:"http://api.example.com"}});
  assert.equal(JSON.parse(insecureResponse.body).platforms.every(p=>!p.configured),true);
});

test("LinkedIn scope set includes organization administration permission", async()=> {
  const response=responseStub();
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id", SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_TIKTOK_CLIENT_KEY:"tt-key", SOCIAL_TIKTOK_CLIENT_SECRET:"tt-secret",
    SOCIAL_GOOGLE_CLIENT_ID:"google-id", SOCIAL_GOOGLE_CLIENT_SECRET:"google-secret",
    SOCIAL_LINKEDIN_CLIENT_ID:"li-id", SOCIAL_LINKEDIN_CLIENT_SECRET:"li-secret",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/platforms"),actor:president,env});
  const linkedin=JSON.parse(response.body).platforms.find(p=>p.id==="linkedin");
  assert.ok(linkedin.requestedScopes.includes("rw_organization_admin"));
});

test("OAuth provider denial consumes state and returns to Social Studio instead of raw JSON", async()=> {
  const response=responseStub();
  const sql={
    begin: async callback => callback({unsafe: async query => query.startsWith("SELECT") ? [{
      id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
    }] : []}),
    unsafe: async()=>[]
  };
  const env={
    SOCIAL_TIKTOK_CLIENT_KEY:"tt-key",
    SOCIAL_TIKTOK_CLIENT_SECRET:"tt-secret",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  await handleSocialOAuthRequest({
    request:{method:"GET"},response,
    url:new URL("https://api.example.com/api/social/oauth/tiktok/callback?state=one-time-state&error=access_denied"),
    actor:null,env,databaseFactory:()=>sql
  });
  assert.equal(response.status,302);
  const target=new URL(response.headers.location);
  assert.equal(target.origin,"https://app.example.com");
  assert.equal(target.searchParams.get("social_oauth"),"error");
  assert.equal(target.searchParams.get("reason"),"authorization_denied");
  assert.equal(target.hash,"#/social");
});
