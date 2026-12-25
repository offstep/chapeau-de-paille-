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
