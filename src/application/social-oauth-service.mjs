import { createHash, randomBytes } from "node:crypto";
import { encryptSecret, decryptSecret } from "../integrations/secret-vault.mjs";

const PLATFORMS = ["instagram", "facebook", "tiktok", "youtube", "linkedin", "pinterest"];
const SCOPES = {
  instagram: ["pages_show_list","pages_read_engagement","instagram_basic","instagram_manage_insights","instagram_content_publish"],
  facebook: ["pages_show_list","pages_read_engagement","pages_manage_posts","read_insights"],
  tiktok: ["user.info.basic","video.list","video.publish"],
  youtube: ["openid","profile","email","https://www.googleapis.com/auth/youtube.readonly","https://www.googleapis.com/auth/yt-analytics.readonly","https://www.googleapis.com/auth/youtube.upload"],
  linkedin: ["openid","profile","w_member_social","r_organization_social","w_organization_social","rw_organization_admin"],
  pinterest: ["user_accounts:read","boards:read","boards:write","pins:read","pins:write"]
};
const DEFINITIONS = {
  instagram: { auth:"https://www.facebook.com/v23.0/dialog/oauth", token:"https://graph.facebook.com/v23.0/oauth/access_token", id:"SOCIAL_META_CLIENT_ID", secret:"SOCIAL_META_CLIENT_SECRET", kind:"meta" },
  facebook: { auth:"https://www.facebook.com/v23.0/dialog/oauth", token:"https://graph.facebook.com/v23.0/oauth/access_token", id:"SOCIAL_META_CLIENT_ID", secret:"SOCIAL_META_CLIENT_SECRET", kind:"meta" },
  tiktok: { auth:"https://www.tiktok.com/v2/auth/authorize/", token:"https://open.tiktokapis.com/v2/oauth/token/", id:"SOCIAL_TIKTOK_CLIENT_KEY", secret:"SOCIAL_TIKTOK_CLIENT_SECRET", kind:"tiktok" },
  youtube: { auth:"https://accounts.google.com/o/oauth2/v2/auth", token:"https://oauth2.googleapis.com/token", id:"SOCIAL_GOOGLE_CLIENT_ID", secret:"SOCIAL_GOOGLE_CLIENT_SECRET", kind:"google" },
  linkedin: { auth:"https://www.linkedin.com/oauth/v2/authorization", token:"https://www.linkedin.com/oauth/v2/accessToken", id:"SOCIAL_LINKEDIN_CLIENT_ID", secret:"SOCIAL_LINKEDIN_CLIENT_SECRET", kind:"linkedin" },
  pinterest: { auth:"https://www.pinterest.com/oauth/", token:"https://api.pinterest.com/v5/oauth/token", id:"SOCIAL_PINTEREST_CLIENT_ID", secret:"SOCIAL_PINTEREST_CLIENT_SECRET", kind:"pinterest" }
};
const fail = (message, statusCode=400) => Object.assign(new Error(message), { statusCode });
const isPkce = p => ["tiktok","youtube","linkedin"].includes(p);

