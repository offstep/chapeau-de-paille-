import { createServer } from "node:http";
import * as Sentry from "@sentry/node";
import { inngestHandler } from "./inngest/handler.mjs";
import { handleCommandCenterRequest } from "./application/command-center-service.mjs";
import { processNextMissionRun, isValidMissionWorkerToken } from "./application/mission-worker-service.mjs";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { ACTION, ROLE, authorize } from "./domain/policy.mjs";
import { authenticateBearer } from "./http/auth.mjs";
import { validateGlobalAiBudget, validateAgentAiBudget, validateAiIdentity } from "./ai/budget-admin.mjs";
import { validateReconciliationId, validateReconciliationList, validateReconciliationRelease, validateReconciliationSettlement } from "./ai/reconciliation.mjs";
import { recoverStaleInferenceRequests, validateIdempotencyRecoveryList } from "./ai/idempotency-recovery.mjs";
import { getDatabase } from "./infrastructure/database.mjs";
import {
  buildPresidentBriefing,
  resolveDecision,
  submitOpportunity
} from "./application/prime-minister-service.mjs";
import { listPendingDecisions } from "./repositories/decision-repository.mjs";
import { getFinanceOverview, recordAiUsage, createRevenueEntry, confirmRevenueEntry } from "./repositories/finance-repository.mjs";
import { validateWalletRequest } from "./domain/wallet.mjs";
import { normalizeProviderTokenUsage, validateSkillUsage } from "./domain/skill-usage.mjs";
import { getSkillUsageOverview, recordSkillUsage } from "./repositories/skill-usage-repository.mjs";
import { registerBuiltInIntegrationAdapters } from "./integrations/provider-adapters.mjs";
import { handleApinexPaidModelAuthorizationRequest } from "./http/apinex-paid-model-authorization-routes.mjs";
import { evaluateApinexModelAccess } from "./domain/apinex-model-policy.mjs";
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

function getPricedAgentModels(env) {
  const models = new Set();
  if (typeof env.DIRECT_AI_MODEL_PRICING_JSON === "string" && env.DIRECT_AI_MODEL_PRICING_JSON) {
    try {
      const pricing = JSON.parse(env.DIRECT_AI_MODEL_PRICING_JSON);
      if (pricing && typeof pricing === "object" && !Array.isArray(pricing)) {
        for (const [key, rates] of Object.entries(pricing)) {
          if (!key.startsWith("apinex:") || key.length > 260) continue;
          const model = key.slice("apinex:".length);
          if (!model || !rates || typeof rates !== "object" || Array.isArray(rates)) continue;
          const input = rates.inputRateMicroUsdPerMillion;
          const output = rates.outputRateMicroUsdPerMillion;
          if (Number.isSafeInteger(input) && input >= 0 && Number.isSafeInteger(output) && output >= 0 && (input > 0 || output > 0)) {
            models.add(key);
          }
        }
      }
    } catch { /* malformed optional provider pricing is excluded from the model allow-list */ }
  }
  return [...models].sort();
}

export function parseOpenAiPricing(env) {
  if (typeof env.OPENAI_MODEL_PRICING_JSON !== "string" || !env.OPENAI_MODEL_PRICING_JSON) {
    throw Object.assign(new Error("Tarification des modèles IA non configurée."), { statusCode: 503 });
  }
  try {
    const pricing = JSON.parse(env.OPENAI_MODEL_PRICING_JSON);
    if (!pricing || typeof pricing !== "object" || Array.isArray(pricing) || Object.keys(pricing).length === 0) throw new Error("invalid");
    for (const [model, rates] of Object.entries(pricing)) {
      if (!model.trim() || model.length > 160 || !rates || typeof rates !== "object" || Array.isArray(rates)) throw new Error("invalid");
      const { inputRateMicroUsdPerMillion, outputRateMicroUsdPerMillion } = rates;
      if (!Number.isSafeInteger(inputRateMicroUsdPerMillion) || inputRateMicroUsdPerMillion < 0 ||
          !Number.isSafeInteger(outputRateMicroUsdPerMillion) || outputRateMicroUsdPerMillion < 0 ||
          (inputRateMicroUsdPerMillion === 0 && outputRateMicroUsdPerMillion === 0)) throw new Error("invalid");
    }
    return pricing;
  } catch {
    throw Object.assign(new Error("Configuration de tarification IA invalide : chaque modèle doit avoir des tarifs entiers non négatifs, dont au moins un strictement positif."), { statusCode: 503 });
  }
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

registerBuiltInIntegrationAdapters();

if (process.env.SENTRY_DSN && !Sentry.getClient()) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV ?? "production",
    sendDefaultPii: false
  });
}

