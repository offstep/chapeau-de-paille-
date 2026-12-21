import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { ACTION, ROLE, authorize } from "./domain/policy.mjs";
import { authenticateBearer } from "./http/auth.mjs";
import {
  buildPresidentBriefing,
  resolveDecision,
  submitOpportunity
} from "./application/prime-minister-service.mjs";
import { listPendingDecisions } from "./repositories/decision-repository.mjs";
import { getFinanceOverview, recordAiUsage, createRevenueEntry, confirmRevenueEntry } from "./repositories/finance-repository.mjs";
import { validateWalletRequest } from "./domain/wallet.mjs";
import { runAiForAgent } from "./ai/ai-runtime.mjs";
import { getProviderApiKey, validateProviderId } from "./ai/provider-registry.mjs";
import { validateLabDateRange, validateEvaluation, validateDecisionProposal, validateDecisionOutcome, validateAttribution } from "./ai/lab-service.mjs";
import { listAiProviderConfiguration, setAiProviderEnabled, upsertAiModel, setAiAgentModelBudget, saveAiEvaluation, createAiDecisionTrace, updateAiDecisionOutcome, saveAiAttribution, getAiLabOverview, listAiRoutingPolicies, upsertAiRoutingPolicy } from "./repositories/ai-lab-repository.mjs";
import { validateGlobalAiBudget, validateAgentAiBudget, validateAiIdentity } from "./ai/budget-admin.mjs";
import { getDatabase } from "./infrastructure/database.mjs";
import {
  createWalletRequest,
  executeWalletRequest,
  getWalletOverview,
  reviewWalletRequest
} from "./repositories/wallet-repository.mjs";

const MAX_BODY_BYTES = 1024 * 1024;

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  if (!request.headers["content-type"]?.toLowerCase().includes("application/json")) {
    throw Object.assign(new Error("Content-Type application/json requis."), { statusCode: 415 });
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw Object.assign(new Error("Corps de requête trop volumineux."), { statusCode: 413 });
    }
    chunks.push(chunk);
  }

  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Un objet JSON est requis.");
    }
    return parsed;
  } catch {
    throw Object.assign(new Error("Objet JSON invalide."), { statusCode: 400 });
  }
}

function requirePermission(actor, action) {
  if (actor.status && actor.status !== "active") throw Object.assign(new Error("Ce compte n'est pas actif."), { statusCode: 403 });
  const result = authorize({ role: actor.role, action });
  if (!result.allowed) throw Object.assign(new Error(result.reason), { statusCode: 403 });
}

function validateAiUsage(body) {
  const amount = typeof body.costAmount === "number" ? String(body.costAmount) : body.costAmount;
  if (typeof body.provider !== "string" || body.provider.trim().length < 1 || body.provider.length > 100) throw Object.assign(new Error("Fournisseur IA invalide."), { statusCode: 400 });
  if (typeof body.model !== "string" || body.model.trim().length < 1 || body.model.length > 160) throw Object.assign(new Error("Modèle IA invalide."), { statusCode: 400 });
  if (!Number.isSafeInteger(body.inputTokens) || body.inputTokens < 0 || !Number.isSafeInteger(body.outputTokens) || body.outputTokens < 0) throw Object.assign(new Error("Les tokens doivent être des entiers positifs ou nuls."), { statusCode: 400 });
  if (typeof amount !== "string" || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(amount)) throw Object.assign(new Error("Coût IA invalide."), { statusCode: 400 });
  const currency = String(body.currency ?? "").toUpperCase();
  if (!["EUR", "USD", "XOF"].includes(currency)) throw Object.assign(new Error("Devise non prise en charge."), { statusCode: 400 });
  if (typeof body.requestReference !== "string" || body.requestReference.trim().length < 4 || body.requestReference.length > 200) throw Object.assign(new Error("Une référence unique de consommation est obligatoire."), { statusCode: 400 });
  return { provider: body.provider.trim(), model: body.model.trim(), agentId: body.agentId ?? null, missionId: body.missionId ?? null, inputTokens: body.inputTokens, outputTokens: body.outputTokens, costAmount: amount, currency, requestReference: body.requestReference.trim(), metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {} };
}

function validateRevenue(body) {
  const amount = typeof body.amount === "number" ? String(body.amount) : body.amount;
  if (typeof body.source !== "string" || body.source.trim().length < 1 || body.source.length > 120) throw Object.assign(new Error("Source de revenu invalide."), { statusCode: 400 });
  if (typeof body.description !== "string" || body.description.trim().length < 8 || body.description.length > 1000) throw Object.assign(new Error("Une description de 8 à 1 000 caractères est obligatoire."), { statusCode: 400 });
  if (typeof amount !== "string" || !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) throw Object.assign(new Error("Montant de revenu invalide."), { statusCode: 400 });
  const currency = String(body.currency ?? "").toUpperCase();
  if (!["EUR", "USD", "XOF"].includes(currency)) throw Object.assign(new Error("Devise non prise en charge."), { statusCode: 400 });
  return { source: body.source.trim(), customer: typeof body.customer === "string" ? body.customer.trim().slice(0, 200) : null, missionId: typeof body.missionId === "string" ? body.missionId.trim().slice(0, 120) : null, description: body.description.trim(), amount, currency, metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {} };
}