function requirePresident(actor) {
  if (!actor || actor.role !== "president" || actor.status !== "active" || !actor.actorId) throw fail("Un compte Président actif est requis pour gérer les réseaux sociaux.",403);
}
function configFor(provider, env) {
  if (!PLATFORMS.includes(provider)) throw fail("Réseau social non pris en charge.",404);
  const d = DEFINITIONS[provider], clientId = String(env[d.id] || "").trim(), clientSecret = String(env[d.secret] || "").trim();
  const base = String(env.SOCIAL_OAUTH_CALLBACK_BASE_URL || "").trim().replace(/\/$/,"");
  if (!clientId || !clientSecret) throw fail("Application OAuth " + provider + " non configurée côté serveur.",503);
  if (!/^https:\/\//i.test(base)) throw fail("SOCIAL_OAUTH_CALLBACK_BASE_URL doit être une URL HTTPS.",503);
  const graphVersion = String(env.SOCIAL_META_GRAPH_VERSION || "");
  if (d.kind === "meta" && !/^v\d+\.0$/.test(graphVersion)) throw fail("SOCIAL_META_GRAPH_VERSION doit être configurée (format vXX.0).",503);
  const versioned = d.kind === "meta" ? { auth:"https://www.facebook.com/" + graphVersion + "/dialog/oauth", token:"https://graph.facebook.com/" + graphVersion + "/oauth/access_token" } : {};
  const instagramConfigId = provider === "instagram" ? String(env.SOCIAL_META_INSTAGRAM_CONFIG_ID || "").trim() : "";
  const legacyInstagramEnabled = provider === "instagram" && String(env.SOCIAL_META_INSTAGRAM_LEGACY_ENABLED || "").toLowerCase() === "true";
  if(provider === "instagram" && !instagramConfigId && !legacyInstagramEnabled) throw fail("SOCIAL_META_INSTAGRAM_CONFIG_ID doit être configurée pour Meta Unified Login.",503);
  return { ...d, ...versioned, clientId, clientSecret, instagramConfigId, unifiedLogin:provider === "instagram" && Boolean(instagramConfigId), callback:base + "/api/social/oauth/" + provider + "/callback" };
}
function sendJson(res,status,payload) {
  res.writeHead(status,{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"});
  res.end(JSON.stringify(payload));
  return true;
}
function redirect(res,target) {
  res.writeHead(302,{location:target,"cache-control":"no-store","referrer-policy":"no-referrer"});
  res.end();
  return true;
}
function successUrl(env,provider,outcome,reason) {
  const raw=String(env.SOCIAL_OAUTH_SUCCESS_URL || "");
  if (!/^https:\/\//i.test(raw)) throw fail("SOCIAL_OAUTH_SUCCESS_URL doit être une URL HTTPS.",503);
  const u=new URL(raw); u.searchParams.set("social_oauth",outcome); u.searchParams.set("provider",provider);
  if(reason) u.searchParams.set("reason",reason);
  return u.toString();
}
async function jsonFetch(url,options={}) {
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(15000),redirect:"error"});
  let data;
  try { data=await response.json(); }
  catch {
    const error=fail("Réponse invalide du fournisseur.",502);
    error.providerDetails={httpStatus:response.status};
    throw error;
  }
  const providerError=data.error;
  const nestedError=data.data?.error;
  const details=providerError && typeof providerError==="object" ? providerError
    : nestedError && typeof nestedError==="object" ? nestedError : {};
  const hasProviderError=typeof providerError==="string" ? Boolean(providerError)
    : Boolean(providerError && typeof providerError==="object" && providerError.code && providerError.code!=="ok");
  if(!response.ok || hasProviderError || data.error_description || nestedError) {
    const error=fail("Le fournisseur a refusé OAuth. Vérifie les scopes et l'application.",502);
    const primitive=value=>{
      if(typeof value==="number") return Number.isFinite(value) ? value : null;
      return typeof value==="string" ? value.slice(0,120) : null;
    };
    const boundedString=value=>typeof value==="string" ? value.slice(0,120) : null;
    const firstStructuredError=Array.isArray(details.errors) && details.errors[0] && typeof details.errors[0]==="object"
      ? details.errors[0] : {};
    error.providerDetails={
      httpStatus:response.status,
      code:primitive(details.code),
      subcode:primitive(details.error_subcode ?? details.subcode),
      type:primitive(details.type),
      traceId:primitive(details.fbtrace_id),
      status:boundedString(details.status),
      reason:boundedString(firstStructuredError.reason),
      domain:boundedString(firstStructuredError.domain)
    };
    throw error;
  }
  return data;
}
function pkcePair() {
  const verifier=randomBytes(48).toString("base64url");
  return { verifier, challenge:createHash("sha256").update(verifier).digest("base64url") };
}
async function exchange(provider,cfg,code,verifier) {
  if(provider === "instagram" && cfg.unifiedLogin) {
    const unifiedUrl = new URL(cfg.token);
    unifiedUrl.searchParams.set("client_id",cfg.clientId);
    unifiedUrl.searchParams.set("client_secret",cfg.clientSecret);
    unifiedUrl.searchParams.set("code",code);
    unifiedUrl.searchParams.set("redirect_uri",cfg.callback);
    return jsonFetch(unifiedUrl.toString());
  }
  const body=new URLSearchParams({client_id:cfg.clientId,client_secret:cfg.clientSecret,code,redirect_uri:cfg.callback,grant_type:"authorization_code"});
  if(verifier) body.set("code_verifier",verifier);
  if(cfg.kind==="meta") {
    const u=new URL(cfg.token); for(const [k,v] of body) u.searchParams.set(k,v);
    return jsonFetch(u.toString());
  }
  if(cfg.kind==="tiktok") { body.set("client_key",cfg.clientId); body.delete("client_id"); }
  if(cfg.kind==="pinterest") {
    const basic=Buffer.from(cfg.clientId+":"+cfg.clientSecret,"utf8").toString("base64");
    const pinterestBody=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:cfg.callback});
    return jsonFetch(cfg.token,{method:"POST",headers:{authorization:"Basic "+basic,"content-type":"application/x-www-form-urlencoded"},body:pinterestBody.toString()});
  }
  return jsonFetch(cfg.token,{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:body.toString()});
}
async function bearer(url,token,fields) {
  const u=new URL(url); if(fields) u.searchParams.set("fields",fields);
  return jsonFetch(u.toString(),{headers:{authorization:"Bearer "+token}});
}
async function graphCollection(url,token,graphVersion) {
  const origin="https://graph.facebook.com";
  const prefix="/" + graphVersion + "/";
  let next=url, page=0;
  const items=[];
  while(next) {
    const parsed=new URL(next);
    if(parsed.origin!==origin || !parsed.pathname.startsWith(prefix)) throw fail("Pagination Meta invalide.",502);
    if(++page>20) throw fail("Trop de pages de comptes Instagram retournées par Meta.",502);
    const payload=await bearer(parsed.toString(),token);
    if(!Array.isArray(payload.data)) throw fail("Réponse de comptes Instagram invalide.",502);
    items.push(...payload.data);
    next=payload.paging?.next || null;
  }
  return items;
}
async function discover(provider,token,env,setStage=()=>{}) {
  const graphVersion=String(env.SOCIAL_META_GRAPH_VERSION || "");
  if(provider==="instagram" && String(env.SOCIAL_META_INSTAGRAM_CONFIG_ID || "").trim()) {
    const graph="https://graph.facebook.com/" + graphVersion;
    setStage("identity");
    const me=await bearer(graph + "/me",token,"id,client_business_id");
    if(!me.id) throw fail("Identité de l'intégration Meta introuvable.",502);
    setStage("account_discovery");
    const assigned=await graphCollection(graph + "/" + encodeURIComponent(me.id) + "/assigned_instagram_accounts?fields=id,username",token,graphVersion);
    return assigned.filter(account=>account?.id).map(account=>({
      id:account.id,
      name:account.username ? "@" + account.username : "Instagram",
      username:account.username || null,
      token,
      metadata:{clientBusinessId:me.client_business_id || null,loginMode:"unified",accountType:"instagram_professional"}
    }));
  }
  if(provider==="facebook" || provider==="instagram") {
    setStage("identity");
    const me=await bearer("https://graph.facebook.com/" + graphVersion + "/me",token,"id,name");
    setStage("account_discovery");
    const pages=await bearer("https://graph.facebook.com/" + graphVersion + "/me/accounts",token,"id,name,access_token,instagram_business_account{id,username}");
    const result=[];
    for(const page of (pages.data || [])) {
      if(provider==="facebook") result.push({id:page.id,name:page.name || "Page Facebook",username:null,token:page.access_token || token,metadata:{pageId:page.id}});
      if(provider==="instagram" && page.instagram_business_account?.id) result.push({id:page.instagram_business_account.id,name:page.instagram_business_account.username || page.name || "Instagram",username:page.instagram_business_account.username || null,token:page.access_token || token,metadata:{pageId:page.id}});
    }
    if(!result.length && provider==="facebook") result.push({id:me.id,name:me.name || "Facebook",username:null,token,metadata:{accountType:"user",publishingReady:false}});
    return result;
  }
  if(provider==="tiktok") {
    setStage("identity");
    const r=await bearer("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url",token);
    const u=r.data?.user; if(!u?.open_id) throw fail("Identité TikTok introuvable.",502);
    return [{id:u.open_id,name:u.display_name || "TikTok",username:null,token,metadata:{avatarUrl:u.avatar_url || null}}];
  }
  if(provider==="youtube") {
    setStage("account_discovery");
    const r=await bearer("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",token);
    const items=r.items || []; if(!items.length) throw fail("Aucune chaîne YouTube accessible.",409);
    return items.map(c=>({id:c.id,name:c.snippet?.title || "YouTube",username:c.snippet?.customUrl || null,token,metadata:{channelId:c.id}}));
  }
  if(provider==="linkedin") {
    setStage("identity");
    const r=await jsonFetch("https://api.linkedin.com/v2/userinfo",{headers:{authorization:"Bearer "+token}});
    if(!r.sub) throw fail("Identité LinkedIn introuvable.",502);
    return [{id:r.sub,name:r.name || "LinkedIn",username:null,token,metadata:{picture:r.picture || null}}];
  }
  if(provider==="pinterest") {
    setStage("identity");
    const account=await bearer("https://api.pinterest.com/v5/user_account",token);
    if(!account.id || !account.username) throw fail("Identité du compte Pinterest introuvable.",502);
    return [{id:account.id,name:account.business_name || account.username,username:account.username,token,metadata:{accountType:account.account_type || null,profileImage:account.profile_image || null,websiteUrl:account.website_url || null,boardCount:account.board_count ?? null,pinCount:account.pin_count ?? null,monthlyViews:account.monthly_views ?? null}}];
  }
  return [];
}
async function persistAccounts(sql,actorId,provider,accounts,tokenData,scopes,env) {
  const seconds=Number(tokenData.expires_in || tokenData.expires_in_seconds);
  const refresh=tokenData.refresh_token || tokenData.data?.refresh_token || null;
  return sql.begin(async tx=>{
    const saved=[];
    for(const a of accounts) {
      const expires=(provider==="instagram" || provider==="facebook") && a.metadata?.pageId
        ? null
        : Number.isFinite(seconds) && seconds>0 ? new Date(Date.now()+seconds*1000) : null;
      const secret=encryptSecret({accessToken:a.token,refreshToken:refresh},env);
      const vault=await tx.unsafe("INSERT INTO integration_secret_vault(ciphertext,iv,auth_tag,key_version,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",[secret.ciphertext,secret.iv,secret.authTag,secret.keyVersion,actorId]);
      const rows=await tx.unsafe("INSERT INTO social_accounts(actor_id,platform,provider_account_id,display_name,username,scopes,token_secret_ref,expires_at,status,metadata) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'connected',$9::jsonb) ON CONFLICT(actor_id,platform,provider_account_id) DO UPDATE SET display_name=EXCLUDED.display_name,username=EXCLUDED.username,scopes=EXCLUDED.scopes,token_secret_ref=EXCLUDED.token_secret_ref,expires_at=EXCLUDED.expires_at,status='connected',metadata=EXCLUDED.metadata,updated_at=now() RETURNING id,platform,provider_account_id,display_name,username,scopes,expires_at,status,metadata,created_at,updated_at",[actorId,provider,a.id,a.name,a.username,scopes,vault[0].id,expires,JSON.stringify(a.metadata || {})]);
      saved.push(rows[0]);
    }
    await tx.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'social.oauth.connected','social_account',$2,$3::jsonb)",[actorId,saved.map(x=>x.id).join(","),JSON.stringify({provider,accountCount:saved.length})]);
    return saved;
  });
}