export function createAppServer({ env = process.env, logger = console, databaseFactory = getDatabase } = {}) {
  return createServer(async (request, response) => {
    try {
      const origin = request.headers.origin;
      const allowedOrigins = new Set([
        "https://chapeau-de-paille-city.vercel.app",
        "https://chapeau-de-paille-city-4wybvwrk1-offstep-5231.vercel.app",
        "https://chapeau-de-paille-city-977wmmbco-offstep-5231.vercel.app",
        "https://offstep.github.io",
        "https://chapeau-de-paille-dashboard.vercel.app",
        "https://chapeau-de-paille.vercel.app"
      ]);
      if (origin && allowedOrigins.has(origin)) {
        response.setHeader("access-control-allow-origin", origin);
        response.setHeader("vary", "Origin");
        response.setHeader("access-control-allow-headers", "Authorization, Content-Type, Idempotency-Key");
        response.setHeader("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
      }
      if (request.method === "OPTIONS") {
        response.writeHead(204);
        return response.end();
      }
      const url = new URL(request.url, "http://localhost");

      if (url.pathname === "/api/inngest") {
        return inngestHandler(request, response);
      }

      if (request.method === "POST" && url.pathname === "/api/cron/pinterest-scheduled-pins") {
        const configured = String(env.PINTEREST_SCHEDULER_TOKEN || "");
        const supplied = String(request.headers.authorization || "").replace(/^Bearer\\s+/i, "");
        const a = Buffer.from(configured), b = Buffer.from(supplied);
        if (!configured || a.length !== b.length || !timingSafeEqual(a, b)) {
          return sendJson(response, 401, { error: "Authentification du planificateur invalide." });
        }
        const { processDuePinterestPins } = await import("./application/social-oauth-service.mjs");
        const result = await processDuePinterestPins({ env, databaseFactory });
        return sendJson(response, 200, { ok: true, ...result });
      }



      if (request.method === "POST" && url.pathname === "/api/cron/orchestration-worker") {
        const configured = String(env.ORCHESTRATION_WORKER_TOKEN || "");
        const authorization = String(request.headers.authorization || "");
        const supplied = authorization.toLowerCase().startsWith("bearer ") ? authorization.slice(7).trim() : "";
        if (!isValidMissionWorkerToken(configured, supplied)) {
          return sendJson(response, 401, { error: "Authentification du worker invalide." });
        }
        const result = await processNextMissionRun({
          database: databaseFactory(env),
          env,
          workerId: randomUUID()
        });
        return sendJson(response, 200, { ok: true, ...result });
      }

      if (request.method === "GET" && url.pathname === "/health") {
        return sendJson(response, 200, { ok: true, service: "chapeau-de-paille" });
      }

      if (request.method === "GET" && /^\/api\/social\/oauth\/(instagram|facebook|tiktok|youtube|linkedin|pinterest)\/callback$/.test(url.pathname)) {
        const { handleSocialOAuthRequest } = await import("./application/social-oauth-service.mjs");
        await handleSocialOAuthRequest({ request, response, url, actor: null, env, databaseFactory });
        return;
      }

      let actor;
      try {
        actor = await authenticateBearer(request.headers.authorization, env, { getDatabase: databaseFactory });
      } catch (error) {
        return sendJson(response, 503, { error: "Authentification serveur non configurée." });
      }

      if (!actor) return sendJson(response, 401, { error: "Authentification requise." });

      const apinexAuthorizationResponse = await handleApinexPaidModelAuthorizationRequest({
        method: request.method,
        pathname: url.pathname,
        actor,
        database: url.pathname === "/api/admin/apinex-paid-model-authorization" ? databaseFactory(env) : null,
        readBody: () => readJsonBody(request)
      });
      if (apinexAuthorizationResponse) {
        return sendJson(response, apinexAuthorizationResponse.status, apinexAuthorizationResponse.payload);
      }

      const { handleSocialOAuthRequest } = await import("./application/social-oauth-service.mjs");
      const socialHandled = await handleSocialOAuthRequest({ request, response, url, actor, env, databaseFactory, readBody: () => readJsonBody(request) });
      if (socialHandled) return;


      const commandCenterResponse = await handleCommandCenterRequest({ method: request.method, pathname: url.pathname, actor, env, readBody: () => readJsonBody(request) });
      if (commandCenterResponse) return sendJson(response, commandCenterResponse.status, commandCenterResponse.payload);

      if (request.method === "GET" && url.pathname === "/api/me") {
        return sendJson(response, 200, { user: { id: actor.actorId, email: actor.email ?? null, role: actor.role, status: actor.status ?? "active" } });
      }

// API pricing is opt-in and can only be toggled by the President.
      if (request.method === "GET" && url.pathname === "/api/admin/api-pricing") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const database = getDatabase(env);
        const rows = await database.unsafe("SELECT enabled, updated_at FROM api_pricing_settings WHERE singleton=true LIMIT 1");
        return sendJson(response, 200, { enabled: rows[0]?.enabled === true, updatedAt: rows[0]?.updated_at ?? null });
      }
      if (request.method === "PUT" && url.pathname === "/api/admin/api-pricing") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") throw Object.assign(new Error("Le statut doit être activé ou désactivé."), { statusCode: 400 });
        const database = getDatabase(env);
        const saved = await database.begin(async transaction => {
          const rows = await transaction.unsafe("INSERT INTO api_pricing_settings(singleton,enabled,updated_by) VALUES(true,$1,$2) ON CONFLICT(singleton) DO UPDATE SET enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now() RETURNING enabled,updated_at", [body.enabled, actor.actorId]);
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'api_pricing.toggled','api_pricing','global',$2::jsonb)", [actor.actorId, JSON.stringify({ enabled: body.enabled })]);
          return rows[0];
        });
        return sendJson(response, 200, { enabled: saved.enabled === true, updatedAt: saved.updated_at });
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
            EXISTS(SELECT 1 FROM agent_service_credentials sc WHERE sc.agent_id=a.id AND sc.revoked_at IS NULL AND sc.expires_at>now()) AS service_credential_active
          FROM agents a
          LEFT JOIN ai_usage_agent_budgets b ON b.agent_id=a.id
          LEFT JOIN agent_runtime_identities i ON i.agent_id=a.id
          WHERE a.status='active'
          ORDER BY a.name
        `);
        const models = getPricedAgentModels(env);
        return sendJson(response, 200, { global: globalRows[0] ?? null, agents, models });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/budgets/global") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const budget = validateGlobalAiBudget(await readJsonBody(request));
        const database = getDatabase(env);
        const global = await database.begin(async transaction => {
          const rows = await transaction.unsafe(`
            INSERT INTO ai_usage_global_budget(singleton,enabled,monthly_limit_micro_usd)
            VALUES(true,$1,$2)
            ON CONFLICT(singleton) DO UPDATE SET enabled=EXCLUDED.enabled,
              monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd, updated_at=now()
            RETURNING enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,period_start
          `, [budget.enabled,budget.monthlyLimitMicroUsd]);
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_budget.global.updated','ai_budget','global',$2::jsonb)", [actor.actorId, JSON.stringify(budget)]);
          return rows[0];
        });
        return sendJson(response, 200, { global });
      }

      const agentBudgetMatch = url.pathname.match(/^\/api\/ai\/budgets\/agents\/([0-9a-f-]{36})$/i);
      if (request.method === "PUT" && agentBudgetMatch) {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const budget = validateAgentAiBudget(await readJsonBody(request), getPricedAgentModels(env));
        const database = getDatabase(env);
        const savedBudget = await database.begin(async transaction => {
          const globalBudget = await transaction.unsafe("SELECT enabled,monthly_limit_micro_usd FROM ai_usage_global_budget WHERE singleton=true FOR UPDATE");
          if (budget.enabled && globalBudget[0]?.enabled && Number(globalBudget[0].monthly_limit_micro_usd) > 0 && budget.monthlyLimitMicroUsd > Number(globalBudget[0].monthly_limit_micro_usd)) {
            throw Object.assign(new Error("Le plafond de l’agent ne peut pas dépasser le plafond global."), { statusCode: 400 });
          }
          const agent = await transaction.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [agentBudgetMatch[1]]);
          if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
          const rows = await transaction.unsafe(`
            INSERT INTO ai_usage_agent_budgets(agent_id,enabled,monthly_limit_micro_usd,allowed_models)
            VALUES($1,$2,$3,$4::text[])
            ON CONFLICT(agent_id) DO UPDATE SET enabled=EXCLUDED.enabled,
              monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd,
              allowed_models=EXCLUDED.allowed_models, updated_at=now()
            RETURNING agent_id,enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,allowed_models,period_start
          `, [agentBudgetMatch[1],budget.enabled,budget.monthlyLimitMicroUsd,budget.allowedModels]);
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_budget.agent.updated','agent_ai_budget',$2,$3::jsonb)", [actor.actorId, agentBudgetMatch[1], JSON.stringify(budget)]);
          return rows[0];
        });
        return sendJson(response, 200, { budget: savedBudget });
      }

      // Stale inference recovery is an explicit President-only action.
      if (request.method === "GET" && url.pathname === "/api/ai/idempotency/recovery") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const { olderThanMinutes, limit } = validateIdempotencyRecoveryList(url);
        const database = databaseFactory(env);
        const requests = await database.unsafe(`
          SELECT i.id,i.agent_id,a.name AS agent_name,i.reservation_id,i.status,
            i.error_code,i.created_at,i.updated_at,
            floor(extract(epoch FROM (now()-i.updated_at))/60)::bigint AS age_minutes,
            CASE
              WHEN i.status='ambiguous' THEN 'quarantined_requires_operator_review'
              WHEN i.reservation_id IS NULL THEN 'safe_to_mark_failed_no_provider_dispatch'
              ELSE 'ambiguous_requires_reservation_reconciliation'
            END AS recovery_class
          FROM ai_inference_idempotency i
          JOIN agents a ON a.id=i.agent_id
          WHERE i.status='ambiguous'
             OR (i.status='processing' AND i.updated_at <= now()-($1::int * interval '1 minute'))
          ORDER BY i.updated_at ASC,i.id ASC
          LIMIT $2::int
        `, [olderThanMinutes,limit]);
        return sendJson(response, 200, {
          requests, filters: { olderThanMinutes, limit },
          automaticRecovery: false, automaticProviderRetry: false, automaticBudgetRelease: false
        });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/idempotency/recovery") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const { olderThanMinutes, limit } = validateIdempotencyRecoveryList(url);
        const database = databaseFactory(env);
        const recovered = await recoverStaleInferenceRequests(database,{olderThanMinutes,limit,presidentId:actor.actorId});
        return sendJson(response, 200, {
          recovered, count: recovered.length,
          automaticProviderRetry: false, automaticBudgetRelease: false
        });
      }

      // AI usage reconciliation is a President-only, evidence-backed operation.
      if (request.method === "GET" && url.pathname === "/api/ai/reconciliation") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const { olderThanMinutes, limit } = validateReconciliationList(url);
        const database = databaseFactory(env);
        const reservations = await database.unsafe(`
          SELECT r.id,r.agent_id,a.name AS agent_name,r.mission_id,r.model,
            r.estimated_cost_micro_usd,r.provider_request_id,r.created_at,
            floor(extract(epoch FROM (now()-r.created_at))/60)::bigint AS age_minutes
          FROM ai_usage_reservations r
          JOIN agents a ON a.id=r.agent_id
          WHERE r.status='reserved'
            AND r.created_at <= now()-($1::int * interval '1 minute')
          ORDER BY r.created_at ASC
          LIMIT $2::int
        `, [olderThanMinutes, limit]);
        return sendJson(response, 200, { reservations, filters: { olderThanMinutes, limit }, automaticResolution: false });
      }

      const reconciliationMatch = url.pathname.match(/^\/api\/ai\/reconciliation\/([0-9a-f-]{36})\/(settle|release)$/i);
      if (request.method === "POST" && reconciliationMatch) {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const reservationId = validateReconciliationId(reconciliationMatch[1]);
        const operation = reconciliationMatch[2].toLowerCase();
        const body = await readJsonBody(request);
        const settlementInput = operation === "settle" ? validateReconciliationSettlement(body) : null;
        const releaseInput = operation === "release" ? validateReconciliationRelease(body) : null;
        const database = databaseFactory(env);
        const result = await database.begin(async transaction => {
          const rows = await transaction.unsafe(`
            SELECT id,agent_id,mission_id,model,estimated_cost_micro_usd,provider_request_id,status
            FROM ai_usage_reservations WHERE id=$1 FOR UPDATE
          `, [reservationId]);
          const reservation = rows[0];
          if (!reservation) throw Object.assign(new Error("Réservation introuvable."), { statusCode: 404 });
          if (reservation.status !== "reserved") throw Object.assign(new Error("Cette réservation n'est plus ouverte ; aucune seconde résolution n'est autorisée."), { statusCode: 409 });

          if (operation === "settle") {
            const settlement = settlementInput;
            await transaction.unsafe(
              "SELECT public.settle_ai_usage_reservation($1::uuid,$2::bigint,$3::bigint,$4::bigint,$5::bigint,$6::text)",
              [reservationId,settlement.inputTokens,settlement.outputTokens,settlement.inputCostMicroUsd,settlement.outputCostMicroUsd,settlement.providerRequestId]
            );
            const resolution = await transaction.unsafe(`
              UPDATE ai_usage_reservations
              SET resolution_type='settled_from_provider_usage',resolution_evidence=$2,
                  resolved_by=$3,resolution_recorded_at=now()
              WHERE id=$1 RETURNING id,status,actual_cost_micro_usd,provider_request_id,settled_at
            `, [reservationId,settlement.evidence,actor.actorId]);
            await transaction.unsafe(`
              INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
              VALUES('president',$1,'ai_usage.reservation.reconciled_settled','ai_usage_reservation',$2,$3::jsonb,$4::jsonb,$5::jsonb)
            `, [actor.actorId,reservationId,JSON.stringify({status:"reserved",estimatedCostMicroUsd:reservation.estimated_cost_micro_usd}),JSON.stringify({status:"settled",actualCostMicroUsd:resolution[0].actual_cost_micro_usd,providerRequestId:settlement.providerRequestId}),JSON.stringify({evidence:settlement.evidence,inputTokens:settlement.inputTokens,outputTokens:settlement.outputTokens})]);
            return { reservation: resolution[0], resolution: "settled" };
          }

          const release = releaseInput;
          await transaction.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]);
          const resolution = await transaction.unsafe(`
            UPDATE ai_usage_reservations
            SET resolution_type='released_after_no_charge_verification',resolution_evidence=$2,
                resolved_by=$3,resolution_recorded_at=now()
            WHERE id=$1 RETURNING id,status,estimated_cost_micro_usd,settled_at
          `, [reservationId,release.evidence,actor.actorId]);
          await transaction.unsafe(`
            INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,before_state,after_state,metadata)
            VALUES('president',$1,'ai_usage.reservation.reconciled_released','ai_usage_reservation',$2,$3::jsonb,$4::jsonb,$5::jsonb)
          `, [actor.actorId,reservationId,JSON.stringify({status:"reserved",estimatedCostMicroUsd:reservation.estimated_cost_micro_usd}),JSON.stringify({status:"released"}),JSON.stringify({evidenceType:release.evidenceType,evidence:release.evidence})]);
          return { reservation: resolution[0], resolution: "released" };
        });
        return sendJson(response, 200, result);
      }

      // President-only inventory: metadata only, never hashes or raw secrets.
      if (request.method === "GET" && url.pathname === "/api/ai/credentials") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const database = getDatabase(env);
        const credentials = await database.unsafe(`
          SELECT c.id,c.agent_id,a.name AS agent_name,c.label,c.token_prefix,c.created_at,c.expires_at,c.last_used_at,c.revoked_at,
            CASE WHEN c.revoked_at IS NOT NULL THEN 'revoked' WHEN c.expires_at<=now() THEN 'expired' ELSE 'active' END AS status
          FROM agent_service_credentials c JOIN agents a ON a.id=c.agent_id
          ORDER BY c.created_at DESC LIMIT 500
        `);
        return sendJson(response, 200, { credentials });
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
        const token = "cpa_" + randomBytes(32).toString("base64url");
        const tokenHash = createHash("sha256").update(token).digest("hex");
        const credential = await database.begin(async transaction => {
          const agent = await transaction.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [body.agentId]);
          if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
          const rows = await transaction.unsafe(`
            INSERT INTO agent_service_credentials(agent_id,token_hash,token_prefix,label,created_by,expires_at)
            VALUES($1,$2,$3,$4,$5,now()+($6::int * interval '1 day'))
            RETURNING id,agent_id,label,created_at,expires_at,token_prefix
          `, [body.agentId,tokenHash,token.slice(0,12),label,actor.actorId,expiresInDays]);
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_service_credential.issued','agent_service_credential',$2,$3::jsonb)", [actor.actorId,rows[0].id,JSON.stringify({agentId:body.agentId,label,expiresInDays})]);
          return rows[0];
        });
        return sendJson(response, 201, { credential, token, warning: "Ce secret ne sera plus affiché. Stockez-le uniquement dans le gestionnaire de secrets du runtime de l'agent." });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/credentials/revoke") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const body = await readJsonBody(request);
        if (typeof body.credentialId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.credentialId)) throw Object.assign(new Error("Identifiant de credential invalide."), { statusCode: 400 });
        const database = getDatabase(env);
        const credential = await database.begin(async transaction => {
          const rows = await transaction.unsafe("UPDATE agent_service_credentials SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL RETURNING id,agent_id,revoked_at", [body.credentialId]);
          if (!rows[0]) throw Object.assign(new Error("Credential introuvable ou déjà révoqué."), { statusCode: 404 });
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_service_credential.revoked','agent_service_credential',$2,$3::jsonb)", [actor.actorId,rows[0].id,JSON.stringify({agentId:rows[0].agent_id})]);
          return rows[0];
        });
        return sendJson(response, 200, { credential });
      }

      if (request.method === "PUT" && url.pathname === "/api/ai/identities") {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active") throw Object.assign(new Error("Un compte Président actif est requis."), { statusCode: 403 });
        const identity = validateAiIdentity(await readJsonBody(request));
        const database = getDatabase(env);
        const savedIdentity = await database.begin(async transaction => {
          const user = await transaction.unsafe('SELECT u.id FROM neon_auth."user" u JOIN app_user_roles r ON r.auth_user_id=u.id WHERE u.id=$1 AND r.role=$2 AND r.status=$3 LIMIT 1', [identity.authUserId,ROLE.AGENT,"active"]);
          if (!user[0]) throw Object.assign(new Error("Un compte Neon Auth actif avec le rôle Agent est requis."), { statusCode: 400 });
          const conflictingIdentity = await transaction.unsafe("SELECT agent_id FROM agent_runtime_identities WHERE auth_user_id=$1 AND agent_id<>$2 LIMIT 1", [identity.authUserId,identity.agentId]);
          if (conflictingIdentity[0]) throw Object.assign(new Error("Ce compte est déjà associé à un autre agent."), { statusCode: 409 });
          const agent = await transaction.unsafe("SELECT id FROM agents WHERE id=$1 AND status='active' LIMIT 1", [identity.agentId]);
          if (!agent[0]) throw Object.assign(new Error("Agent actif introuvable."), { statusCode: 404 });
          const rows = await transaction.unsafe(`
            INSERT INTO agent_runtime_identities(auth_user_id,agent_id,status,assigned_by)
            VALUES($1,$2,$3,$4)
            ON CONFLICT(agent_id) DO UPDATE SET auth_user_id=EXCLUDED.auth_user_id,
              status=EXCLUDED.status, assigned_by=EXCLUDED.assigned_by, updated_at=now()
            RETURNING auth_user_id,agent_id,status,assigned_by,updated_at
          `, [identity.authUserId,identity.agentId,identity.status,actor.actorId]);
          await transaction.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,'ai_identity.updated','agent_runtime_identity',$2,$3::jsonb)", [actor.actorId, identity.authUserId, JSON.stringify({ agentId: identity.agentId, status: identity.status })]);
          return rows[0];
        });
        return sendJson(response, 200, { identity: savedIdentity });
      }

      if (request.method === "POST" && url.pathname === "/api/ai/responses") {
        throw Object.assign(new Error("Ce point d'entrée fournisseur direct est désactivé par la politique APInex-only. Utilisez le runtime de mission connecté à APInex."), { statusCode: 403 });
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

      if (request.method === "GET" && url.pathname === "/api/organisation/roles") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const [roles, units] = await Promise.all([
          sql.unsafe("SELECT role, status, COUNT(*)::int AS member_count FROM app_user_roles GROUP BY role, status ORDER BY role"),
          sql.unsafe("SELECT id, name, unit_type, parent_id, status, metadata, created_at, updated_at FROM organizational_units ORDER BY unit_type, name")
        ]);
        return sendJson(response, 200, { roles, units });
      }

      if (request.method === "GET" && url.pathname === "/api/agents") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const agents = await sql.unsafe("SELECT a.id, a.name, a.role, a.unit_id, a.status, a.capabilities, a.permissions, a.created_at, a.updated_at, u.name AS unit_name FROM agents a LEFT JOIN organizational_units u ON u.id=a.unit_id ORDER BY a.created_at DESC");
        return sendJson(response, 200, { agents });
      }

      if (request.method === "GET" && url.pathname === "/api/missions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const includeDeleted = url.searchParams.get("include_deleted") === "true";
        const missions = await sql.unsafe("SELECT m.id, m.title, m.objective, m.instructions, m.status, m.priority, m.progress, m.unit_id, m.lead_agent_id, m.opportunity_id, m.decision_id, m.budget_limit, m.due_at, m.result, m.ai_provider_connection_id, m.ai_provider_id, m.ai_model, m.created_at, m.updated_at, u.name AS unit_name, a.name AS lead_agent_name, c.display_name AS ai_provider_name FROM missions m LEFT JOIN organizational_units u ON u.id=m.unit_id LEFT JOIN agents a ON a.id=m.lead_agent_id LEFT JOIN integration_connections c ON c.id=m.ai_provider_connection_id " + (includeDeleted ? "" : "WHERE m.status <> 'deleted' ") + "ORDER BY CASE m.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END, m.created_at DESC");
        return sendJson(response, 200, { missions });
      }

      if (request.method === "GET" && url.pathname === "/api/events") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const events = await sql.unsafe("SELECT id, actor_type, actor_id, action, entity_type, entity_id, before_state, after_state, metadata, occurred_at FROM audit_events ORDER BY occurred_at DESC LIMIT 200");
        return sendJson(response, 200, { events });
      }

      if (request.method === "GET" && url.pathname === "/api/reports") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const reports = await sql.unsafe("SELECT id, report_type, title, period_start, period_end, executive_summary, metrics, risks, recommendations, author_agent_id, created_at FROM reports ORDER BY created_at DESC LIMIT 100");
        return sendJson(response, 200, { reports });
      }

      if (request.method === "GET" && url.pathname === "/api/skills") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const skills = await sql.unsafe("SELECT id, name, description, category, proficiency_level, status, metadata, created_at, updated_at FROM skills ORDER BY category, name");
        return sendJson(response, 200, { skills });
      }

      const skillPath = url.pathname.split("/");
      const skillId = skillPath.length === 4 && skillPath[1] === "api" && skillPath[2] === "skills" && /^[0-9a-f-]{36}$/i.test(skillPath[3]) ? skillPath[3] : null;
      if (request.method === "PUT" && skillId) {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 120) throw Object.assign(new Error("Le nom de la compétence doit contenir entre 2 et 120 caractères."), { statusCode: 400 });
        const description = typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "";
        const category = typeof body.category === "string" ? body.category.trim().slice(0, 80) : "general";
        const proficiency = ["beginner","intermediate","advanced","expert"].includes(body.proficiency_level) ? body.proficiency_level : "intermediate";
        const status = ["draft","active","archived"].includes(body.status) ? body.status : "active";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("INSERT INTO skills (id,name,description,category,proficiency_level,status,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, category=EXCLUDED.category, proficiency_level=EXCLUDED.proficiency_level, status=EXCLUDED.status, metadata=EXCLUDED.metadata, updated_at=now() RETURNING *", [skillId,name,description,category,proficiency,status,JSON.stringify(metadata)]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'skill.saved','skill',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,rows[0].id,JSON.stringify({name,status,category})]);
          return rows[0];
        });
        return sendJson(response, 200, { skill: saved });
      }

      if (request.method === "POST" && url.pathname === "/api/companies") {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 180) throw Object.assign(new Error("Le nom de l'entreprise doit contenir entre 2 et 180 caractères."), { statusCode: 400 });
        const status = ["prospect","active","paused","closed"].includes(body.status) ? body.status : "prospect";
        const industry = typeof body.industry === "string" ? body.industry.trim().slice(0,120) : null;
        const website = typeof body.website === "string" ? body.website.trim().slice(0,500) : null;
        const contactName = typeof body.contact_name === "string" ? body.contact_name.trim().slice(0,180) : null;
        const contactEmail = typeof body.contact_email === "string" ? body.contact_email.trim().slice(0,254) : null;
        const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,5000) : "";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("INSERT INTO companies (name,industry,website,status,contact_name,contact_email,notes,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *", [name,industry,website,status,contactName,contactEmail,notes,JSON.stringify(metadata)]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'company.created','company',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,rows[0].id,JSON.stringify({name,status})]);
          return rows[0];
        });
        return sendJson(response, 201, { company: saved });
      }

      const companyPath = url.pathname.split("/");
      const companyId = companyPath.length === 4 && companyPath[1] === "api" && companyPath[2] === "companies" && /^[0-9a-f-]{36}$/i.test(companyPath[3]) ? companyPath[3] : null;
      if (request.method === "PUT" && companyId) {
        requirePermission(actor, ACTION.MANAGE_CATALOG);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim() : "";
        if (name.length < 2 || name.length > 180) throw Object.assign(new Error("Le nom de l'entreprise doit contenir entre 2 et 180 caractères."), { statusCode: 400 });
        const status = ["prospect","active","paused","closed"].includes(body.status) ? body.status : "prospect";
        const industry = typeof body.industry === "string" ? body.industry.trim().slice(0,120) : null;
        const website = typeof body.website === "string" ? body.website.trim().slice(0,500) : null;
        const contactName = typeof body.contact_name === "string" ? body.contact_name.trim().slice(0,180) : null;
        const contactEmail = typeof body.contact_email === "string" ? body.contact_email.trim().slice(0,254) : null;
        const notes = typeof body.notes === "string" ? body.notes.trim().slice(0,5000) : "";
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const saved = await sql.begin(async tx => {
          const rows = await tx.unsafe("UPDATE companies SET name=$2,industry=$3,website=$4,status=$5,contact_name=$6,contact_email=$7,notes=$8,metadata=$9::jsonb,updated_at=now() WHERE id=$1 RETURNING *", [companyId,name,industry,website,status,contactName,contactEmail,notes,JSON.stringify(metadata)]);
          if (!rows[0]) throw Object.assign(new Error("Entreprise introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'company.updated','company',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,companyId,JSON.stringify({name,status})]);
          return rows[0];
        });
        return sendJson(response, 200, { company: saved });
      }

      if (request.method === "GET" && url.pathname === "/api/companies") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const companies = await sql.unsafe("SELECT id, name, industry, website, status, contact_name, contact_email, notes, metadata, created_at, updated_at FROM companies ORDER BY name");
        return sendJson(response, 200, { companies });
      }

      if (request.method === "POST" && url.pathname === "/api/integrations/catalog") {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        const id = typeof body.id === "string" ? body.id.trim().toLowerCase() : "";
        const name = typeof body.name === "string" ? body.name.trim().slice(0,160) : "";
        const category = typeof body.category === "string" ? body.category.trim().slice(0,80) : "other";
        const authType = ["api_key","oauth","mcp","manual"].includes(body.auth_type) ? body.auth_type : null;
        const description = typeof body.description === "string" ? body.description.trim().slice(0,1000) : "";
        if (["openai","anthropic","google-gemini","mistral","deepseek","xai"].includes(id) || id.startsWith("custom-")) {
          throw Object.assign(new Error("Politique APInex-only : les fournisseurs IA directs et personnalisés ne peuvent plus être ajoutés."), { statusCode: 403 });
        }
        if (!/^[a-z0-9][a-z0-9._-]{1,100}$/.test(id)) throw Object.assign(new Error("Identifiant invalide : utilisez 2 à 101 caractères alphanumériques, points, tirets ou underscores."), { statusCode: 400 });
        if (name.length < 2 || !authType) throw Object.assign(new Error("Nom et type d'authentification valides obligatoires."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const created = await tx.unsafe("INSERT INTO integration_providers (id,name,category,auth_type,description,status) VALUES ($1,$2,$3,$4,$5,'available') ON CONFLICT (id) DO NOTHING RETURNING id,name,category,auth_type,description,status", [id,name,category,authType,description]);
          if (!created[0]) throw Object.assign(new Error("Cet identifiant fournisseur existe déjà."), { statusCode: 409 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.provider.created','integration_provider',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,id,JSON.stringify({name,category,auth_type:authType})]);
          return created[0];
        });
        return sendJson(response, 201, { integration: rows });
      }

      if (request.method === "GET" && url.pathname === "/api/integrations/catalog") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const integrations = await sql.unsafe("SELECT id, name, category, auth_type, status, description, metadata FROM integration_providers WHERE id='apinex' OR (id NOT IN ('openai','anthropic','google-gemini','mistral','deepseek','xai') AND id NOT LIKE 'custom-%') ORDER BY category, name");
        return sendJson(response, 200, { integrations });
      }

      if (request.method === "GET" && url.pathname === "/api/connections") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const connections = await sql.unsafe("SELECT c.id, c.provider_id, p.name AS provider_name, c.display_name, c.auth_type, c.status, c.scopes, c.metadata, c.last_tested_at, c.created_at, c.updated_at FROM integration_connections c JOIN integration_providers p ON p.id=c.provider_id WHERE c.provider_id='apinex' OR (c.provider_id NOT IN ('openai','anthropic','google-gemini','mistral','deepseek','xai') AND c.provider_id NOT LIKE 'custom-%') ORDER BY c.created_at DESC");
        return sendJson(response, 200, { connections });
      }

      if (request.method === "GET" && url.pathname === "/api/tools") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const tools = await sql.unsafe("SELECT t.id, t.provider_id, p.name AS provider_name, t.tool_key, t.name, t.description, t.enabled, t.input_schema, t.created_at, t.updated_at FROM integration_tools t JOIN integration_providers p ON p.id=t.provider_id WHERE t.provider_id='apinex' OR (t.provider_id NOT IN ('openai','anthropic','google-gemini','mistral','deepseek','xai') AND t.provider_id NOT LIKE 'custom-%') ORDER BY p.name, t.name");
        return sendJson(response, 200, { tools });
      }

      if (request.method === "GET" && url.pathname === "/api/permissions") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const permissions = await sql.unsafe("SELECT id, agent_id, provider_id, allowed, scopes, metadata, created_at, updated_at FROM integration_permissions ORDER BY created_at DESC");
        return sendJson(response, 200, { permissions });
      }

      if (request.method === "GET" && url.pathname === "/api/tool-grants") {
        requirePermission(actor, ACTION.VIEW_REPORTS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const grants = await sql.unsafe("SELECT g.id, g.agent_id, g.tool_id, t.tool_key, t.name AS tool_name, g.granted, g.metadata, g.created_at, g.updated_at FROM integration_grants g JOIN integration_tools t ON t.id=g.tool_id ORDER BY g.created_at DESC");
        return sendJson(response, 200, { grants });
      }

      // Integration administration: API keys are accepted only by the dedicated encrypted-vault route.
      const toolPath = url.pathname.split("/");
      const toolId = toolPath.length === 4 && toolPath[1] === "api" && toolPath[2] === "tools" && /^[0-9a-f-]{36}$/i.test(toolPath[3]) ? toolPath[3] : null;
      if (request.method === "PUT" && toolId) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.enabled !== "boolean") throw Object.assign(new Error("Le champ enabled doit être booléen."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("UPDATE integration_tools SET enabled=$2,updated_at=now() WHERE id=$1 RETURNING id,provider_id,tool_key,enabled", [toolId,body.enabled]);
          if (!result[0]) throw Object.assign(new Error("Outil introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.tool.updated','integration_tool',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,toolId,JSON.stringify({enabled:body.enabled})]);
          return result[0];
        });
        return sendJson(response, 200, { tool: rows[0] });
      }

      const permissionPath = url.pathname.split("/");
      const permissionAgent = permissionPath.length === 5 && permissionPath[1] === "api" && permissionPath[2] === "permissions" && /^[0-9a-f-]{36}$/i.test(permissionPath[3]) ? permissionPath[3] : null;
      const permissionProvider = permissionAgent ? permissionPath[4] : null;
      if (request.method === "PUT" && permissionAgent && permissionProvider) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.allowed !== "boolean") throw Object.assign(new Error("Le champ allowed doit être booléen."), { statusCode: 400 });
        const scopes = Array.isArray(body.scopes) ? body.scopes.filter(x => typeof x === "string").slice(0,100) : [];
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("INSERT INTO integration_permissions (agent_id,provider_id,allowed,scopes) VALUES ($1,$2,$3,$4) ON CONFLICT (agent_id,provider_id) DO UPDATE SET allowed=EXCLUDED.allowed,scopes=EXCLUDED.scopes,updated_at=now() RETURNING id,agent_id,provider_id,allowed,scopes", [permissionAgent,permissionProvider,body.allowed,scopes]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.permission.updated','integration_permission',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,result[0].id,JSON.stringify({agent_id:permissionAgent,provider_id:permissionProvider,allowed:body.allowed,scopes})]);
          return result[0];
        });
        return sendJson(response, 200, { permission: rows[0] });
      }

      const grantPath = url.pathname.split("/");
      const grantAgent = grantPath.length === 5 && grantPath[1] === "api" && grantPath[2] === "tool-grants" && /^[0-9a-f-]{36}$/i.test(grantPath[3]) ? grantPath[3] : null;
      const grantTool = grantAgent ? grantPath[4] : null;
      if (request.method === "PUT" && grantAgent && grantTool) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        if (typeof body.granted !== "boolean") throw Object.assign(new Error("Le champ granted doit être booléen."), { statusCode: 400 });
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("INSERT INTO integration_grants (agent_id,tool_id,granted) VALUES ($1,$2,$3) ON CONFLICT (agent_id,tool_id) DO UPDATE SET granted=EXCLUDED.granted,updated_at=now() RETURNING id,agent_id,tool_id,granted", [grantAgent,grantTool,body.granted]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.grant.updated','integration_grant',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,result[0].id,JSON.stringify({agent_id:grantAgent,tool_id:grantTool,granted:body.granted})]);
          return result[0];
        });
        return sendJson(response, 200, { grant: rows[0] });
      }

      const connectionPath = url.pathname.split("/");
      const connectionId = connectionPath.length >= 4 && connectionPath[1] === "api" && connectionPath[2] === "connections" && /^[0-9a-f-]{36}$/i.test(connectionPath[3]) ? connectionPath[3] : null;
      if (connectionId && request.method === "PUT" && connectionPath.length === 4) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        const displayName = typeof body.display_name === "string" ? body.display_name.trim().slice(0,180) : "";
        if (displayName.length < 2) throw Object.assign(new Error("Un nom d'affichage valide est obligatoire."), { statusCode: 400 });
        const scopes = Array.isArray(body.scopes) ? body.scopes.filter(x => typeof x === "string").slice(0,100) : [];
        const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.unsafe("UPDATE integration_connections SET display_name=$2,scopes=$3,metadata=$4::jsonb,updated_at=now() WHERE id=$1 RETURNING id,provider_id,display_name,status,scopes,metadata", [connectionId,displayName,scopes,JSON.stringify(metadata)]);
        if (!rows[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
        return sendJson(response, 200, { connection: rows[0] });
      }
      if (connectionId && request.method === "POST" && connectionPath.length === 5 && ["disconnect","revoke"].includes(connectionPath[4])) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const nextStatus = connectionPath[4] === "revoke" ? "revoked" : "disconnected";
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.begin(async tx => {
          const result = await tx.unsafe("UPDATE integration_connections SET status=$2,secret_ref=NULL,updated_at=now() WHERE id=$1 RETURNING id,provider_id,status", [connectionId,nextStatus]);
          if (!result[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,$3,'integration_connection',$4,$5::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,"integration.connection."+nextStatus,connectionId,JSON.stringify({status:nextStatus})]);
          return result[0];
        });
        return sendJson(response, 200, { connection: rows[0], message: nextStatus === "revoked" ? "Accès révoqué." : "Connexion désactivée." });
      }
      if (connectionId && request.method === "POST" && connectionPath.length === 5 && ["test","refresh"].includes(connectionPath[4])) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        if (connectionPath[4] === "test") {
          const { enforceIntegrationRateLimit } = await import("./security/integration-rate-limit.mjs");
          await enforceIntegrationRateLimit(sql, { actorId: actor.actorId, connectionId, action: "test" });
        }
        const rows = await sql.unsafe("SELECT c.id,c.status,c.provider_id,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1", [connectionId]);
        if (!rows[0]) throw Object.assign(new Error("Connexion introuvable."), { statusCode: 404 });
        const { getIntegrationAdapter } = await import("./integrations/adapter-registry.mjs");
        const customProvider = rows[0].provider_id.startsWith("custom-");
        const adapter = customProvider ? null : getIntegrationAdapter(rows[0].provider_id);
        if (!adapter && !customProvider) return sendJson(response, 501, { error: "Aucun adaptateur compatible n'est enregistré pour ce fournisseur. La connexion reste en attente et aucun faux test n'est effectué.", connection_id: connectionId, adapter_required: true });
        if (connectionPath[4] === "refresh" && typeof adapter.refresh !== "function") {
          return sendJson(response, 501, { error: "Cet adaptateur ne prend pas en charge l'actualisation.", connection_id: connectionId, adapter_required: true });
        }
        if (!rows[0].secret_ref || !rows[0].ciphertext) throw Object.assign(new Error("Aucun secret chiffré n'est associé à cette connexion."), { statusCode: 409 });
        const { decryptSecret } = await import("./integrations/secret-vault.mjs");
        const secret = decryptSecret(rows[0], env);
        const connection = { id: rows[0].id, providerId: rows[0].provider_id, status: rows[0].status };
        const outcome = customProvider
          ? await (await import("./integrations/custom-openai-adapter.mjs")).createCustomOpenAiAdapter().test({baseUrl:secret.baseUrl,apiKey:secret.apiKey})
          : connectionPath[4] === "refresh"
            ? await adapter.refresh({ connection, secret, env })
            : await adapter.test({ connection, secret, env });
        if (!outcome || typeof outcome.ok !== "boolean") throw Object.assign(new Error("Réponse invalide de l'adaptateur fournisseur."), { statusCode: 502 });
        const status = outcome.ok ? "connected" : "error";
        if (!outcome.ok && customProvider) {
          console.warn("Custom provider connection test failed", {
            connectionId,
            diagnosticCode: typeof outcome.diagnosticCode === "string" ? outcome.diagnosticCode : "PROVIDER_REJECTED",
            statusCode: Number.isInteger(outcome.statusCode) ? outcome.statusCode : null
          });
        }
        await sql.unsafe("UPDATE integration_connections SET status=$2,last_tested_at=now(),updated_at=now() WHERE id=$1", [connectionId,status]);
        return sendJson(response, 200, { connection_id: connectionId, status,
          message: typeof outcome.message === "string" ? outcome.message.slice(0,500) : (outcome.ok ? "Connexion vérifiée." : "Échec de vérification."),
          ...(typeof outcome.diagnosticCode === "string" ? { diagnosticCode: outcome.diagnosticCode } : {})
        });
      }

      const apiKeyConnect = url.pathname.match(/^\/api\/integrations\/([^/]+)\/api-key$/);
      if (request.method === "POST" && apiKeyConnect) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const providerId = decodeURIComponent(apiKeyConnect[1]);
        const body = await readJsonBody(request);
        const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
        const displayName = typeof body.displayName === "string" ? body.displayName.trim().slice(0,180) : "";
        if (apiKey.length < 8 || apiKey.length > 8192) throw Object.assign(new Error("La clé API doit contenir entre 8 et 8 192 caractères."), { statusCode: 400 });
        if (displayName.length < 2) throw Object.assign(new Error("Un nom d'affichage valide est obligatoire."), { statusCode: 400 });
        const { encryptSecret } = await import("./integrations/secret-vault.mjs");
        const encrypted = encryptSecret({ apiKey }, env);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const result = await sql.begin(async tx => {
          const providers = await tx.unsafe("SELECT id,name,auth_type,status FROM integration_providers WHERE id=$1 LIMIT 1", [providerId]);
          if (!providers[0]) throw Object.assign(new Error("Fournisseur introuvable dans le catalogue."), { statusCode: 404 });
          if (providers[0].auth_type !== "api_key") throw Object.assign(new Error("Ce fournisseur n'accepte pas une connexion par clé API."), { statusCode: 400 });
          if (providers[0].status === "disabled") throw Object.assign(new Error("Ce fournisseur est désactivé."), { statusCode: 409 });
          const vaultRows = await tx.unsafe("INSERT INTO integration_secret_vault (ciphertext,iv,auth_tag,key_version,created_by) VALUES ($1,$2,$3,$4,$5) RETURNING id", [encrypted.ciphertext,encrypted.iv,encrypted.authTag,encrypted.keyVersion,actor.actorId]);
          const secretRef = vaultRows[0].id;
          const connections = await tx.unsafe("INSERT INTO integration_connections (provider_id,display_name,auth_type,status,secret_ref,metadata) VALUES ($1,$2,'api_key','pending',$3,$4::jsonb) RETURNING id,provider_id,display_name,auth_type,status,created_at", [providerId,displayName,secretRef,JSON.stringify({ credentialStored: true, verification: "pending_adapter" })]);
          await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,'integration.connection.credential_stored','integration_connection',$3,$4::jsonb)", [actor.role === "president" ? "president" : "agent",actor.actorId,connections[0].id,JSON.stringify({provider_id:providerId,auth_type:"api_key",status:"pending"})]);
          return connections[0];
        });
        return sendJson(response, 201, { connection: result, message: "Clé chiffrée et enregistrée. Lancez le test de connexion avant d’accorder cet outil à un agent." });
      }

      const customConnect = url.pathname.match(/^\/api\/integrations\/([^/]+)\/custom$/);
      if (request.method === "POST" && customConnect) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const body = await readJsonBody(request);
        const name = typeof body.name === "string" ? body.name.trim().slice(0,120) : "";
        const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl.trim() : "";
        const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
        const model = typeof body.model === "string" ? body.model.trim() : "";
        if (name.length < 2 || apiKey.length < 8 || apiKey.length > 4096 || !/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) throw Object.assign(new Error("Nom, clé API ou modèle invalide."), {statusCode:400});
        const { validateCustomBaseUrl } = await import("./integrations/custom-openai-adapter.mjs");
        const safeBaseUrl = await validateCustomBaseUrl(baseUrl);
        const { encryptSecret } = await import("./integrations/secret-vault.mjs");
        const encrypted = encryptSecret({apiKey,baseUrl:safeBaseUrl,model},env);
        const providerId = "custom-" + randomUUID();
        const sql = databaseFactory(env);
        const result = await sql.begin(async tx => {
          const provider = await tx.unsafe("INSERT INTO integration_providers(id,name,category,auth_type,status,description,metadata) VALUES($1,$2,'ai','custom','available','API compatible OpenAI personnalisée',$3::jsonb) RETURNING id,name",[providerId,name,JSON.stringify({protocol:"openai-compatible",baseUrl:safeBaseUrl})]);
          const vault = await tx.unsafe("INSERT INTO integration_secret_vault(ciphertext,iv,auth_tag,key_version,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id",[encrypted.ciphertext,encrypted.iv,encrypted.authTag,encrypted.keyVersion,actor.actorId]);
          const connection = await tx.unsafe("INSERT INTO integration_connections(provider_id,display_name,auth_type,status,secret_ref,metadata) VALUES($1,$2,'custom','pending',$3,$4::jsonb) RETURNING id,provider_id,display_name,auth_type,status,created_at",[providerId,name,vault[0].id,JSON.stringify({baseUrl:safeBaseUrl,model,credentialStored:true})]);
          await tx.unsafe("INSERT INTO integration_tools(provider_id,tool_key,name,description,enabled,input_schema) VALUES($1,'generate_text','Générer du texte','Génération via API compatible OpenAI.',true,$2::jsonb) ON CONFLICT(provider_id,tool_key) DO NOTHING",[providerId,JSON.stringify({type:"object",required:["model","prompt"],properties:{model:{type:"string",maxLength:160},prompt:{type:"string",maxLength:16000},maxOutputTokens:{type:"integer",minimum:1,maximum:8192}}})]);
          await tx.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES($1,$2,'integration.custom_provider.created','integration_connection',$3,$4::jsonb)",[actor.role === "president" ? "president" : "agent",actor.actorId,connection[0].id,JSON.stringify({provider_id:providerId,base_url:safeBaseUrl,model,secret_encrypted:true})]);
          return {provider:provider[0],connection:connection[0]};
        });
        return sendJson(response,201,{...result,message:"Fournisseur créé et clé chiffrée. Lancez le test de connexion avant utilisation."});
      }

      const customModels = url.pathname.match(/^\/api\/connections\/([0-9a-f-]{36})\/models$/i);
      if (request.method === "POST" && customModels) {
        requirePermission(actor,ACTION.MANAGE_INTEGRATIONS);
        const sql = databaseFactory(env);
        const { enforceIntegrationRateLimit } = await import("./security/integration-rate-limit.mjs");
        await enforceIntegrationRateLimit(sql, { actorId: actor.actorId, connectionId: customModels[1], action: "models" });
        const rows = await sql.unsafe("SELECT c.metadata,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 AND c.auth_type='custom' AND c.status<>'revoked' LIMIT 1",[customModels[1]]);
        if (!rows[0] || !rows[0].ciphertext) throw Object.assign(new Error("Connexion personnalisée introuvable ou inactive."),{statusCode:404});
        const {decryptSecret} = await import("./integrations/secret-vault.mjs");
        const secret = decryptSecret(rows[0],env);
        const {createCustomOpenAiAdapter} = await import("./integrations/custom-openai-adapter.mjs");
        const models = await createCustomOpenAiAdapter().listModels({baseUrl:secret.baseUrl,apiKey:secret.apiKey});
        return sendJson(response,200,{models});
      }

      const integrationAction = url.pathname.match(/^\/api\/integrations\/([^/]+)\/(oauth\/start|api-key|mcp|custom|test)$/);
      if (integrationAction && request.method === "POST") {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const providerId = decodeURIComponent(integrationAction[1]);
        if (["openai","anthropic","google-gemini","mistral","deepseek","xai"].includes(providerId) || providerId.startsWith("custom-")) {
          throw Object.assign(new Error("Politique APInex-only : les connexions IA directes et personnalisées sont désactivées."), { statusCode: 403 });
        }
        return sendJson(response, 501, { error: "Le coffre-fort de secrets et l'adaptateur de ce fournisseur ne sont pas encore configurés. Aucun identifiant ni secret n'a été enregistré.", adapter_required: true });
      }


      // Direct President-to-provider conversations. This path deliberately bypasses
      // agent orchestration and never exposes provider credentials to the browser.
      const directConversationPath = url.pathname.match(/^\/api\/direct-conversations\/([0-9a-f-]{36})\/messages$/i);
      const isDirectConversationCollection = url.pathname === "/api/direct-conversations";
      const isDirectCatalog = url.pathname === "/api/direct-ai/catalog";
      const requireDirectPresident = () => {
        if (actor.role !== ROLE.PRESIDENT || actor.status !== "active" || !actor.actorId) {
          throw Object.assign(new Error("Un compte Président actif est requis pour les conversations directes."), { statusCode: 403 });
        }
      };
      if ((isDirectCatalog && request.method === "GET") ||
          (isDirectConversationCollection && request.method === "GET") ||
          (isDirectConversationCollection && request.method === "POST") ||
          (directConversationPath && ["GET","POST"].includes(request.method))) {
        requireDirectPresident();
        const sql = databaseFactory(env);
        const { getIntegrationAdapter } = await import("./integrations/adapter-registry.mjs");
        const { decryptSecret } = await import("./integrations/secret-vault.mjs");
        const {
          validateDirectMessage, validateIdempotencyKey, getDirectAiPricingConfig,
          estimateDirectCostMicroUsd, normalizeDirectUsage, calculateDirectActualCost
        } = await import("./integrations/direct-conversation.mjs");

        if (isDirectCatalog && request.method === "GET") {
          const rows = await sql.unsafe(
            "SELECT c.id AS connection_id,c.provider_id,p.name AS provider_name,c.display_name,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c JOIN integration_providers p ON p.id=c.provider_id LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.provider_id='apinex' AND c.status='connected' AND c.last_tested_at IS NOT NULL ORDER BY p.name,c.created_at DESC"
          );
          const providers = [];
          let directPricing = null;
          try { directPricing = getDirectAiPricingConfig(env); } catch {}
          for (const row of rows) {
            const adapter = getIntegrationAdapter(row.provider_id);
            if (typeof adapter?.listModels !== "function" || !row.secret_ref || !row.ciphertext) continue;
            try {
              if (row.provider_id.startsWith("custom-")) {
                const { enforceIntegrationRateLimit } = await import("./security/integration-rate-limit.mjs");
                await enforceIntegrationRateLimit(sql, { actorId: actor.actorId, connectionId: row.connection_id, action: "models" });
              }
              const secret = decryptSecret(row, env);
              const discovered = await adapter.listModels({ secret, connection: { id: row.connection_id, providerId: row.provider_id } });
              const models = discovered.map(model => {
                let pricingConfigured = false;
                if (directPricing) {
                  try {
                    estimateDirectCostMicroUsd({ providerId: row.provider_id, model: model.id, prompt: "x", maxOutputTokens: 8192, pricing: directPricing.pricing });
                    pricingConfigured = true;
                  } catch {}
                }
                return { ...model, pricingConfigured };
              });
              providers.push({
                connectionId: row.connection_id, providerId: row.provider_id,
                providerName: row.provider_name, displayName: row.display_name, models
              });
            } catch (error) {
              providers.push({
                connectionId: row.connection_id, providerId: row.provider_id,
                providerName: row.provider_name, displayName: row.display_name,
                models: [], modelError: typeof error?.message === "string" ? error.message.slice(0,240) : "Catalogue fournisseur indisponible."
              });
            }
          }
          return sendJson(response, 200, { providers, pricingConfigured: directPricing !== null, maxOutputTokens: 8192 });
        }

        if (isDirectConversationCollection && request.method === "GET") {
          const conversations = await sql.unsafe(
            "SELECT c.id,c.title,c.provider_id,c.model,c.created_at,c.updated_at,(SELECT count(*) FROM direct_ai_messages m WHERE m.conversation_id=c.id AND m.role='assistant' AND m.status='completed') AS response_count FROM direct_ai_conversations c WHERE c.actor_id=$1 ORDER BY c.updated_at DESC LIMIT 100",
            [actor.actorId]
          );
          return sendJson(response, 200, { conversations });
        }

        const sendDirectMessage = async ({ conversation, message, idempotencyKey }) => {
          if (conversation.provider_id !== "apinex") {
            throw Object.assign(new Error("Politique APInex-only : les conversations directes utilisent exclusivement APInex."), { statusCode: 403 });
          }
          const config = getDirectAiPricingConfig(env);
          const pricing = estimateDirectCostMicroUsd({
            providerId: conversation.provider_id, model: conversation.model, prompt: message,
            maxOutputTokens: 8192, pricing: config.pricing
          });
          const connectionRows = await sql.unsafe(
            "SELECT c.id,c.provider_id,c.status,c.last_tested_at,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1",
            [conversation.connection_id]
          );
          const connection = connectionRows[0];
          if (!connection || connection.provider_id !== conversation.provider_id || connection.status !== "connected" || !connection.last_tested_at || !connection.secret_ref || !connection.ciphertext) {
            throw Object.assign(new Error("La connexion fournisseur n'est plus vérifiée. Retournez dans Intégrations et relancez le test."), { statusCode: 409 });
          }
          const adapter = getIntegrationAdapter(connection.provider_id);
          if (connection.provider_id.startsWith("custom-")) {
            const { enforceIntegrationRateLimit } = await import("./security/integration-rate-limit.mjs");
            await enforceIntegrationRateLimit(sql, { actorId: actor.actorId, connectionId: connection.id, action: "direct" });
          }
          if (typeof adapter?.listModels !== "function" || typeof adapter?.execute !== "function") {
            throw Object.assign(new Error("Cet adaptateur ne prend pas en charge les conversations directes."), { statusCode: 501 });
          }
          const secret = decryptSecret(connection, env);
          const availableModels = await adapter.listModels({ secret, connection: { id: connection.id, providerId: connection.provider_id } });
          const selectedModel = availableModels.find(model => model.id === conversation.model);
          if (!selectedModel) {
            throw Object.assign(new Error("Ce modèle n'est plus disponible pour cette connexion. Choisissez un modèle à nouveau."), { statusCode: 409 });
          }
          const paidAuthorization = await sql.unsafe(
            "SELECT paid_models_enabled FROM apinex_model_authorization WHERE singleton=true LIMIT 1"
          );
          const admission = evaluateApinexModelAccess({
            providerId: conversation.provider_id,
            model: selectedModel,
            paidModelsEnabled: paidAuthorization[0]?.paid_models_enabled === true
          });
          if (!admission.allowed) {
            throw Object.assign(new Error(admission.reason === "paid_models_disabled"
              ? "Les modèles payants APInex sont désactivés par le Président."
              : admission.reason === "paid_spending_controls_unavailable"
                ? "Appel payant bloqué : les contrôles de solde, de budget et de rapprochement APInex ne sont pas encore raccordés."
                : "Modèle non autorisé par la politique APInex-only."), { statusCode: 403 });
          }

          const reservation = await sql.begin(async tx => {
            const inserted = await tx.unsafe(
              "INSERT INTO direct_ai_messages(conversation_id,actor_id,role,content,status,idempotency_key,estimated_cost_micro_usd) VALUES($1,$2,'user',$3,'pending',$4,$5) ON CONFLICT(actor_id,idempotency_key) WHERE role='user' AND idempotency_key IS NOT NULL DO NOTHING RETURNING id,created_at",
              [conversation.id,actor.actorId,message,idempotencyKey,pricing.estimatedCostMicroUsd]
            );
            if (inserted[0]) return { messageId: inserted[0].id, duplicate: false };
            const existing = await tx.unsafe(
              "SELECT id,status,conversation_id FROM direct_ai_messages WHERE actor_id=$1 AND idempotency_key=$2 AND role='user' LIMIT 1",
              [actor.actorId,idempotencyKey]
            );
            return { existing: existing[0] ?? null, duplicate: true };
          });
          if (reservation.duplicate) {
            if (!reservation.existing || reservation.existing.conversation_id !== conversation.id) {
              throw Object.assign(new Error("Cette clé d'idempotence a déjà été utilisée pour une autre requête."), { statusCode: 409 });
            }
            const prior = await sql.unsafe(
              "SELECT u.id AS user_message_id,u.content AS user_content,u.status,a.id AS assistant_message_id,a.content AS assistant_content,u.usage,u.actual_cost_micro_usd FROM direct_ai_messages u LEFT JOIN direct_ai_messages a ON a.reply_to_message_id=u.id WHERE u.id=$1 LIMIT 1",
              [reservation.existing.id]
            );
            if (prior[0]?.assistant_message_id) return { duplicate: true, conversationId: conversation.id, userMessage: { id: prior[0].user_message_id, role: "user", content: prior[0].user_content }, assistantMessage: { id: prior[0].assistant_message_id, role: "assistant", content: prior[0].assistant_content }, usage: prior[0].usage, costMicroUsd: prior[0].actual_cost_micro_usd };
            if (reservation.existing?.status === "uncertain") {
              throw Object.assign(new Error("Le résultat de cette demande est incertain : le fournisseur a peut-être terminé le traitement. Elle n'a pas été relancée pour éviter une double facturation. Vérifiez l'historique avant toute nouvelle tentative."), { statusCode: 409 });
            }
            throw Object.assign(new Error("Cette requête est déjà en cours ou a échoué. Consultez son état avant de créer une nouvelle tentative."), { statusCode: 409 });
          }

          let outcome;
          try {
            outcome = await adapter.execute({
              toolKey: "generate_text",
              input: { prompt: message, model: conversation.model, maxOutputTokens: 8192 },
              secret,
              connection: { id: connection.id, providerId: connection.provider_id }
            });
          } catch (error) {
            // Validation errors happen before fetch dispatch and are definite local failures.
            // Network/timeout errors after dispatch remain uncertain to avoid duplicate charges.
            const definiteLocalFailure = Number.isInteger(error?.statusCode) &&
              error.statusCode >= 400 && error.statusCode < 500;
            const status = definiteLocalFailure ? "failed" : "uncertain";
            const messageText = definiteLocalFailure
              ? String(error.message ?? "La requête a été refusée avant son envoi.")
              : "Notre API a perdu la confirmation après le démarrage de l'appel. Le résultat n'est pas confirmé; vérifie l'historique avant de réessayer.";
            await sql.unsafe(
              "UPDATE direct_ai_messages SET status=$2,error_message=$3 WHERE id=$1",
              [reservation.messageId,status,messageText]
            );
            throw Object.assign(new Error(messageText), {
              statusCode: definiteLocalFailure ? error.statusCode : 502,
              publicMessage: messageText
            });
          }
          if (outcome?.ok !== true || typeof outcome.output?.text !== "string") {
            const uncertain = !Number.isInteger(outcome?.statusCode) || outcome.statusCode >= 500;
            const usage = normalizeDirectUsage(conversation.provider_id, outcome?.usage);
            const actualCost = calculateDirectActualCost(usage, pricing.rates);
            const diagnostic = {
              message: String(outcome?.message ?? "Échec fournisseur.").slice(0, 300),
              providerStatus: Number.isInteger(outcome?.statusCode) ? outcome.statusCode : null,
              providerDiagnostic: outcome?.diagnostic ?? null
            };
            await sql.begin(async tx => {
              await tx.unsafe(
                "UPDATE direct_ai_messages SET status=$2,usage=$3::jsonb,actual_cost_micro_usd=$4,error_message=$5 WHERE id=$1",
                [reservation.messageId,uncertain ? "uncertain" : "failed",JSON.stringify(usage ?? outcome?.diagnostic?.usage ?? {}),actualCost,JSON.stringify(diagnostic).slice(0,1800)]
              );
              if (actualCost !== null) {
                await tx.unsafe(
                  "INSERT INTO ai_usage_events(provider,model,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata) VALUES($1,$2,$3,$4,$5,'USD',$6,$7::jsonb)",
                  [conversation.provider_id,conversation.model,usage.inputTokens,usage.outputTokens,actualCost / 1_000_000,"direct-chat-" + reservation.messageId,JSON.stringify({ source: "direct_conversation", conversationId: conversation.id, responseWithoutText: true, costIsEstimate: false })]
                );
              }
            });
            const failureMessage = uncertain
              ? Number.isInteger(outcome?.statusCode)
                ? `Une erreur HTTP ${outcome.statusCode} a été reçue pendant l'appel. Notre API ne peut pas confirmer le résultat final.`
                : "Notre API n'a pas reçu de réponse exploitable après le démarrage de l'appel. Le résultat reste à vérifier."
              : String(outcome?.message ?? "La requête a échoué avant de produire une réponse.");
            throw Object.assign(new Error(failureMessage), {
              statusCode: uncertain ? 502 : 502,
              publicMessage: failureMessage
            });
          }
          const usage = normalizeDirectUsage(conversation.provider_id, outcome.usage);
          const actualCost = calculateDirectActualCost(usage, pricing.rates);
          const accountedCost = actualCost ?? pricing.estimatedCostMicroUsd;
          const assistantText = outcome.output.text.slice(0,50000);
          const saved = await sql.begin(async tx => {
            await tx.unsafe(
              "UPDATE direct_ai_messages SET status='completed',usage=$2::jsonb,actual_cost_micro_usd=$3 WHERE id=$1",
              [reservation.messageId,JSON.stringify(usage ?? { tokenUsage: "not-reported", estimated: true }),accountedCost]
            );
            const assistant = await tx.unsafe(
              "INSERT INTO direct_ai_messages(conversation_id,actor_id,role,content,status,reply_to_message_id,usage) VALUES($1,$2,'assistant',$3,'completed',$4,$5::jsonb) RETURNING id,created_at",
              [conversation.id,actor.actorId,assistantText,reservation.messageId,JSON.stringify(usage ?? {})]
            );
            await tx.unsafe(
              "INSERT INTO ai_usage_events(provider,model,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata) VALUES($1,$2,$3,$4,$5,'USD',$6,$7::jsonb)",
              [conversation.provider_id,conversation.model,usage?.inputTokens ?? 0,usage?.outputTokens ?? 0,accountedCost / 1_000_000,"direct-chat-" + reservation.messageId,JSON.stringify({ source: "direct_conversation", conversationId: conversation.id, costIsEstimate: actualCost === null })]
            );
            await tx.unsafe("UPDATE direct_ai_conversations SET updated_at=now() WHERE id=$1", [conversation.id]);
            return assistant[0];
          });
          return {
            duplicate: false, conversationId: conversation.id,
            userMessage: { id: reservation.messageId, role: "user", content: message },
            assistantMessage: { id: saved.id, role: "assistant", content: assistantText },
            usage, costMicroUsd: accountedCost, costIsEstimate: actualCost === null
          };
        };

        if (isDirectConversationCollection && request.method === "POST") {
          const body = await readJsonBody(request);
          const { message } = validateDirectMessage(body);
          const idempotencyKey = validateIdempotencyKey(request.headers["idempotency-key"]);
          const connectionId = typeof body.connectionId === "string" ? body.connectionId : "";
          const model = typeof body.model === "string" ? body.model.trim() : "";
          if (!/^[0-9a-f-]{36}$/i.test(connectionId)) throw Object.assign(new Error("Identifiant de connexion invalide."), { statusCode: 400 });
          if (!/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) throw Object.assign(new Error("Identifiant de modèle invalide."), { statusCode: 400 });
          const rows = await sql.unsafe(
            "SELECT c.id,c.provider_id,c.status,c.last_tested_at,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1",
            [connectionId]
          );
          const connection = rows[0];
          if (connection && connection.provider_id !== "apinex") {
            throw Object.assign(new Error("Politique APInex-only : sélectionne une connexion APInex."), { statusCode: 403 });
          }
          if (!connection || connection.status !== "connected" || !connection.last_tested_at || !connection.secret_ref || !connection.ciphertext) {
            throw Object.assign(new Error("Choisissez une connexion fournisseur active et testée dans Intégrations."), { statusCode: 409 });
          }
          const adapter = getIntegrationAdapter(connection.provider_id);
          if (typeof adapter?.listModels !== "function") throw Object.assign(new Error("Catalogue de modèles indisponible pour ce fournisseur."), { statusCode: 501 });
          if (connection.provider_id.startsWith("custom-")) {
            const { enforceIntegrationRateLimit } = await import("./security/integration-rate-limit.mjs");
            await enforceIntegrationRateLimit(sql, { actorId: actor.actorId, connectionId, action: "models" });
          }
          const secret = decryptSecret(connection, env);
          const models = await adapter.listModels({ secret, connection: { id: connectionId, providerId: connection.provider_id } });
          if (!models.some(item => item.id === model)) throw Object.assign(new Error("Ce modèle ne figure pas dans le catalogue actuel du fournisseur."), { statusCode: 400 });
          // Validate verified model pricing for accurate cost tracking; no monthly spend cap is applied.
          const directPricing = getDirectAiPricingConfig(env);
          estimateDirectCostMicroUsd({ providerId: connection.provider_id, model, prompt: message, maxOutputTokens: 8192, pricing: directPricing.pricing });
          const existingRequest = await sql.unsafe(
            "SELECT u.id,u.content,u.status,u.conversation_id,c.connection_id,c.provider_id,c.model,a.id AS assistant_id,a.content AS assistant_content,u.usage,u.actual_cost_micro_usd FROM direct_ai_messages u JOIN direct_ai_conversations c ON c.id=u.conversation_id LEFT JOIN direct_ai_messages a ON a.reply_to_message_id=u.id WHERE u.actor_id=$1 AND u.idempotency_key=$2 AND u.role='user' LIMIT 1",
            [actor.actorId,idempotencyKey]
          );
          if (existingRequest[0]) {
            const prior = existingRequest[0];
            if (prior.content !== message || prior.connection_id !== connectionId || prior.model !== model) {
              throw Object.assign(new Error("Cette clé d'idempotence est déjà liée à une autre requête."), { statusCode: 409 });
            }
            if (!prior.assistant_id) throw Object.assign(new Error("Cette requête est déjà en cours ou a échoué. Réessayez avec une nouvelle clé d'idempotence."), { statusCode: 409 });
            const priorConversation = await sql.unsafe("SELECT id,title,provider_id,model,created_at,updated_at FROM direct_ai_conversations WHERE id=$1", [prior.conversation_id]);
            return sendJson(response, 200, {
              conversation: priorConversation[0], duplicate: true,
              userMessage: { id: prior.id, role: "user", content: prior.content },
              assistantMessage: { id: prior.assistant_id, role: "assistant", content: prior.assistant_content },
              usage: prior.usage, costMicroUsd: prior.actual_cost_micro_usd
            });
          }
          const title = message.replace(/\s+/g," ").slice(0,100);
          const created = await sql.unsafe(
            "INSERT INTO direct_ai_conversations(actor_id,connection_id,provider_id,model,title) VALUES($1,$2,$3,$4,$5) RETURNING id,title,provider_id,model,created_at,updated_at",
            [actor.actorId,connectionId,connection.provider_id,model,title]
          );
          const result = await sendDirectMessage({ conversation: { ...created[0], connection_id: connectionId }, message, idempotencyKey });
          return sendJson(response, 201, { conversation: created[0], ...result });
        }

        if (directConversationPath && request.method === "GET") {
          const rows = await sql.unsafe(
            "SELECT id,title,provider_id,model,created_at,updated_at FROM direct_ai_conversations WHERE id=$1 AND actor_id=$2 LIMIT 1",
            [directConversationPath[1],actor.actorId]
          );
          if (!rows[0]) throw Object.assign(new Error("Conversation introuvable."), { statusCode: 404 });
          const messages = await sql.unsafe(
            "SELECT id,role,content,status,usage,error_message,created_at FROM direct_ai_messages WHERE conversation_id=$1 ORDER BY created_at,id",
            [rows[0].id]
          );
          return sendJson(response, 200, { conversation: rows[0], messages });
        }

        if (directConversationPath && request.method === "POST") {
          const rows = await sql.unsafe(
            "SELECT id,title,provider_id,model,connection_id FROM direct_ai_conversations WHERE id=$1 AND actor_id=$2 LIMIT 1",
            [directConversationPath[1],actor.actorId]
          );
          if (!rows[0]) throw Object.assign(new Error("Conversation introuvable."), { statusCode: 404 });
          const body = await readJsonBody(request);
          const { message } = validateDirectMessage(body);
          const idempotencyKey = validateIdempotencyKey(request.headers["idempotency-key"]);
          const result = await sendDirectMessage({ conversation: rows[0], message, idempotencyKey });
          return sendJson(response, 201, result);
        }
      }

      const executeToolPath = url.pathname.match(/^\/api\/agents\/([0-9a-f-]{36})\/tools\/([0-9a-f-]{36})\/execute$/i);
      if (request.method === "POST" && executeToolPath) {
        requirePermission(actor, ACTION.MANAGE_INTEGRATIONS);
        const agentId = executeToolPath[1];
        const toolId = executeToolPath[2];
        const body = await readJsonBody(request);
        const sql = (await import("./infrastructure/database.mjs")).getDatabase();
        const rows = await sql.unsafe(
          "SELECT a.id AS agent_id,a.status AS agent_status,t.id AS tool_id,t.provider_id,t.tool_key,t.enabled,ip.allowed AS provider_allowed,ip.scopes AS provider_scopes,g.granted,c.id AS connection_id,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM agents a JOIN integration_permissions ip ON ip.agent_id=a.id AND ip.allowed=true JOIN integration_tools t ON t.id=$2 AND t.provider_id=ip.provider_id JOIN integration_grants g ON g.agent_id=a.id AND g.tool_id=t.id AND g.granted=true JOIN integration_connections c ON c.provider_id=t.provider_id AND c.status='connected' LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE a.id=$1 AND a.status='active' AND t.enabled=true ORDER BY c.updated_at DESC LIMIT 1",
          [agentId,toolId]
        );
        if (!rows[0]) throw Object.assign(new Error("Agent inactif, outil désactivé ou autorisation/connexion manquante."), { statusCode: 403 });
        const row = rows[0];
        if (row.provider_id.startsWith("custom-")) {
          throw Object.assign(new Error("L'exécution des fournisseurs personnalisés par les agents reste désactivée jusqu'à l'intégration du budget de mission et de la réservation de consommation."), { statusCode: 501 });
        }
        if (Array.isArray(row.provider_scopes) && row.provider_scopes.length && !row.provider_scopes.includes(row.tool_key) && !row.provider_scopes.includes("*")) {
          throw Object.assign(new Error("La portée accordée à cet agent ne couvre pas cet outil."), { statusCode: 403 });
        }
        if (!row.secret_ref || !row.ciphertext) throw Object.assign(new Error("Aucun secret actif n'est associé à la connexion."), { statusCode: 409 });
        const { validateIntegrationToolInput } = await import("./integrations/tool-runtime.mjs");
        const input = validateIntegrationToolInput(row.provider_id,row.tool_key,body.input);
        const { getIntegrationAdapter } = await import("./integrations/adapter-registry.mjs");
        const adapter = getIntegrationAdapter(row.provider_id);
        if (typeof adapter?.execute !== "function") throw Object.assign(new Error("Aucun exécuteur n'est enregistré pour ce fournisseur."), { statusCode: 501 });
        const { decryptSecret } = await import("./integrations/secret-vault.mjs");
        const secret = decryptSecret(row,env);
        const outcome = await adapter.execute({ toolKey:row.tool_key,input,secret,connection:{id:row.connection_id,providerId:row.provider_id},agent:{id:row.agent_id} });
        if (outcome?.ok === true && row.tool_key === "generate_text" && body.skillContext && typeof body.skillContext === "object" && !Array.isArray(body.skillContext)) {
          const tokenUsage = normalizeProviderTokenUsage(row.provider_id, outcome.usage);
          const skillUsage = validateSkillUsage({
            agentId: row.agent_id,
            missionId: body.skillContext.missionId,
            skillId: body.skillContext.skillId,
            skillVersion: body.skillContext.skillVersion,
            phase: body.skillContext.phase ?? "execution",
            provider: row.provider_id,
            model: body.input?.model,
            ...tokenUsage,
            requestReference: `skill-provider-${randomUUID()}`,
            metadata: { source: "integration_tool", toolId: row.tool_id, tokenUsageReported: tokenUsage.tokenCountSource === "provider" }
          });
          await recordSkillUsage({ usage: skillUsage });
        }
        await sql.unsafe(
          "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES ($1,$2,'integration.tool.executed','integration_tool',$3,$4::jsonb,$5::jsonb)",
          [actor.role === "president" ? "president" : "agent",actor.actorId,row.tool_id,JSON.stringify({agent_id:row.agent_id,provider_id:row.provider_id,tool_key:row.tool_key,ok:outcome.ok===true}),JSON.stringify({connection_id:row.connection_id})]
        );
        if (!outcome || outcome.ok !== true) return sendJson(response, 502, { error: typeof outcome?.message === "string" ? outcome.message : "Échec de l'appel fournisseur." });
        return sendJson(response, 200, { provider:row.provider_id,tool:row.tool_key,agent_id:row.agent_id,result:outcome.output ?? null,usage:outcome.usage ?? null });
      }

      if (request.method === "POST" && url.pathname === "/api/skill-usage") {
        requirePermission(actor, ACTION.RECORD_AI_USAGE);
        const usage = validateSkillUsage(await readJsonBody(request));
        const event = await recordSkillUsage({ usage });
        return sendJson(response, 201, { usage: event });
      }

      if (request.method === "GET" && url.pathname === "/api/skill-usage/overview") {
        requirePermission(actor, ACTION.VIEW_WALLET);
        const overview = await getSkillUsageOverview();
        return sendJson(response, 200, { skillUsage: overview });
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
      if (status >= 500) {
        logger.error?.("Chapeau de Paille API error:", error);
        if (Sentry.getClient()) {
          Sentry.withScope(scope => {
            scope.setTag("http.method", request.method ?? "unknown");
            scope.setTag("http.route", new URL(request.url ?? "/", "http://localhost").pathname);
            Sentry.captureException(error);
          });
        }
      }
      return sendJson(response, status, {
        error: typeof error.publicMessage === "string" ? error.publicMessage : status >= 500 ? "Erreur interne du serveur." : error.message,
        ...(error.reservationId ? { reservationId: error.reservationId } : {}),
        ...(error.idempotencyRequestId ? { idempotencyRequestId: error.idempotencyRequestId } : {}),
        ...(error.providerRequestId ? { providerRequestId: error.providerRequestId } : {})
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