export function createAppServer({ env = process.env, logger = console } = {}) {
  return createServer(async (request, response) => {
    try {
      const origin = request.headers.origin;
      const allowedOrigins = new Set([
        "https://chapeau-de-paille-city.vercel.app",
        "https://chapeau-de-paille-city-4wybvwrk1-offstep-5231.vercel.app",
        "https://chapeau-de-paille-city-977wmmbco-offstep-5231.vercel.app"
      ]);
      if (origin && allowedOrigins.has(origin)) {
        response.setHeader("access-control-allow-origin", origin);
        response.setHeader("vary", "Origin");
        response.setHeader("access-control-allow-headers", "Authorization, Content-Type");
        response.setHeader("access-control-allow-methods", "GET, POST, PUT, OPTIONS");
      }
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        return response.end();
      }
      const url = new URL(request.url, "http://localhost");

      if (request.method === "GET" && url.pathname === "/health") {
        return sendJson(response, 200, { ok: true, service: "chapeau-de-paille" });
      }

      let actor;
      try {
        actor = await authenticateBearer(request.headers.authorization, env);
      } catch (error) {
        return sendJson(response, 503, { error: "Authentification serveur non configurée." });
      }

      if (!actor) return sendJson(response, 401, { error: "Authentification requise." });


      if (request.method === "GET" && url.pathname === "/api/me") {
        return sendJson(response, 200, { user: { id: actor.actorId, email: actor.email ?? null, role: actor.role, status: actor.status ?? "active" } });
      }


      // AI budget and identity administration is reserved to the President.
      if (request.method === "GET" && url.pathname === "/api/ai/budgets") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const database = getDatabase(env);
        const globalRows = await database.unsafe("SELECT enabled, monthly_limit_micro_usd, monthly_spent_micro_usd, monthly_reserved_micro_usd, period_start FROM ai_usage_global_budget WHERE singleton=true");
        const agents = await database.unsafe(`
          SELECT a.id, a.name, a.role, a.status,
            b.enabled AS budget_enabled, b.monthly_limit_micro_usd,
            b.monthly_spent_micro_usd, b.monthly_reserved_micro_usd,
            b.allowed_models, i.auth_user_id, i.status AS identity_status,
            COALESCE((SELECT json_agg(json_build_object('provider',mb.provider,'model',mb.model,'enabled',mb.enabled,'monthly_limit_micro_usd',mb.monthly_limit_micro_usd,'monthly_spent_micro_usd',mb.monthly_spent_micro_usd,'monthly_reserved_micro_usd',mb.monthly_reserved_micro_usd) ORDER BY mb.provider,mb.model) FROM ai_usage_agent_model_budgets mb WHERE mb.agent_id=a.id),'[]'::json) AS model_budgets,
            EXISTS(SELECT 1 FROM agent_service_credentials sc WHERE sc.agent_id=a.id AND sc.revoked_at IS NULL AND (sc.expires_at IS NULL OR sc.expires_at>now())) AS service_credential_active
          FROM agents a
          LEFT JOIN ai_usage_agent_budgets b ON b.agent_id=a.id
          LEFT JOIN agent_runtime_identities i ON i.agent_id=a.id
          WHERE a.status='active'
          ORDER BY a.name
        `);
        const modelRows = await database.unsafe("SELECT m.provider,m.model FROM ai_model_catalog m JOIN ai_provider_configs p ON p.provider=m.provider WHERE m.enabled=true AND m.budget_enabled=true AND p.enabled=true AND p.budget_enabled=true ORDER BY m.provider,m.model");
        const models = modelRows.map(row => row.provider + "/" + row.model);
        return sendJson(response, 200, { global: globalRows[0] ?? null, agents, models });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/budgets/global") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const budget = validateGlobalAiBudget(await readJsonBody(request));
        const database = getDatabase(env);
        const rows = await database.unsafe(`
          INSERT INTO ai_usage_global_budget(singleton,enabled,monthly_limit_micro_usd)
          VALUES(true,$1,$2)
          ON CONFLICT(singleton) DO UPDATE SET enabled=EXCLUDED.enabled,
            monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd, updated_at=now()
          RETURNING enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,period_start
        `, [budget.enabled,budget.monthlyLimitMicroUsd]);
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_budget.global.updated','ai_budget','global',$2::jsonb)", [actor.actorId, JSON.stringify(budget)]);
        return sendJson(response, 200, { global: rows[0] });
      }

      const agentBudgetMatch = url.pathname.match(/^\/api\/ai\/budgets\/agents\/([0-9a-f-]{36})$/i);
      if (request.method === "PUT" && agentBudgetMatch) {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const database = getDatabase(env);
        const modelRows = await database.unsafe("SELECT m.provider,m.model FROM ai_model_catalog m JOIN ai_provider_configs p ON p.provider=m.provider WHERE m.enabled=true AND m.budget_enabled=true AND p.enabled=true AND p.budget_enabled=true");
        const pricedModels = modelRows.flatMap(row => row.provider === "openai" ? [row.provider + "/" + row.model,row.model] : [row.provider + "/" + row.model]);
        const budget = validateAgentAiBudget(await readJsonBody(request), pricedModels);
        const globalBudget = await database.unsafe("SELECT enabled,monthly_limit_micro_usd FROM ai_usage_global_budget WHERE singleton=true");
        if (budget.enabled && globalBudget[0]?.enabled && budget.monthlyLimitMicroUsd > Number(globalBudget[0].monthly_limit_micro_usd)) {
          throw Object.assign(new Error("Le plafond de l’agent ne peut pas dépasser le plafond global."), { statusCode: 400 });
        }
        const agent = await database.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [agentBudgetMatch[1]]);
        if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
        const rows = await database.unsafe(`
          INSERT INTO ai_usage_agent_budgets(agent_id,enabled,monthly_limit_micro_usd,allowed_models)
          VALUES($1,$2,$3,$4::text[])
          ON CONFLICT(agent_id) DO UPDATE SET enabled=EXCLUDED.enabled,
            monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd,
            allowed_models=EXCLUDED.allowed_models, updated_at=now()
          RETURNING agent_id,enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,allowed_models,period_start
        `, [agentBudgetMatch[1],budget.enabled,budget.monthlyLimitMicroUsd,budget.allowedModels]);
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_budget.agent.updated','agent_ai_budget',$2,$3::jsonb)", [actor.actorId, agentBudgetMatch[1], JSON.stringify(budget)]);
        return sendJson(response, 200, { budget: rows[0] });
      }

      // Issue a one-time machine credential for an internal agent identity.
      if (request.method === "POST" && url.pathname === "/api/ai/credentials") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.agentId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.agentId)) throw Object.assign(new Error("Identifiant d'agent invalide."), { statusCode: 400 });
        const label = typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0,100) : "runtime";
        const expiresInDays = body.expiresInDays ?? 90;
        if (!Number.isSafeInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 365) throw Object.assign(new Error("La durée doit être comprise entre 1 et 365 jours."), { statusCode: 400 });
        const database = getDatabase(env);
        const agent = await database.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [body.agentId]);
        if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
        const token = "cpa_" + randomBytes(32).toString("base64url");
        const tokenHash = createHash("sha256").update(token).digest("hex");
        const rows = await database.unsafe(`
          INSERT INTO agent_service_credentials(agent_id,token_hash,token_prefix,label,created_by,expires_at)
          VALUES($1,$2,$3,$4,$5,now()+($6::int * interval '1 day'))
          RETURNING id,agent_id,label,created_at,expires_at,token_prefix
        `, [body.agentId,tokenHash,token.slice(0,12),label,actor.actorId,expiresInDays]);
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_service_credential.issued','agent_service_credential',$2,$3::jsonb)", [actor.actorId,rows[0].id,JSON.stringify({agentId:body.agentId,label,expiresInDays})]);
        return sendJson(response, 201, { credential: rows[0], token, warning: "Ce secret ne sera plus affiché. Stockez-le uniquement dans le gestionnaire de secrets du runtime de l'agent." });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/credentials/revoke") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.credentialId !== "string" || !/^[0-9a-f-]{36}$/i.test(body.credentialId)) throw Object.assign(new Error("Identifiant de credential invalide."), { statusCode: 400 });
        const database = getDatabase(env);
        const rows = await database.unsafe("UPDATE agent_service_credentials SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL RETURNING id,agent_id,revoked_at", [body.credentialId]);
        if (!rows[0]) throw Object.assign(new Error("Credential introuvable ou déjà révoqué."), { statusCode: 404 });
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_service_credential.revoked','agent_service_credential',$2,$3::jsonb)", [actor.actorId,rows[0].id,JSON.stringify({agentId:rows[0].agent_id})]);
        return sendJson(response, 200, { credential: rows[0] });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/identities") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const identity = validateAiIdentity(await readJsonBody(request));
        const database = getDatabase(env);
        const user = await database.unsafe('SELECT u.id FROM neon_auth."user" u JOIN app_user_roles r ON r.auth_user_id=u.id WHERE u.id=$1 AND r.role=$2 AND r.status=$3 LIMIT 1', [identity.authUserId,ROLE.AGENT,"active"]);
        if (!user[0]) throw Object.assign(new Error("Un compte Neon Auth actif avec le rôle Agent est requis."), { statusCode: 400 });
        const conflictingIdentity = await database.unsafe("SELECT agent_id FROM agent_runtime_identities WHERE auth_user_id=$1 AND agent_id<>$2 LIMIT 1", [identity.authUserId,identity.agentId]);
        if (conflictingIdentity[0]) throw Object.assign(new Error("Ce compte est déjà associé à un autre agent."), { statusCode: 409 });
        const agent = await database.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [identity.agentId]);
        if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
        const rows = await database.unsafe(`
          INSERT INTO agent_runtime_identities(auth_user_id,agent_id,status,assigned_by)
          VALUES($1,$2,$3,$4)
          ON CONFLICT(agent_id) DO UPDATE SET auth_user_id=EXCLUDED.auth_user_id,
            status=EXCLUDED.status, assigned_by=EXCLUDED.assigned_by, updated_at=now()
          RETURNING auth_user_id,agent_id,status,assigned_by,updated_at
        `, [identity.authUserId,identity.agentId,identity.status,actor.actorId]);
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_identity.updated','agent_runtime_identity',$2,$3::jsonb)", [actor.actorId, identity.authUserId, JSON.stringify({ agentId: identity.agentId, status: identity.status })]);
        return sendJson(response, 200, { identity: rows[0] });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/responses") {
        if (actor.role !== ROLE.AGENT || !actor.actorId || actor.status !== "active") {
          throw Object.assign(new Error("Seuls les agents authentifiés peuvent utiliser le gateway IA."), { statusCode: 403 });
        }
        const body = await readJsonBody(request);
        const requestedModel = typeof body.model === "string" && body.model.trim() ? body.model.trim() : null;
        const requestedProvider = body.provider ?? (requestedModel ? "openai" : null);
        if (Boolean(requestedProvider) !== Boolean(requestedModel)) throw Object.assign(new Error("Fournisseur et modèle doivent être indiqués ensemble."), { statusCode: 400 });
        if (!requestedProvider && !body.requestCategory) throw Object.assign(new Error("Indiquez un modèle ou une catégorie disposant d'une politique de routage."), { statusCode: 400 });
        if (requestedProvider) validateProviderId(requestedProvider);
        if (requestedModel && requestedModel.length > 160) throw Object.assign(new Error("Modèle IA invalide."), { statusCode: 400 });
        if (!(typeof body.input === "string" || Array.isArray(body.input) || (body.input && typeof body.input === "object"))) {
          throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 });
        }
        const maxOutputTokens = body.maxOutputTokens ?? 2048;
        const missionId = body.missionId ?? null;
        const database = getDatabase(env);
        let agentId = actor.identityType === "service" ? actor.actorId : null;
        if (!agentId) {
          const identities = await database.unsafe(
            "SELECT agent_id FROM agent_runtime_identities WHERE auth_user_id=$1 AND status='active' LIMIT 1",
            [actor.actorId]
          );
          agentId = identities[0]?.agent_id ?? null;
        }
        if (!agentId) {
          throw Object.assign(new Error("Aucune identité technique active n'est associée à ce compte."), { statusCode: 403 });
        }
        const result = await runAiForAgent({
          agentId, missionId, provider: requestedProvider, model: requestedModel,
          input: body.input, maxOutputTokens, requestCategory: body.requestCategory ?? null,
          env, database
        });
        return sendJson(response, 200, {
          response: { id: result.id, provider: result.provider ?? "openai", model: result.model, outputText: result.text },
          usage: result.usage
        });
      }


      // Multi-provider configuration and model evaluation are reserved to the President.
      if (request.method === "GET" && url.pathname === "/api/ai/providers") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        return sendJson(response, 200, await listAiProviderConfiguration({ database: getDatabase(env), env }));
      }

      const providerConfigMatch = url.pathname.match(/^\/api\/ai\/providers\/(openai|anthropic|xai)$/);
      if (request.method === "PUT" && providerConfigMatch) {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const provider = validateProviderId(providerConfigMatch[1]);
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean" || typeof body.budgetEnabled !== "boolean") throw Object.assign(new Error("Les champs enabled et budgetEnabled doivent être booléens."), { statusCode: 400 });
        if (!Number.isSafeInteger(body.monthlyLimitMicroUsd) || body.monthlyLimitMicroUsd < 0 || body.monthlyLimitMicroUsd > 1000000000000) throw Object.assign(new Error("Plafond fournisseur invalide en micro-USD."), { statusCode: 400 });
        if (body.enabled && (!body.budgetEnabled || body.monthlyLimitMicroUsd < 1)) throw Object.assign(new Error("Un fournisseur activé doit disposer d'un budget positif activé."), { statusCode: 400 });
        if (body.enabled) getProviderApiKey(provider, env);
        const database = getDatabase(env);
        const result = await setAiProviderEnabled({ database, provider, enabled: body.enabled, budgetEnabled:body.budgetEnabled, monthlyLimitMicroUsd:body.monthlyLimitMicroUsd, actorId: actor.actorId });
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_provider.updated','ai_provider',$2,$3::jsonb)", [actor.actorId,provider,JSON.stringify({enabled:body.enabled})]);
        return sendJson(response, 200, { provider: result });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/models") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        const provider = validateProviderId(body.provider);
        if (typeof body.model !== "string" || !body.model.trim() || body.model.length > 160) throw Object.assign(new Error("Identifiant de modèle invalide."), { statusCode: 400 });
        if (typeof body.enabled !== "boolean" || typeof body.budgetEnabled !== "boolean") throw Object.assign(new Error("Les champs enabled et budgetEnabled doivent être booléens."), { statusCode: 400 });
        if (!Number.isSafeInteger(body.monthlyLimitMicroUsd) || body.monthlyLimitMicroUsd < 0 || body.monthlyLimitMicroUsd > 1000000000000) throw Object.assign(new Error("Plafond modèle invalide en micro-USD."), { statusCode: 400 });
        if (body.enabled && (!body.budgetEnabled || body.monthlyLimitMicroUsd < 1)) throw Object.assign(new Error("Un modèle activé doit disposer d'un budget positif activé."), { statusCode: 400 });
        for (const field of ["inputRateMicroUsdPerMillion","outputRateMicroUsdPerMillion"]) {
          if (!Number.isSafeInteger(body[field]) || body[field] < 0 || body[field] > 1000000000000) throw Object.assign(new Error("Tarification " + field + " invalide; utilisez un entier en micro-USD par million de tokens."), { statusCode: 400 });
        }
        const pricingVersion = typeof body.pricingVersion === "string" && body.pricingVersion.trim() ? body.pricingVersion.trim().slice(0,80) : "1";
        const database = getDatabase(env);
        const result = await upsertAiModel({
          database,provider,model:body.model.trim(),enabled:body.enabled,budgetEnabled:body.budgetEnabled,monthlyLimitMicroUsd:body.monthlyLimitMicroUsd,
          inputRateMicroUsdPerMillion:body.inputRateMicroUsdPerMillion,
          outputRateMicroUsdPerMillion:body.outputRateMicroUsdPerMillion,
          pricingVersion,actorId:actor.actorId
        });
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_model_catalog.updated','ai_model',$2,$3::jsonb)", [actor.actorId,provider + "/" + body.model.trim(),JSON.stringify({enabled:body.enabled,pricingVersion})]);
        return sendJson(response, 200, { model: result });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/budgets/agent-models") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        const provider = validateProviderId(body.provider);
        if (typeof body.agentId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.agentId)) throw Object.assign(new Error("Identifiant d'agent invalide."), { statusCode: 400 });
        if (typeof body.model !== "string" || !body.model.trim() || body.model.length > 160) throw Object.assign(new Error("Identifiant de modèle invalide."), { statusCode: 400 });
        if (typeof body.enabled !== "boolean") throw Object.assign(new Error("Le champ enabled doit être booléen."), { statusCode: 400 });
        if (!Number.isSafeInteger(body.monthlyLimitMicroUsd) || body.monthlyLimitMicroUsd < 0 || body.monthlyLimitMicroUsd > 1000000000000 || (body.enabled && body.monthlyLimitMicroUsd < 1)) throw Object.assign(new Error("Plafond individuel modèle invalide."), { statusCode: 400 });
        const database = getDatabase(env);
        const agent = await database.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1",[body.agentId]);
        if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
        const saved = await setAiAgentModelBudget({database,agentId:body.agentId,provider,model:body.model.trim(),enabled:body.enabled,monthlyLimitMicroUsd:body.monthlyLimitMicroUsd,actorId:actor.actorId});
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_agent_model_budget.updated','agent_ai_model_budget',$2,$3::jsonb)",[actor.actorId,body.agentId,JSON.stringify({provider,model:body.model.trim(),enabled:body.enabled,monthlyLimitMicroUsd:body.monthlyLimitMicroUsd})]);
        return sendJson(response,200,{budget:saved});
      }

      if (request.method === "GET" && url.pathname === "/api/ai/routing-policies") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        return sendJson(response,200,{policies:await listAiRoutingPolicies({database:getDatabase(env)})});
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/routing-policies") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.missionCategory !== "string" || !body.missionCategory.trim() || body.missionCategory.length > 120) throw Object.assign(new Error("Catégorie de mission invalide."), { statusCode: 400 });
        if (!["fixed","lowest_cost","best_quality","best_value","balanced"].includes(body.strategy)) throw Object.assign(new Error("Stratégie de routage invalide."), { statusCode: 400 });
        if (typeof body.enabled !== "boolean" || typeof body.failoverEnabled !== "boolean") throw Object.assign(new Error("Les champs enabled et failoverEnabled doivent être booléens."), { statusCode: 400 });
        if (!Number.isSafeInteger(body.minEvaluationSamples) || body.minEvaluationSamples < 1 || body.minEvaluationSamples > 10000) throw Object.assign(new Error("Seuil d'échantillons invalide."), { statusCode: 400 });
        if (body.primaryModel !== undefined && body.primaryModel !== null && typeof body.primaryModel !== "string") throw Object.assign(new Error("Modèle principal invalide."), { statusCode: 400 });
        if (body.fallbackModel !== undefined && body.fallbackModel !== null && typeof body.fallbackModel !== "string") throw Object.assign(new Error("Modèle de secours invalide."), { statusCode: 400 });
        const primaryProvider = body.primaryProvider ? validateProviderId(body.primaryProvider) : null;
        const primaryModel = body.primaryModel ? body.primaryModel.trim() : null;
        const fallbackProvider = body.fallbackProvider ? validateProviderId(body.fallbackProvider) : null;
        const fallbackModel = body.fallbackModel ? body.fallbackModel.trim() : null;
        if (Boolean(primaryProvider) !== Boolean(primaryModel) || Boolean(fallbackProvider) !== Boolean(fallbackModel)) throw Object.assign(new Error("Fournisseur et modèle doivent être renseignés ensemble."), { statusCode: 400 });
        if (body.strategy === "fixed" && !primaryProvider) throw Object.assign(new Error("La stratégie fixe exige un modèle principal."), { statusCode: 400 });
        if (body.failoverEnabled && !fallbackProvider) throw Object.assign(new Error("Le failover exige un modèle de secours."), { statusCode: 400 });
        if (primaryModel && primaryModel.length > 160 || fallbackModel && fallbackModel.length > 160) throw Object.assign(new Error("Identifiant de modèle trop long."), { statusCode: 400 });
        const database = getDatabase(env);
        for (const pair of [[primaryProvider,primaryModel],[fallbackProvider,fallbackModel]]) {
          if (!pair[0]) continue;
          const rows = await database.unsafe("SELECT p.enabled AS provider_enabled,p.budget_enabled AS provider_budget_enabled,m.enabled AS model_enabled,m.budget_enabled AS model_budget_enabled FROM ai_provider_configs p JOIN ai_model_catalog m ON m.provider=p.provider WHERE p.provider=$1 AND m.model=$2 LIMIT 1",pair);
          const row=rows[0];
          if (!row) throw Object.assign(new Error("Un modèle de la politique n'existe pas dans le catalogue."), { statusCode: 400 });
          if (body.enabled && (!row.provider_enabled || !row.provider_budget_enabled || !row.model_enabled || !row.model_budget_enabled)) throw Object.assign(new Error("Une politique activée doit référencer des fournisseurs et modèles activés avec leurs budgets."), { statusCode: 400 });
          if (body.enabled) getProviderApiKey(pair[0],env);
        }
        const policy = {
          missionCategory:body.missionCategory.trim().toLowerCase(),strategy:body.strategy,
          primaryProvider,primaryModel,fallbackProvider,fallbackModel,
          failoverEnabled:body.failoverEnabled,minEvaluationSamples:body.minEvaluationSamples,
          enabled:body.enabled,updatedBy:actor.actorId
        };
        const saved=await upsertAiRoutingPolicy({database,policy});
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_routing_policy.updated','ai_routing_policy',$2,$3::jsonb)",[actor.actorId,policy.missionCategory,JSON.stringify({strategy:policy.strategy,enabled:policy.enabled,failoverEnabled:policy.failoverEnabled,primary:primaryProvider&&primaryProvider+'/'+primaryModel,fallback:fallbackProvider&&fallbackProvider+'/'+fallbackModel})]);
        return sendJson(response,200,{policy:saved});
      }

      if (request.method === "GET" && url.pathname === "/api/ai/lab/overview") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const params = Object.fromEntries(url.searchParams.entries());
        if (params.agentId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(params.agentId)) throw Object.assign(new Error("Identifiant d'agent invalide."), { statusCode: 400 });
        if (params.currency && !["USD","EUR","XOF"].includes(params.currency)) throw Object.assign(new Error("Devise invalide."), { statusCode: 400 });
        const range = validateLabDateRange({ period:params.period ?? (params.from || params.to ? "custom" : "30"), from:params.from, to:params.to });
        const overview = await getAiLabOverview({ database:getDatabase(env),range,filters:{provider:params.provider,model:params.model,agentId:params.agentId,category:params.category,complexity:params.complexity,currency:params.currency} });
        return sendJson(response, 200, { overview });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/lab/evaluations") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Seul un Président actif peut valider une évaluation."), { statusCode: 403 });
        const evaluation = validateEvaluation(await readJsonBody(request), actor.actorId);
        const database = getDatabase(env);
        const saved = await saveAiEvaluation({ database,evaluation });
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_model.evaluated','ai_model_evaluation',$2,$3::jsonb)", [actor.actorId,saved.id,JSON.stringify({provider:evaluation.provider,model:evaluation.model,missionId:evaluation.missionId,qualityScore:evaluation.qualityScore,completionStatus:evaluation.completionStatus})]);
        return sendJson(response, 201, { evaluation:saved });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/lab/decisions") {
        if (![ROLE.AGENT,ROLE.PRESIDENT].includes(actor.role) || actor.status !== "active") throw Object.assign(new Error("Un agent ou le Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        let proposalActor = actor;
        let proposalBody = body;
        if (actor.role === ROLE.AGENT) {
          const database = getDatabase(env);
          let agentId = actor.identityType === "service" ? actor.actorId : null;
          if (!agentId) {
            const rows = await database.unsafe("SELECT agent_id FROM agent_runtime_identities WHERE auth_user_id=$1 AND status='active' LIMIT 1",[actor.actorId]);
            agentId = rows[0]?.agent_id ?? null;
          }
          if (!agentId) throw Object.assign(new Error("Aucune identité technique active n'est associée à cet agent."), { statusCode: 403 });
          proposalActor = { ...actor, identityType:"service", actorId:agentId };
          proposalBody = { ...body, proposedByAgentId:agentId };
        }
        const decision = validateDecisionProposal(proposalBody,proposalActor);
        const database = getDatabase(env);
        const saved = await createAiDecisionTrace({database,decision});
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES($1,$2,'ai_model_decision.proposed','ai_decision_trace',$3,$4::jsonb)", [actor.role===ROLE.PRESIDENT?"president":"agent",actor.actorId,saved.id,JSON.stringify({provider:decision.provider,model:decision.model,missionId:decision.missionId,riskLevel:decision.riskLevel,approvalRequired:decision.approvalRequired})]);
        return sendJson(response, 201, { decision:saved });
      }

      const aiDecisionOutcomeMatch = url.pathname.match(/^\/api\/ai\/lab\/decisions\/([0-9a-f-]{36})\/outcome$/i);
      if (request.method === "PUT" && aiDecisionOutcomeMatch) {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Seul un Président actif peut valider l'issue d'une décision."), { statusCode: 403 });
        const database = getDatabase(env);
        const currentRows = await database.unsafe("SELECT * FROM ai_decision_traces WHERE id=$1 LIMIT 1",[aiDecisionOutcomeMatch[1]]);
        const update = validateDecisionOutcome(currentRows[0],await readJsonBody(request),actor);
        const saved = await updateAiDecisionOutcome({database,id:aiDecisionOutcomeMatch[1],update});
        return sendJson(response, 200, { decision:saved });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/lab/attributions") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Seul un Président actif peut valider une attribution financière."), { statusCode: 403 });
        const attribution = validateAttribution(await readJsonBody(request),actor);
        const database = getDatabase(env);
        const saved = await saveAiAttribution({database,attribution});
        await database.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_model.attribution_updated','ai_model_mission_attribution',$2,$3::jsonb)", [actor.actorId,saved.id,JSON.stringify({missionId:attribution.missionId,provider:attribution.provider,model:attribution.model,type:attribution.attributionType,share:attribution.allocationShare,status:attribution.status})]);
        return sendJson(response, 201, { attribution:saved });
      }

      if (request.method === "GET" && url.pathname === "/api/users") {
        requirePermission(actor, ACTION.MANAGE_USERS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const users = await sql.unsafe('SELECT u.id, u.name, u.email, u."emailVerified" AS email_verified, r.role, COALESCE(r.status, \'unassigned\') AS status FROM neon_auth."user" u LEFT JOIN app_user_roles r ON r.auth_user_id=u.id ORDER BY u."createdAt" DESC');
        return sendJson(response, 200, { users });
      }

      const roleAssignmentPath = url.pathname.split("/");
      const roleAssignmentId = roleAssignmentPath.length === 5 && roleAssignmentPath[1] === "api" && roleAssignmentPath[2] === "users" && /^[0-9a-f-]{36}$/i.test(roleAssignmentPath[3]) && roleAssignmentPath[4] === "role" ? roleAssignmentPath[3] : null;
      if (request.method === "PUT" && roleAssignmentId) {
        requirePermission(actor, ACTION.MANAGE_USERS);
        if (roleAssignmentId === actor.actorId) throw Object.assign(new Error("Le Président ne peut pas modifier son propre rôle ici."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (!Object.values(ROLE).includes(body.role) || body.role === ROLE.PRESIDENT || body.role === ROLE.ADMIN) throw Object.assign(new Error("Rôle invalide ou réservé à une attribution technique contrôlée."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const target = await sql.unsafe('SELECT id, email FROM neon_auth."user" WHERE id=$1 LIMIT 1', [roleAssignmentId]);
        if (!target[0]) throw Object.assign(new Error("Compte Neon Auth introuvable."), { statusCode: 404 });
        const rows = await sql.unsafe("INSERT INTO app_user_roles (auth_user_id,email,role,status,assigned_by) VALUES ($1,$2,$3,'active',$4) ON CONFLICT (auth_user_id) DO UPDATE SET email=EXCLUDED.email, role=EXCLUDED.role, status='active', assigned_by=EXCLUDED.assigned_by, updated_at=now() RETURNING auth_user_id,email,role,status", [target[0].id,target[0].email,body.role,actor.actorId]);
        return sendJson(response, 200, { user: rows[0] });
      }

      if (request.method === "GET" && url.pathname === "/api/finance/overview") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getFinanceOverview();
        return sendJson(response, 200, { finance: overview });
      }

      if (request.method === "POST" && url.pathname === "/api/ai-usage") {
        requirePermission(actor, ACTION.RECORD_AI_USAGE);
        const usage = validateAiUsage(await readJsonBody(request));
        const event = await recordAiUsage({ actorId: actor.actorId, usage });
        return sendJson(response, 201, { usage: event });
      }

      if (request.method === "POST" && url.pathname === "/api/revenues") {
        requirePermission(actor, ACTION.RECORD_REVENUE);
        if (!actor.actorId) throw Object.assign(new Error("Identité de l'auteur obligatoire."), { statusCode: 403 });
        const revenue = validateRevenue(await readJsonBody(request));
        const entry = await createRevenueEntry({ actorId: actor.actorId, revenue });
        return sendJson(response, 201, { revenue: entry });
      }

      const revenuePath = url.pathname.split("/");
      const revenueConfirmId = revenuePath.length === 5 && revenuePath[1] === "api" && revenuePath[2] === "revenues" && /^[0-9a-f-]+$/i.test(revenuePath[3]) && revenuePath[4] === "confirm" ? revenuePath[3] : null;
      if (request.method === "POST" && revenueConfirmId) {
        requirePermission(actor, ACTION.CONFIRM_REVENUE);
        if (!actor.actorId) throw Object.assign(new Error("Identité du Président non configurée."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.externalReference !== "string" || body.externalReference.trim().length < 4 || body.externalReference.length > 200) throw Object.assign(new Error("La référence du paiement réellement reçu est obligatoire."), { statusCode: 400 });
        const entry = await confirmRevenueEntry({ entryId: revenueConfirmId, presidentId: actor.actorId, externalReference: body.externalReference.trim() });
        return sendJson(response, 200, { revenue: entry });
      }

      if (request.method === "GET" && url.pathname === "/api/wallet") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getWalletOverview();
        return sendJson(response, 200, { wallet: overview });
      }

      if (request.method === "POST" && url.pathname === "/api/wallet/requests") {
        requirePermission(actor, ACTION.SUBMIT_WALLET_REQUEST);
        const body = await readJsonBody(request);
        let validatedRequest;
        try {
          validatedRequest = validateWalletRequest(body);
        } catch (error) {
          error.statusCode = 400;
          throw error;
        }
        const fundingRequest = await createWalletRequest({
          actorId: actor.actorId,
          request: validatedRequest
        });
        return sendJson(response, 201, { request: fundingRequest });
      }

      const walletReviewMatch = url.pathname.match(/^\/api\/wallet\/requests\/([0-9a-f-]+)\/(approve|reject)$/i);
      if (request.method === "POST" && walletReviewMatch) {
        requirePermission(actor, ACTION.REVIEW_WALLET_REQUEST);
        const body = await readJsonBody(request);
        const fundingRequest = await reviewWalletRequest({
          requestId: walletReviewMatch[1],
          presidentId: actor.actorId,
          outcome: walletReviewMatch[2] === "approve" ? "approved" : "rejected",
          note: body.note
        });
        return sendJson(response, 200, { request: fundingRequest });
      }

      const walletExecuteMatch = url.pathname.match(/^\/api\/wallet\/requests\/([0-9a-f-]+)\/execute$/i);
      if (request.method === "POST" && walletExecuteMatch) {
        requirePermission(actor, ACTION.EXECUTE_WALLET_REQUEST);
        const body = await readJsonBody(request);
        const result = await executeWalletRequest({
          requestId: walletExecuteMatch[1],
          presidentId: actor.actorId,
          externalReference: body.externalReference
        });
        return sendJson(response, 200, result);
      }

      if (request.method === "GET" && url.pathname === "/api/decisions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const decisions = await listPendingDecisions();
        return sendJson(response, 200, { decisions });
      }

      if (request.method === "POST" && url.pathname === "/api/opportunities") {
        requirePermission(actor, ACTION.SUBMIT_DECISION_PROPOSAL);
        const body = await readJsonBody(request);
        const proposal = await submitOpportunity({
          actorRole: actor.role,
          actorId: actor.role === "president" ? null : actor.actorId,
          opportunity: body
        });
        return sendJson(response, 201, { proposal });
      }

      if (request.method === "POST" && url.pathname === "/api/briefings/daily") {
        requirePermission(actor, ACTION.GENERATE_DAILY_BRIEFING);
        const report = await buildPresidentBriefing({
          actorRole: actor.role,
          authorAgentId: actor.role === "premier_ministre" ? actor.actorId : null
        });
        return sendJson(response, 201, { report });
      }

      const decisionMatch = url.pathname.match(/^\/api\/decisions\/([0-9a-f-]+)\/(approve|reject)$/i);
      if (request.method === "POST" && decisionMatch) {
        requirePermission(actor, ACTION.DECIDE_PROPOSAL);
        const result = await resolveDecision({
          actorRole: actor.role,
          presidentId: actor.actorId,
          decisionId: decisionMatch[1],
          outcome: decisionMatch[2] === "approve" ? "approved" : "rejected",
          rationale: (await readJsonBody(request)).rationale
        });
        return sendJson(response, 200, { decision: result });
      }

      return sendJson(response, 404, { error: "Route introuvable." });
    } catch (error) {
      const status = error.statusCode ?? (error instanceof SyntaxError ? 400 : 500);
      if (status >= 500) logger.error?.("Chapeau de Paille API error:", error);
      return sendJson(response, status, {
        error: status >= 500 ? "Erreur interne du serveur." : error.message
      });
    }
  });
}

// Vercel Node.js Function entrypoint: adapt the existing Node request handler.
export default function vercelHandler(request, response) {
  return createAppServer().emit("request", request, response);
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "0.0.0.0";
  createAppServer().listen(port, host, () => {
    console.log(`Chapeau de Paille API disponible sur ${host}:${port}`);
  });
}