async function pinterestRequest(path,token,{method="GET",body,query}={}) {
  const target=new URL("https://api.pinterest.com/v5"+path);
  if(query) for(const [key,value] of Object.entries(query)) if(value!==undefined && value!==null && value!=="") target.searchParams.set(key,String(value));
  const response=await fetch(target.toString(),{method,headers:{authorization:"Bearer "+token,accept:"application/json",...(body?{"content-type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000),redirect:"error"});
  if(response.status===204) return {};
  let payload={}; try { payload=await response.json(); } catch {}
  if(!response.ok) {
    const error=fail(response.status===429 ? "Pinterest limite temporairement les requêtes. Réessaie plus tard." : "Pinterest a refusé l'opération. Vérifie les autorisations du compte et les données envoyées.",502);
    error.providerDetails={httpStatus:response.status}; throw error;
  }
  return payload;
}
async function pinterestAccountToken(sql,actorId,accountId,env) {
  const rows=await sql.unsafe("SELECT a.id,a.scopes,a.expires_at,a.token_secret_ref,v.ciphertext,v.iv,v.auth_tag FROM social_accounts a JOIN integration_secret_vault v ON v.id=a.token_secret_ref WHERE a.id=$1 AND a.actor_id=$2 AND a.platform='pinterest' AND a.status='connected' LIMIT 1",[accountId,actorId]);
  if(!rows[0]) throw fail("Compte Pinterest connecté introuvable.",404);
  let scopes=Array.isArray(rows[0].scopes) ? rows[0].scopes : [];
  let secret=decryptSecret(rows[0],env);
  if(!secret.accessToken) throw fail("Jeton Pinterest indisponible. Reconnecte le compte.",409);
  const expiresAt=rows[0].expires_at ? new Date(rows[0].expires_at).getTime() : 0;
  if(expiresAt && expiresAt<=Date.now()+5*60*1000) {
    if(!secret.refreshToken) throw fail("Le jeton Pinterest a expiré. Reconnecte le compte.",409);
    const cfg=configFor("pinterest",env);
    const basic=Buffer.from(cfg.clientId+":"+cfg.clientSecret,"utf8").toString("base64");
    const form=new URLSearchParams({grant_type:"refresh_token",refresh_token:secret.refreshToken});
    const refreshed=await jsonFetch(cfg.token,{method:"POST",headers:{authorization:"Basic "+basic,"content-type":"application/x-www-form-urlencoded"},body:form.toString()});
    if(!refreshed.access_token) throw fail("Pinterest n'a pas retourné de nouveau jeton d'accès.",502);
    const nextSecret=encryptSecret({accessToken:refreshed.access_token,refreshToken:refreshed.refresh_token || secret.refreshToken},env);
    const seconds=Number(refreshed.expires_in);
    const nextExpiry=Number.isFinite(seconds)&&seconds>0 ? new Date(Date.now()+seconds*1000) : null;
    const nextScopes=String(refreshed.scope||"").split(/[ ,]+/).filter(Boolean);
    await sql.begin(async tx=>{
      const vault=await tx.unsafe("INSERT INTO integration_secret_vault(ciphertext,iv,auth_tag,key_version,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",[nextSecret.ciphertext,nextSecret.iv,nextSecret.authTag,nextSecret.keyVersion,actorId]);
      await tx.unsafe("UPDATE social_accounts SET token_secret_ref=$1,expires_at=$2,scopes=$3,updated_at=now() WHERE id=$4 AND actor_id=$5",[vault[0].id,nextExpiry,nextScopes.length?nextScopes:scopes,accountId,actorId]);
      await tx.unsafe("DELETE FROM integration_secret_vault WHERE id=$1",[rows[0].token_secret_ref]);
    });
    secret={accessToken:refreshed.access_token,refreshToken:refreshed.refresh_token || secret.refreshToken};
    if(nextScopes.length) scopes=nextScopes;
  }
  return {token:secret.accessToken,scopes};
}
async function handlePinterestContent({request,response,url,actor,env,databaseFactory,match,readBody}) {
  const [,accountId,resource,id,subresource]=match;
  const sql=databaseFactory(env);
  const {token,scopes}=await pinterestAccountToken(sql,actor.actorId,accountId,env);
  const requireScope=scope=>{if(scopes.length && !scopes.includes(scope)) throw fail("Le compte Pinterest n'a pas accordé la permission "+scope+". Reconnecte-le avec les autorisations nécessaires.",403);};
  if(resource==="boards" && !id && request.method==="GET") {
    requireScope("boards:read");
    const pageSize=Math.min(250,Math.max(1,Number(url.searchParams.get("page_size")||50)));
    const result=await pinterestRequest("/boards",token,{query:{page_size:pageSize,bookmark:url.searchParams.get("bookmark")}});
    return sendJson(response,200,{items:Array.isArray(result.items)?result.items:[],bookmark:result.bookmark||null});
  }
  if(resource==="boards" && !id && request.method==="POST") {
    requireScope("boards:write");
    const input=await readBody(), name=String(input?.name||"").trim(), description=String(input?.description||"").trim(), privacy=String(input?.privacy||"PUBLIC").toUpperCase();
    if(name.length<1 || name.length>50) throw fail("Le nom du tableau doit contenir entre 1 et 50 caractères.");
    if(description.length>500) throw fail("La description du tableau ne peut pas dépasser 500 caractères.");
    if(!["PUBLIC","SECRET"].includes(privacy)) throw fail("Confidentialité du tableau invalide.");
    const board=await pinterestRequest("/boards",token,{method:"POST",body:{name,description,privacy}});
    return sendJson(response,201,{board});
  }
  if(resource==="boards" && id && subresource==="pins" && request.method==="GET") {
    requireScope("boards:read"); requireScope("pins:read");
    const pageSize=Math.min(250,Math.max(1,Number(url.searchParams.get("page_size")||50)));
    const result=await pinterestRequest("/boards/"+encodeURIComponent(id)+"/pins",token,{query:{page_size:pageSize,bookmark:url.searchParams.get("bookmark"),pin_metrics:true}});
    return sendJson(response,200,{items:Array.isArray(result.items)?result.items:[],bookmark:result.bookmark||null});
  }
  if(resource==="pins" && !id && request.method==="POST") {
    requireScope("pins:write");
    const input=await readBody(), boardId=String(input?.board_id||"").trim(), title=String(input?.title||"").trim(), description=String(input?.description||"").trim(), imageUrl=String(input?.image_url||"").trim(), link=String(input?.link||"").trim(), altText=String(input?.alt_text||"").trim();
    if(!/^\d+$/.test(boardId)) throw fail("Sélectionne un tableau Pinterest valide.");
    if(title.length>100) throw fail("Le titre du Pin ne peut pas dépasser 100 caractères.");
    if(description.length>800) throw fail("La description du Pin ne peut pas dépasser 800 caractères.");
    let image,destination;
    try { image=new URL(imageUrl); } catch { throw fail("L'image doit être une URL HTTPS publique."); }
    if(image.protocol!=="https:") throw fail("L'image doit être une URL HTTPS publique.");
    if(link) { try { destination=new URL(link); } catch { throw fail("Le lien de destination doit être une URL HTTPS valide."); } if(destination.protocol!=="https:") throw fail("Le lien de destination doit être une URL HTTPS valide."); }
    if(altText.length>500) throw fail("Le texte alternatif ne peut pas dépasser 500 caractères.");
    const payload={board_id:boardId,title,description,media_source:{source_type:"image_url",url:image.toString(),is_standard:true}};
    if(link) payload.link=destination.toString(); if(altText) payload.alt_text=altText;
    const pin=await pinterestRequest("/pins",token,{method:"POST",body:payload});
    return sendJson(response,201,{pin});
  }
  if(resource==="pins" && id && request.method==="DELETE") {
    requireScope("pins:write");
    if(!/^\d+$/.test(id)) throw fail("Identifiant de Pin invalide.");
    await pinterestRequest("/pins/"+encodeURIComponent(id),token,{method:"DELETE"});
    return sendJson(response,200,{deleted:true,id});
  }
  return sendJson(response,404,{error:"Action Pinterest non prise en charge."});
}


async function handlePinterestScheduled({request,response,url,actor,env,databaseFactory,match,readBody}) {
  const [,accountId,scheduleId]=match;
  const sql=databaseFactory(env);
  if(request.method==="GET" && !scheduleId) {
    const rows=await sql.unsafe("SELECT id,board_id,title,description,image_url,link,scheduled_for,status,pin_id,error_code,attempts,created_at,published_at FROM pinterest_scheduled_pins WHERE actor_id=$1 AND account_id=$2 ORDER BY scheduled_for DESC LIMIT 100",[actor.actorId,accountId]);
    return sendJson(response,200,{items:rows});
  }
  if(request.method==="POST" && !scheduleId) {
    const {scopes}=await pinterestAccountToken(sql,actor.actorId,accountId,env);
    if(scopes.length && !scopes.includes("pins:write")) throw fail("Le compte Pinterest n'a pas accordé la permission pins:write.",403);
    const input=await readBody();
    const boardId=String(input?.board_id||"").trim(), title=String(input?.title||"").trim(), description=String(input?.description||"").trim();
    const imageUrl=String(input?.image_url||"").trim(), link=String(input?.link||"").trim(), altText=String(input?.alt_text||"").trim();
    const scheduledFor=new Date(input?.scheduled_for);
    if(!/^\d+$/.test(boardId)) throw fail("Sélectionne un tableau Pinterest valide.");
    if(title.length>100 || description.length>800 || altText.length>500) throw fail("Le titre, la description ou le texte alternatif dépasse la limite autorisée.");
    let image,destination;
    try { image=new URL(imageUrl); } catch { throw fail("L'image doit être une URL HTTPS publique."); }
    if(image.protocol!=="https:") throw fail("L'image doit être une URL HTTPS publique.");
    if(link) { try { destination=new URL(link); } catch { throw fail("Le lien de destination doit être une URL HTTPS valide."); } if(destination.protocol!=="https:") throw fail("Le lien de destination doit être une URL HTTPS valide."); }
    const delay=scheduledFor.getTime()-Date.now();
    if(!Number.isFinite(scheduledFor.getTime()) || delay<5*60*1000 || delay>90*24*60*60*1000) throw fail("Choisis une date comprise entre 5 minutes et 90 jours à partir de maintenant.");
    const rows=await sql.unsafe("INSERT INTO pinterest_scheduled_pins(actor_id,account_id,board_id,title,description,image_url,link,alt_text,scheduled_for) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id,board_id,title,description,image_url,link,alt_text,scheduled_for,status,attempts,created_at",[actor.actorId,accountId,boardId,title,description,image.toString(),destination?.toString()||null,altText||null,scheduledFor]);
    return sendJson(response,201,{item:rows[0]});
  }
  if(request.method==="DELETE" && scheduleId) {
    const rows=await sql.unsafe("UPDATE pinterest_scheduled_pins SET status='cancelled',updated_at=now() WHERE id=$1 AND actor_id=$2 AND account_id=$3 AND status='pending' RETURNING id,status",[scheduleId,actor.actorId,accountId]);
    if(!rows[0]) throw fail("Publication introuvable ou déjà en cours d'envoi.",409);
    return sendJson(response,200,{item:rows[0]});
  }
  return sendJson(response,404,{error:"Action de programmation Pinterest non prise en charge."});
}

export async function processDuePinterestPins({env=process.env,databaseFactory}) {
  if(typeof databaseFactory!=="function") throw new Error("databaseFactory requis.");
  const sql=databaseFactory(env);
  const claimed=await sql.begin(async tx=>{
    const due=await tx.unsafe("SELECT id,actor_id,account_id,board_id,title,description,image_url,link,alt_text FROM pinterest_scheduled_pins WHERE status='pending' AND scheduled_for<=now() ORDER BY scheduled_for ASC LIMIT 10 FOR UPDATE SKIP LOCKED");
    if(!due.length) return [];
    const ids=due.map(row=>row.id);
    await tx.unsafe("UPDATE pinterest_scheduled_pins SET status='publishing',attempts=attempts+1,updated_at=now() WHERE id=ANY($1::uuid[])",[ids]);
    return due;
  });
  const results=[];
  for(const item of claimed) {
    try {
      const {token,scopes}=await pinterestAccountToken(sql,item.actor_id,item.account_id,env);
      if(scopes.length && !scopes.includes("pins:write")) throw fail("Permission pins:write absente.",403);
      const payload={board_id:item.board_id,title:item.title||"",description:item.description||"",media_source:{source_type:"image_url",url:item.image_url,is_standard:true}};
      if(item.link) payload.link=item.link;
      if(item.alt_text) payload.alt_text=item.alt_text;
      const pin=await pinterestRequest("/pins",token,{method:"POST",body:payload});
      await sql.unsafe("UPDATE pinterest_scheduled_pins SET status='published',pin_id=$1,published_at=now(),updated_at=now(),error_code=NULL WHERE id=$2 AND status='publishing'",[String(pin.id),item.id]);
      results.push({id:item.id,status:"published"});
    } catch(error) {
      const code=Number.isInteger(error?.statusCode) ? "provider_or_account_error" : "publish_failed";
      await sql.unsafe("UPDATE pinterest_scheduled_pins SET status='failed',error_code=$1,updated_at=now() WHERE id=$2 AND status='publishing'",[code,item.id]);
      results.push({id:item.id,status:"failed"});
    }
  }
  return {claimed:claimed.length,results};
}

export async function handleSocialOAuthRequest({request,response,url,actor,env=process.env,databaseFactory,readBody=async()=>({})}) {
  const cb=url.pathname.match(/^\/api\/social\/oauth\/(instagram|facebook|tiktok|youtube|linkedin|pinterest)\/callback$/);
  const start=url.pathname.match(/^\/api\/social\/oauth\/(instagram|facebook|tiktok|youtube|linkedin|pinterest)\/start$/);
  const acct=url.pathname.match(/^\/api\/social\/accounts\/([0-9a-f-]{36})$/i);
  const pinterestContent=url.pathname.match(/^\/api\/social\/pinterest\/accounts\/([0-9a-f-]{36})\/(boards|pins)(?:\/([0-9]+)(?:\/(pins))?)?$/i);
  const pinterestScheduled=url.pathname.match(/^\/api\/social\/pinterest\/accounts\/([0-9a-f-]{36})\/scheduled-pins(?:\/([0-9a-f-]{36}))?$/i);
  const platforms=url.pathname==="/api/social/platforms", accounts=url.pathname==="/api/social/accounts";
  if(!cb && !start && !acct && !platforms && !accounts && !pinterestContent && !pinterestScheduled) return false;

  if(cb && request.method==="GET") {
    const provider=cb[1];
    let stage="state_validation";
    try {
      const state=String(url.searchParams.get("state") || ""), code=String(url.searchParams.get("code") || "");
      const providerError=String(url.searchParams.get("error") || "");
      if(!state || state.length>256 || (code && code.length>4096)) throw fail("Réponse OAuth invalide.");
      const sql=databaseFactory(env), hash=createHash("sha256").update(state).digest("hex");
      const rows=await sql.begin(async tx=>{
        const found=await tx.unsafe("SELECT s.id,s.actor_id,s.verifier_secret_ref,v.ciphertext,v.iv,v.auth_tag FROM social_oauth_states s LEFT JOIN integration_secret_vault v ON v.id=s.verifier_secret_ref WHERE s.state_hash=$1 AND s.provider=$2 AND s.consumed_at IS NULL AND s.expires_at>now() LIMIT 1 FOR UPDATE OF s",[hash,provider]);
        if(!found[0]) throw fail("État OAuth expiré ou invalide. Relance la connexion.");
        await tx.unsafe("UPDATE social_oauth_states SET consumed_at=now() WHERE id=$1",[found[0].id]); return found;
      });
      stage="configuration";
      const cfg=configFor(provider,env), row=rows[0];
      if(providerError || !code) {
        stage="provider_callback";
        if(row.verifier_secret_ref) await sql.unsafe("DELETE FROM integration_secret_vault WHERE id=$1",[row.verifier_secret_ref]);
        redirect(response,successUrl(env,provider,"error","authorization_denied"));
        return true;
      }
      const verifier=row.verifier_secret_ref && row.ciphertext ? decryptSecret(row,env).codeVerifier : null;
      stage="token_exchange";
      let tokenData=await exchange(provider,cfg,code,verifier);
      if(provider==="facebook" || (provider==="instagram" && !cfg.unifiedLogin)) {
        const shortLivedToken=tokenData.access_token;
        const extendedUrl=new URL(cfg.token);
        extendedUrl.searchParams.set("grant_type","fb_exchange_token");
        extendedUrl.searchParams.set("client_id",cfg.clientId);
        extendedUrl.searchParams.set("client_secret",cfg.clientSecret);
        extendedUrl.searchParams.set("fb_exchange_token",shortLivedToken);
        tokenData=await jsonFetch(extendedUrl.toString());
      }
      stage="token_validation";
      const token=tokenData.access_token || tokenData.data?.access_token;
      if(!token) throw fail("Jeton d'accès absent dans la réponse OAuth.",502);
      if(row.verifier_secret_ref) await sql.unsafe("DELETE FROM integration_secret_vault WHERE id=$1",[row.verifier_secret_ref]);
      const found=await discover(provider,token,env,nextStage=>{stage=nextStage;});
      if(!found.length) throw fail("Aucun compte autorisé retourné par le fournisseur.",409);
      const scopes=String(tokenData.scope || tokenData.scopes || "").split(/[ ,]+/).filter(Boolean);
      stage="persistence";
      await persistAccounts(sql,row.actor_id,provider,found,tokenData,scopes,env);
      redirect(response,successUrl(env,provider,"success")); return true;
    } catch(error) {
      try {
        const details=error?.providerDetails || {};
        const event={
          event:"social.oauth.callback.failed",
          provider,
          stage,
          error_name:typeof error?.name==="string" ? error.name.slice(0,80) : "Error",
          status_code:Number.isInteger(error?.statusCode) ? error.statusCode : null,
          http_status:Number.isInteger(details.httpStatus) ? details.httpStatus : null,
          provider_error_code:details.code ?? null,
          provider_error_subcode:details.subcode ?? null,
          provider_error_type:details.type ?? null,
          provider_trace_id:details.traceId ?? null,
          provider_error_status:details.status ?? null,
          provider_error_reason:details.reason ?? null,
          provider_error_domain:details.domain ?? null
        };
        console.error(JSON.stringify(event));
      } catch {}
      try { redirect(response,successUrl(env,provider,"error",error.statusCode===503?"configuration":"authorization")); }
      catch { sendJson(response,error.statusCode || 400,{error:error.message || "Échec OAuth."}); }
      return true;
    }
  }

  requirePresident(actor);
  if(pinterestContent && ["GET","POST","DELETE"].includes(request.method)) return handlePinterestContent({request,response,url,actor,env,databaseFactory,match:pinterestContent,readBody});
  if(pinterestScheduled && ["GET","POST","DELETE"].includes(request.method)) return handlePinterestScheduled({request,response,url,actor,env,databaseFactory,match:pinterestScheduled,readBody});
  if(platforms && request.method==="GET") {
    return sendJson(response,200,{platforms:PLATFORMS.map(id=>{
      const unifiedInstagram=id==="instagram" && Boolean(String(env.SOCIAL_META_INSTAGRAM_CONFIG_ID || "").trim());
      const legacyInstagram=id==="instagram" && String(env.SOCIAL_META_INSTAGRAM_LEGACY_ENABLED || "").toLowerCase()==="true";
      const configured=Boolean(env[DEFINITIONS[id].id] && env[DEFINITIONS[id].secret] && String(env.SOCIAL_OAUTH_CALLBACK_BASE_URL || "").startsWith("https://") && String(env.SOCIAL_OAUTH_SUCCESS_URL || "").startsWith("https://") && (DEFINITIONS[id].kind!=="meta" || /^v[0-9]+[.]0$/.test(String(env.SOCIAL_META_GRAPH_VERSION || ""))) && (id!=="instagram" || unifiedInstagram || legacyInstagram));
      return {id,name:({instagram:"Instagram",facebook:"Facebook",tiktok:"TikTok",youtube:"YouTube",linkedin:"LinkedIn",pinterest:"Pinterest"})[id],configured,loginMode:id==="instagram" ? (unifiedInstagram ? "unified" : legacyInstagram ? "legacy" : null) : undefined,requestedScopes:unifiedInstagram ? [] : SCOPES[id]};
    })});
  }
  if(accounts && request.method==="GET") {
    const sql=databaseFactory(env);
    const rows=await sql.unsafe("SELECT id,platform,provider_account_id,display_name,username,scopes,expires_at,status,metadata,created_at,updated_at FROM social_accounts WHERE actor_id=$1 AND status<>'disconnected' ORDER BY platform,display_name",[actor.actorId]);
    return sendJson(response,200,{accounts:rows});
  }
  if(start && request.method==="POST") {
    const provider=start[1], cfg=configFor(provider,env), state=randomBytes(32).toString("base64url");
    const params=new URLSearchParams({client_id:cfg.clientId,redirect_uri:cfg.callback,response_type:"code",state});
    if(provider==="pinterest") params.set("scope",SCOPES[provider].join(","));
    if(provider==="instagram" && cfg.unifiedLogin) {
      params.set("config_id",cfg.instagramConfigId);
      params.set("display","popup");
      params.set("override_default_response_type","true");
      params.set("prompt","login");
    } else {
      params.set("scope",SCOPES[provider].join(provider==="youtube" || provider==="linkedin" ? " " : ","));
    }
    let verifierRecord=null;
    if(isPkce(provider)) {
      const pair=pkcePair(); params.set("code_challenge",pair.challenge); params.set("code_challenge_method","S256");
      verifierRecord=encryptSecret({codeVerifier:pair.verifier},env);
    }
    if(provider==="youtube") { params.set("access_type","offline"); params.set("prompt","consent"); }
    if(provider==="tiktok") { params.set("client_key",cfg.clientId); params.delete("client_id"); }
    const sql=databaseFactory(env);
    await sql.begin(async tx=>{
      let ref=null;
      if(verifierRecord) {
        const v=await tx.unsafe("INSERT INTO integration_secret_vault(ciphertext,iv,auth_tag,key_version,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",[verifierRecord.ciphertext,verifierRecord.iv,verifierRecord.authTag,verifierRecord.keyVersion,actor.actorId]); ref=v[0].id;
      }
      await tx.unsafe("INSERT INTO social_oauth_states(actor_id,provider,state_hash,verifier_secret_ref,expires_at) VALUES($1,$2,$3,$4,$5)",[actor.actorId,provider,createHash("sha256").update(state).digest("hex"),ref,new Date(Date.now()+10*60*1000)]);
    });
    const authorizationBase=provider==="instagram" && cfg.unifiedLogin ? "https://www.facebook.com/dialog/oauth" : cfg.auth;
    return sendJson(response,200,{provider,authorizationUrl:authorizationBase+"?"+params.toString(),expiresInSeconds:600});
  }
  if(acct && request.method==="DELETE") {
    const sql=databaseFactory(env);
    const rows=await sql.begin(async tx=>{
      const current=await tx.unsafe("SELECT id,token_secret_ref FROM social_accounts WHERE id=$1 AND actor_id=$2 LIMIT 1 FOR UPDATE",[acct[1],actor.actorId]);
      if(!current[0]) throw fail("Compte social introuvable.",404);
      const updated=await tx.unsafe("UPDATE social_accounts SET status='disconnected',token_secret_ref=NULL,updated_at=now() WHERE id=$1 RETURNING id,platform,status",[acct[1]]);
      if(current[0].token_secret_ref) await tx.unsafe("DELETE FROM integration_secret_vault WHERE id=$1 AND NOT EXISTS(SELECT 1 FROM social_accounts WHERE token_secret_ref=$1)",[current[0].token_secret_ref]);
      await tx.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'social.account.disconnected','social_account',$2,$3::jsonb)",[actor.actorId,acct[1],JSON.stringify(updated[0])]);
      return updated;
    });
    return sendJson(response,200,{account:rows[0]});
  }
  return false;
}
