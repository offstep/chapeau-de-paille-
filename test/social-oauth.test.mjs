import test from "node:test";
import assert from "node:assert/strict";
import { handleSocialOAuthRequest } from "../src/application/social-oauth-service.mjs";
import { encryptSecret } from "../src/integrations/secret-vault.mjs";

function responseStub() {
  return {
    status: 0, headers: {}, body: "",
    writeHead(status, headers) { this.status=status; this.headers=headers; },
    end(body="") { this.body=body; }
  };
}
const president={role:"president",status:"active",actorId:"president-test"};

test("Social Studio platforms endpoint lists six networks without exposing credentials", async()=>{
  const response=responseStub();
  const handled=await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.test/api/social/platforms"),actor:president,env:{}});
  assert.equal(handled,true);
  assert.equal(response.status,200);
  const payload=JSON.parse(response.body);
  assert.deepEqual(payload.platforms.map(x=>x.id),["instagram","facebook","tiktok","youtube","linkedin","pinterest"]);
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
    SOCIAL_PINTEREST_CLIENT_ID:"pinterest-id", SOCIAL_PINTEREST_CLIENT_SECRET:"pinterest-secret",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/social"
  };
  await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/platforms"),actor:president,env});
  const payload=JSON.parse(response.body);
  assert.deepEqual(payload.platforms.map(p=>p.configured),[true,true,true,true,true,true]);
  const instagram=payload.platforms.find(p=>p.id==="instagram");
  assert.equal(instagram.loginMode,"unified");
  assert.deepEqual(instagram.requestedScopes,[]);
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


test("Instagram Unified Login builds a config_id authorization URL without scope", async()=> {
  const response=responseStub();
  const sql={begin:async callback=>callback({unsafe:async()=>[]})};
  const env={
    SOCIAL_META_CLIENT_ID:"1678537977083132",
    SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"3118080091865480",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  await handleSocialOAuthRequest({
    request:{method:"POST"},response,
    url:new URL("https://api.example.com/api/social/oauth/instagram/start"),
    actor:president,env,databaseFactory:()=>sql
  });
  assert.equal(response.status,200);
  const payload=JSON.parse(response.body);
  const authorization=new URL(payload.authorizationUrl);
  assert.equal(authorization.origin,"https://www.facebook.com");
  assert.equal(authorization.pathname,"/dialog/oauth");
  assert.equal(authorization.searchParams.get("client_id"),"1678537977083132");
  assert.equal(authorization.searchParams.get("config_id"),"3118080091865480");
  assert.equal(authorization.searchParams.get("redirect_uri"),"https://api.example.com/api/social/oauth/instagram/callback");
  assert.equal(authorization.searchParams.get("response_type"),"code");
  assert.equal(authorization.searchParams.get("display"),"popup");
  assert.equal(authorization.searchParams.get("override_default_response_type"),"true");
  assert.equal(authorization.searchParams.get("prompt"),"login");
  assert.equal(authorization.searchParams.has("scope"),false);
  assert.ok(authorization.searchParams.get("state").length>=32);
});

test("Instagram Unified Login callback exchanges code once and discovers all assigned accounts", async()=> {
  const originalFetch=globalThis.fetch;
  const calls=[];
  const savedAccounts=[];
  const sql={
    begin:async callback=>callback({unsafe:async(query,params=[])=>{
      if(query.startsWith("SELECT s.id")) return [{
        id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
      }];
      if(query.startsWith("INSERT INTO integration_secret_vault")) return [{id:"vault-secret"}];
      if(query.startsWith("INSERT INTO social_accounts")) {
        const row={id:"social-"+savedAccounts.length,platform:params[1],provider_account_id:params[2],display_name:params[3],username:params[4],scopes:params[5],expires_at:params[7],status:"connected",metadata:JSON.parse(params[8])};
        savedAccounts.push(row); return [row];
      }
      return [];
    }}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social",
    INTEGRATION_VAULT_KEY:Buffer.from("01234567890123456789012345678901").toString("base64")
  };
  globalThis.fetch=async(url,options={})=>{
    const parsed=new URL(url); calls.push({url:parsed.toString(),method:options.method||"GET"});
    if(parsed.pathname.endsWith("/oauth/access_token")) {
      assert.equal(options.method||"GET","GET");
      assert.equal(parsed.searchParams.get("client_id"),"meta-id");
      assert.equal(parsed.searchParams.get("client_secret"),"meta-secret");
      assert.equal(parsed.searchParams.get("code"),"authorization-code");
      assert.equal(parsed.searchParams.get("redirect_uri"),"https://api.example.com/api/social/oauth/instagram/callback");
      assert.equal(parsed.searchParams.has("grant_type"),false);
      return new Response(JSON.stringify({access_token:"unified-system-token"}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(parsed.pathname.endsWith("/me")) return new Response(JSON.stringify({id:"system-user-1",client_business_id:"business-1"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts") && parsed.searchParams.get("after")==="cursor-2") return new Response(JSON.stringify({data:[
      {id:"ig-2",username:"brand_two"}
    ]}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts")) return new Response(JSON.stringify({data:[
      {id:"ig-1",username:"brand_one"}
    ],paging:{next:"https://graph.facebook.com/v27.0/system-user-1/assigned_instagram_accounts?fields=id%2Cusername&after=cursor-2"}}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Meta request: "+parsed.pathname);
  };
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=one-time-state&code=authorization-code"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(savedAccounts.length,2);
    assert.deepEqual(savedAccounts.map(x=>x.provider_account_id),["ig-1","ig-2"]);
    assert.deepEqual(savedAccounts.map(x=>x.username),["brand_one","brand_two"]);
    assert.equal(savedAccounts[0].metadata.clientBusinessId,"business-1");
    assert.equal(savedAccounts[1].metadata.clientBusinessId,"business-1");
    assert.ok(savedAccounts.every(x=>x.expires_at===null));
    assert.equal(calls.filter(x=>x.url.includes("/oauth/access_token")).length,1);
    assert.equal(calls.some(x=>x.url.includes("/me/accounts")),false);
    assert.equal(calls.some(x=>x.url.includes("/assigned_instagram_accounts")),true);
    assert.equal(calls.filter(x=>x.url.includes("/assigned_instagram_accounts")).length,2);
    assert.equal(response.headers.location.includes("unified-system-token"),false);
  } finally {
    globalThis.fetch=originalFetch;
  }
});


test("Instagram OAuth fails closed when neither Unified Login nor explicit legacy mode is configured", async()=> {
  const response=responseStub();
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/social"
  };
  await assert.rejects(
    ()=>handleSocialOAuthRequest({
      request:{method:"POST"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/start"),
      actor:president,env,databaseFactory:()=>{throw new Error("database must not be reached");}
    }),
    /SOCIAL_META_INSTAGRAM_CONFIG_ID doit être configurée/
  );
});

test("Facebook OAuth keeps the legacy scope-based authorization flow", async()=> {
  const response=responseStub();
  const sql={begin:async callback=>callback({unsafe:async()=>[]})};
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/social"
  };
  await handleSocialOAuthRequest({
    request:{method:"POST"},response,
    url:new URL("https://api.example.com/api/social/oauth/facebook/start"),
    actor:president,env,databaseFactory:()=>sql
  });
  const authorization=new URL(JSON.parse(response.body).authorizationUrl);
  assert.equal(authorization.pathname,"/v27.0/dialog/oauth");
  assert.equal(authorization.searchParams.has("config_id"),false);
  assert.ok(authorization.searchParams.get("scope").includes("pages_show_list"));
});


test("Instagram Unified Login callback fails safely when no Instagram asset is assigned", async()=> {
  const originalFetch=globalThis.fetch;
  const writes=[];
  const sql={
    begin:async callback=>callback({unsafe:async(query)=>{
      if(query.startsWith("SELECT s.id")) return [{id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null}];
      if(query.startsWith("INSERT")) writes.push(query);
      return [];
    }}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  globalThis.fetch=async url=>{
    const parsed=new URL(url);
    if(parsed.pathname.endsWith("/oauth/access_token")) return new Response(JSON.stringify({access_token:"unified-token"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/me")) return new Response(JSON.stringify({id:"system-user-1",client_business_id:"business-1"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts")) return new Response(JSON.stringify({data:[]}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Meta request");
  };
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=one-time-state&code=authorization-code"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(new URL(response.headers.location).searchParams.get("social_oauth"),"error");
    assert.equal(writes.some(query=>query.startsWith("INSERT INTO social_accounts")),false);
  } finally {
    globalThis.fetch=originalFetch;
  }
});

test("Instagram callback rejects a state stored for another provider before calling Meta", async()=> {
  const originalFetch=globalThis.fetch;
  let networkCalls=0;
  globalThis.fetch=async()=>{networkCalls++;throw new Error("Network must not be called");};
  const sql={begin:async callback=>callback({unsafe:async query=>query.startsWith("SELECT s.id") ? [] : []})};
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=state-for-youtube&code=authorization-code"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(new URL(response.headers.location).searchParams.get("social_oauth"),"error");
    assert.equal(networkCalls,0);
  } finally {
    globalThis.fetch=originalFetch;
  }
});


test("Instagram Unified Login rejects untrusted pagination URLs", async()=> {
  const originalFetch=globalThis.fetch;
  const sql={
    begin:async callback=>callback({unsafe:async(query)=>query.startsWith("SELECT s.id") ? [{id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null}] : []}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  let calls=0;
  globalThis.fetch=async url=>{
    calls++;
    const parsed=new URL(url);
    if(parsed.pathname.endsWith("/oauth/access_token")) return new Response(JSON.stringify({access_token:"unified-token"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/me")) return new Response(JSON.stringify({id:"system-user-1"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts")) return new Response(JSON.stringify({data:[{id:"ig-1",username:"brand_one"}],paging:{next:"https://attacker.example/steal?token=secret"}}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected request");
  };
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=one-time-state&code=authorization-code"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(new URL(response.headers.location).searchParams.get("social_oauth"),"error");
    assert.equal(calls,3);
  } finally {
    globalThis.fetch=originalFetch;
  }
});


test("Instagram OAuth diagnostics identify token exchange failures without logging secrets", async()=>{
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const logs=[];
  const sql={
    begin:async callback=>callback({unsafe:async query=>query.startsWith("SELECT s.id") ? [{
      id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
    }] : []}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-client-id-secret",
    SOCIAL_META_CLIENT_SECRET:"meta-client-secret-value",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",
    SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  globalThis.fetch=async()=>new Response(JSON.stringify({
    error:{message:"provider message must never be logged",type:"OAuthException",code:190,error_subcode:123456,fbtrace_id:"safe-trace-123"}
  }),{status:400,headers:{"content-type":"application/json"}});
  console.error=(...args)=>logs.push(args.join(" "));
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=state-secret-value&code=authorization-code-secret"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    const target=new URL(response.headers.location);
    assert.equal(target.searchParams.get("social_oauth"),"error");
    assert.equal(target.searchParams.get("reason"),"authorization");
    assert.equal(logs.length,1);
    const event=JSON.parse(logs[0]);
    assert.equal(event.event,"social.oauth.callback.failed");
    assert.equal(event.provider,"instagram");
    assert.equal(event.stage,"token_exchange");
    assert.equal(event.http_status,400);
    assert.equal(event.provider_error_code,190);
    assert.equal(event.provider_error_subcode,123456);
    assert.equal(event.provider_error_type,"OAuthException");
    assert.equal(event.provider_trace_id,"safe-trace-123");
    const serialized=JSON.stringify(event);
    for(const secret of ["state-secret-value","authorization-code-secret","meta-client-secret-value","provider message must never be logged","https://graph.facebook.com"]) {
      assert.equal(serialized.includes(secret),false);
    }
  } finally {
    globalThis.fetch=originalFetch;
    console.error=originalError;
  }
});

test("Instagram OAuth diagnostics identify assigned-account discovery failures", async()=>{
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const logs=[];
  const sql={
    begin:async callback=>callback({unsafe:async query=>query.startsWith("SELECT s.id") ? [{
      id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
    }] : []}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  globalThis.fetch=async url=>{
    const parsed=new URL(url);
    if(parsed.pathname.endsWith("/oauth/access_token")) return new Response(JSON.stringify({access_token:"access-token-secret"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/me")) return new Response(JSON.stringify({id:"system-user-1"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts")) return new Response(JSON.stringify({
      error:{message:"assigned assets denied",type:"OAuthException",code:200,error_subcode:10,fbtrace_id:"asset-trace"}
    }),{status:403,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Meta request");
  };
  console.error=(...args)=>logs.push(args.join(" "));
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=state-secret&code=code-secret"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(logs.length,1);
    const event=JSON.parse(logs[0]);
    assert.equal(event.stage,"account_discovery");
    assert.equal(event.http_status,403);
    assert.equal(event.provider_error_code,200);
    assert.equal(event.provider_error_subcode,10);
    const serialized=JSON.stringify(event);
    for(const secret of ["access-token-secret","state-secret","code-secret","assigned assets denied"]) {
      assert.equal(serialized.includes(secret),false);
    }
  } finally {
    globalThis.fetch=originalFetch;
    console.error=originalError;
  }
});

test("Instagram OAuth diagnostics identify secret-vault persistence failures", async()=>{
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const logs=[];
  const sql={
    begin:async callback=>callback({unsafe:async query=>query.startsWith("SELECT s.id") ? [{
      id:"state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
    }] : []}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_META_CLIENT_ID:"meta-id",SOCIAL_META_CLIENT_SECRET:"meta-secret",
    SOCIAL_META_INSTAGRAM_CONFIG_ID:"config-id",SOCIAL_META_GRAPH_VERSION:"v27.0",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  globalThis.fetch=async url=>{
    const parsed=new URL(url);
    if(parsed.pathname.endsWith("/oauth/access_token")) return new Response(JSON.stringify({access_token:"access-token-secret"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/me")) return new Response(JSON.stringify({id:"system-user-1"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname.endsWith("/assigned_instagram_accounts")) return new Response(JSON.stringify({data:[{id:"ig-1",username:"brand_one"}]}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Meta request");
  };
  console.error=(...args)=>logs.push(args.join(" "));
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/instagram/callback?state=state-secret&code=code-secret"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    assert.equal(logs.length,1);
    const event=JSON.parse(logs[0]);
    assert.equal(event.stage,"persistence");
    const serialized=JSON.stringify(event);
    for(const secret of ["access-token-secret","state-secret","code-secret","meta-secret"]) {
      assert.equal(serialized.includes(secret),false);
    }
  } finally {
    globalThis.fetch=originalFetch;
    console.error=originalError;
  }
});


test("YouTube Google API diagnostics identify structured account-discovery failures without logging secrets", async()=>{
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const logs=[];
  const sql={
    begin:async callback=>callback({unsafe:async query=>query.startsWith("SELECT s.id") ? [{
      id:"youtube-state-1",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null
    }] : []}),
    unsafe:async()=>[]
  };
  const env={
    SOCIAL_GOOGLE_CLIENT_ID:"google-client-id-sensitive",
    SOCIAL_GOOGLE_CLIENT_SECRET:"google-client-secret-sensitive",
    SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",
    SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/?social_oauth=success#/social"
  };
  globalThis.fetch=async(url,options={})=>{
    const parsed=new URL(url);
    if(parsed.hostname==="oauth2.googleapis.com" && parsed.pathname==="/token") {
      assert.equal(options.method,"POST");
      return new Response(JSON.stringify({access_token:"google-access-token-sensitive",expires_in:3600,scope:"youtube.readonly"}),{status:200,headers:{"content-type":"application/json"}});
    }
    if(parsed.hostname==="www.googleapis.com" && parsed.pathname==="/youtube/v3/channels") {
      assert.equal(parsed.searchParams.get("part"),"snippet");
      assert.equal(parsed.searchParams.get("mine"),"true");
      return new Response(JSON.stringify({
        error:{
          code:403,
          message:"raw Google message must never appear in logs",
          status:"PERMISSION_DENIED",
          errors:[{domain:"youtube.quota",reason:"accessNotConfigured"}]
        }
      }),{status:403,headers:{"content-type":"application/json"}});
    }
    throw new Error("Unexpected Google request: "+parsed.hostname+parsed.pathname);
  };
  console.error=(...args)=>logs.push(args.join(" "));
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({
      request:{method:"GET"},response,
      url:new URL("https://api.example.com/api/social/oauth/youtube/callback?state=youtube-state-sensitive&code=youtube-code-sensitive"),
      actor:null,env,databaseFactory:()=>sql
    });
    assert.equal(response.status,302);
    const redirectUrl=new URL(response.headers.location);
    assert.equal(redirectUrl.searchParams.get("social_oauth"),"error");
    assert.equal(redirectUrl.searchParams.get("reason"),"authorization");
    assert.equal(logs.length,1);
    const event=JSON.parse(logs[0]);
    assert.equal(event.event,"social.oauth.callback.failed");
    assert.equal(event.provider,"youtube");
    assert.equal(event.stage,"account_discovery");
    assert.equal(event.http_status,403);
    assert.equal(event.provider_error_code,403);
    assert.equal(event.provider_error_status,"PERMISSION_DENIED");
    assert.equal(event.provider_error_reason,"accessNotConfigured");
    assert.equal(event.provider_error_domain,"youtube.quota");
    const serialized=JSON.stringify(event)+" "+response.headers.location;
    for(const secret of [
      "raw Google message must never appear in logs",
      "google-client-id-sensitive",
      "google-client-secret-sensitive",
      "google-access-token-sensitive",
      "youtube-state-sensitive",
      "youtube-code-sensitive",
      "www.googleapis.com/youtube/v3/channels"
    ]) assert.equal(serialized.includes(secret),false);
  } finally {
    globalThis.fetch=originalFetch;
    console.error=originalError;
  }
});


test("Pinterest OAuth start requests the account, board and Pin scopes", async()=> {
  const response=responseStub();
  let insertedState=false;
  const sql={begin:async callback=>callback({unsafe:async query=>{if(query.startsWith("INSERT INTO social_oauth_states")) insertedState=true;return [];}})};
  const env={SOCIAL_PINTEREST_CLIENT_ID:"pinterest-client-id",SOCIAL_PINTEREST_CLIENT_SECRET:"pinterest-client-secret",SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/#/social"};
  await handleSocialOAuthRequest({request:{method:"POST"},response,url:new URL("https://api.example.com/api/social/oauth/pinterest/start"),actor:president,env,databaseFactory:()=>sql});
  assert.equal(response.status,200);
  assert.equal(insertedState,true);
  const payload=JSON.parse(response.body);
  const auth=new URL(payload.authorizationUrl);
  assert.equal(auth.origin,"https://www.pinterest.com");
  assert.equal(auth.pathname,"/oauth/");
  assert.equal(auth.searchParams.get("client_id"),"pinterest-client-id");
  assert.equal(auth.searchParams.get("redirect_uri"),"https://api.example.com/api/social/oauth/pinterest/callback");
  assert.deepEqual(auth.searchParams.get("scope").split(","),["user_accounts:read","boards:read","boards:write","pins:read","pins:write"]);
  assert.ok(auth.searchParams.get("state"));
});

test("Pinterest OAuth callback exchanges code with HTTP Basic and discovers the user account", async()=> {
  const originalFetch=globalThis.fetch;
  const originalError=console.error;
  const logs=[];
  console.error=value=>logs.push(String(value));
  const saved=[];
  const sql={
    begin:async callback=>callback({unsafe:async query=>{
      if(query.startsWith("SELECT s.id")) return [{id:"state-pinterest",actor_id:president.actorId,verifier_secret_ref:null,ciphertext:null,iv:null,auth_tag:null}];
      if(query.startsWith("INSERT INTO integration_secret_vault")) return [{id:"vault-pinterest"}];
      if(query.startsWith("INSERT INTO social_accounts")) {saved.push({platform:"pinterest",provider_account_id:"pinterest-user-1"});return [{id:"account-pinterest",platform:"pinterest",provider_account_id:"pinterest-user-1"}];}
      return [];
    }}),
    unsafe:async()=>[]
  };
  const calls=[];
  globalThis.fetch=async(url,options={})=>{
    calls.push({url:String(url),options});
    if(String(url)==="https://api.pinterest.com/v5/oauth/token") return new Response(JSON.stringify({access_token:"pina-access-token",refresh_token:"pinr-refresh-token",expires_in:3600,scope:"user_accounts:read,boards:read,boards:write,pins:read,pins:write"}),{status:200,headers:{"content-type":"application/json"}});
    if(String(url)==="https://api.pinterest.com/v5/user_account") return new Response(JSON.stringify({id:"pinterest-user-1",username:"test-pinner",business_name:"Test Business",account_type:"BUSINESS",board_count:4,pin_count:25,monthly_views:900}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Pinterest endpoint");
  };
  const env={SOCIAL_PINTEREST_CLIENT_ID:"pinterest-client-id",SOCIAL_PINTEREST_CLIENT_SECRET:"pinterest-client-secret",SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/#/social",INTEGRATION_VAULT_KEY:"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"};
  const response=responseStub();
  try {
    await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/oauth/pinterest/callback?state=pinterest-state&code=pinterest-code"),actor:null,env,databaseFactory:()=>sql});
    const tokenCall=calls.find(call=>call.url==="https://api.pinterest.com/v5/oauth/token");
    assert.ok(tokenCall);
    assert.equal(tokenCall.options.method,"POST");
    assert.equal(tokenCall.options.headers.authorization,"Basic "+Buffer.from("pinterest-client-id:pinterest-client-secret").toString("base64"));
    assert.equal(new URLSearchParams(tokenCall.options.body).get("grant_type"),"authorization_code");
    assert.equal(new URLSearchParams(tokenCall.options.body).get("code"),"pinterest-code");
    assert.ok(calls.some(call=>call.url==="https://api.pinterest.com/v5/user_account"));
    assert.equal(response.status,302);
    assert.equal(new URL(response.headers.location).searchParams.get("social_oauth"),"success");
    assert.equal(saved.length,1);
    assert.equal(saved[0].platform,"pinterest");
    assert.equal(saved[0].provider_account_id,"pinterest-user-1");
    assert.equal(logs.length,0);
  } finally {globalThis.fetch=originalFetch;console.error=originalError;}
});


test("Pinterest content routes enforce account ownership and proxy board and Pin operations", async()=> {
  const originalFetch=globalThis.fetch;
  const env={INTEGRATION_VAULT_KEY:Buffer.from("01234567890123456789012345678901").toString("base64")};
  const secret=encryptSecret({accessToken:"pinterest-access-token",refreshToken:"pinterest-refresh-token"},env);
  const accountId="11111111-1111-4111-8111-111111111111";
  const sql={unsafe:async query=>query.startsWith("SELECT a.id")?[{id:accountId,scopes:["boards:read","boards:write","pins:read","pins:write"],ciphertext:secret.ciphertext,iv:secret.iv,auth_tag:secret.authTag}]:[]};
  const calls=[];
  globalThis.fetch=async(url,options={})=>{
    const parsed=new URL(url);calls.push({url:parsed.toString(),method:options.method||"GET",body:options.body?JSON.parse(options.body):null,authorization:options.headers?.authorization});
    if(parsed.pathname==="/v5/boards" && (!options.method||options.method==="GET")) return new Response(JSON.stringify({items:[{id:"123456",name:"Inspiration"}],bookmark:null}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname==="/v5/boards" && options.method==="POST") return new Response(JSON.stringify({id:"654321",name:"Nouveau tableau"}),{status:201,headers:{"content-type":"application/json"}});
    if(parsed.pathname==="/v5/boards/123456/pins") return new Response(JSON.stringify({items:[{id:"987654",title:"Test Pin"}],bookmark:null}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname==="/v5/pins" && options.method==="POST") return new Response(JSON.stringify({id:"987654",title:"Test Pin"}),{status:201,headers:{"content-type":"application/json"}});
    if(parsed.pathname==="/v5/pins/987654" && options.method==="DELETE") return new Response(null,{status:204});
    throw new Error("Unexpected Pinterest endpoint "+parsed.pathname);
  };
  try {
    const base={actor:president,env,databaseFactory:()=>sql,readBody:async()=>({name:"Nouveau tableau",description:"Test",privacy:"PUBLIC"})};
    let response=responseStub();
    await handleSocialOAuthRequest({...base,request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/"+accountId+"/boards")});
    assert.equal(response.status,200);assert.equal(JSON.parse(response.body).items[0].id,"123456");
    response=responseStub();
    await handleSocialOAuthRequest({...base,request:{method:"POST"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/"+accountId+"/boards")});
    assert.equal(response.status,201);assert.equal(JSON.parse(response.body).board.id,"654321");
    response=responseStub();
    await handleSocialOAuthRequest({...base,request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/"+accountId+"/boards/123456/pins")});
    assert.equal(response.status,200);assert.equal(JSON.parse(response.body).items[0].id,"987654");
    response=responseStub();
    await handleSocialOAuthRequest({...base,request:{method:"POST"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/"+accountId+"/pins"),readBody:async()=>({board_id:"123456",title:"Test Pin",image_url:"https://images.example.com/pin.jpg",link:"https://example.com/item"})});
    assert.equal(response.status,201);
    const createPin=calls.find(call=>call.url.endsWith("/v5/pins")&&call.method==="POST");
    assert.equal(createPin.body.board_id,"123456");
    assert.deepEqual(createPin.body.media_source,{source_type:"image_url",url:"https://images.example.com/pin.jpg",is_standard:true});
    assert.equal(createPin.body.link,"https://example.com/item");
    response=responseStub();
    await handleSocialOAuthRequest({...base,request:{method:"DELETE"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/"+accountId+"/pins/987654")});
    assert.equal(response.status,200);assert.equal(JSON.parse(response.body).deleted,true);
    assert.ok(calls.every(call=>call.authorization==="Bearer pinterest-access-token"));
  } finally {globalThis.fetch=originalFetch;}
});

test("Pinterest content routes reject accounts not owned by the current President", async()=> {
  const response=responseStub();
  const sql={unsafe:async()=>[]};
  await assert.rejects(
    ()=>handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/11111111-1111-4111-8111-111111111111/boards"),actor:president,env:{},databaseFactory:()=>sql}),
    /Compte Pinterest connecté introuvable/
  );
});

test("Pinterest Pin creation rejects non-HTTPS image URLs before contacting Pinterest", async()=> {
  const originalFetch=globalThis.fetch;
  const env={INTEGRATION_VAULT_KEY:Buffer.from("01234567890123456789012345678901").toString("base64")};
  const secret=encryptSecret({accessToken:"pinterest-access-token"},env);
  const sql={unsafe:async()=>[{id:"11111111-1111-4111-8111-111111111111",scopes:["pins:write"],ciphertext:secret.ciphertext,iv:secret.iv,auth_tag:secret.authTag}]};
  globalThis.fetch=async()=>{throw new Error("Pinterest should not be called");};
  try {
    await assert.rejects(
      ()=>handleSocialOAuthRequest({request:{method:"POST"},response:responseStub(),url:new URL("https://api.example.com/api/social/pinterest/accounts/11111111-1111-4111-8111-111111111111/pins"),actor:president,env,databaseFactory:()=>sql,readBody:async()=>({board_id:"123",image_url:"http://not-secure.example/pin.jpg"})}),
      /URL HTTPS/
    );
  } finally {globalThis.fetch=originalFetch;}
});


test("Pinterest content routes refresh an expiring access token and rotate the encrypted vault secret", async()=> {
  const originalFetch=globalThis.fetch;
  const env={INTEGRATION_VAULT_KEY:Buffer.from("01234567890123456789012345678901").toString("base64"),SOCIAL_PINTEREST_CLIENT_ID:"client-id",SOCIAL_PINTEREST_CLIENT_SECRET:"client-secret",SOCIAL_OAUTH_CALLBACK_BASE_URL:"https://api.example.com",SOCIAL_OAUTH_SUCCESS_URL:"https://app.example.com/social"};
  const secret=encryptSecret({accessToken:"expired-access-token",refreshToken:"pinr-refresh-token"},env);
  const sqlCalls=[];
  const sql={
    unsafe:async query=>{sqlCalls.push(query);return [{id:"11111111-1111-4111-8111-111111111111",scopes:["boards:read"],expires_at:new Date(Date.now()-1000).toISOString(),token_secret_ref:"old-vault",ciphertext:secret.ciphertext,iv:secret.iv,auth_tag:secret.authTag}];},
    begin:async callback=>callback({unsafe:async(query)=>{sqlCalls.push(query);if(query.startsWith("INSERT INTO integration_secret_vault"))return [{id:"new-vault"}];return [];}})
  };
  const calls=[];
  globalThis.fetch=async(url,options={})=>{
    const parsed=new URL(url);calls.push({url:parsed.toString(),method:options.method||"GET",authorization:options.headers?.authorization,body:options.body});
    if(parsed.pathname==="/v5/oauth/token")return new Response(JSON.stringify({access_token:"fresh-access-token",refresh_token:"pinr-rotated-token",expires_in:2592000,scope:"boards:read"}),{status:200,headers:{"content-type":"application/json"}});
    if(parsed.pathname==="/v5/boards")return new Response(JSON.stringify({items:[],bookmark:null}),{status:200,headers:{"content-type":"application/json"}});
    throw new Error("Unexpected Pinterest endpoint "+parsed.pathname);
  };
  try {
    const response=responseStub();
    await handleSocialOAuthRequest({request:{method:"GET"},response,url:new URL("https://api.example.com/api/social/pinterest/accounts/11111111-1111-4111-8111-111111111111/boards"),actor:president,env,databaseFactory:()=>sql});
    assert.equal(response.status,200);
    const refresh=calls.find(call=>call.url.endsWith("/v5/oauth/token"));
    assert.ok(refresh);
    assert.equal(refresh.authorization,"Basic "+Buffer.from("client-id:client-secret").toString("base64"));
    assert.equal(new URLSearchParams(refresh.body).get("grant_type"),"refresh_token");
    assert.equal(new URLSearchParams(refresh.body).get("refresh_token"),"pinr-refresh-token");
    const list=calls.find(call=>new URL(call.url).pathname==="/v5/boards");
    assert.equal(list.authorization,"Bearer fresh-access-token");
    assert.ok(sqlCalls.some(query=>query.startsWith("UPDATE social_accounts SET token_secret_ref")));
    assert.ok(sqlCalls.some(query=>query.startsWith("DELETE FROM integration_secret_vault")));
  } finally {globalThis.fetch=originalFetch;}
});
