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
import { runOpenAiForAgent } from "./ai/openai-runtime.mjs";
import { validateGlobalAiBudget, validateAgentAiBudget, validateAiIdentity } from "./ai/budget-admin.mjs";
import { validateReconciliationId, validateReconciliationList, validateReconciliationRelease, validateReconciliationSettlement } from "./ai/reconciliation.mjs";
import { recoverStaleInferenceRequests, validateIdempotencyRecoveryList } from "./ai/idempotency-recovery.mjs";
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

export function createAppServer({ env = process.env, logger = console, databaseFactory = getDatabase } = {}) {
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
        response.setHeader("access-control-allow-headers", "Authorization, Content-Type, Idempotency-Key");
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
            EXISTS(SELECT 1 FROM agent_service_credentials sc WHERE sc.agent_id=a.id AND sc.revoked_at IS NULL AND sc.expires_at>now()) AS service_credential_active
          FROM agents a
          LEFT JOIN ai_usage_agent_budgets b ON b.agent_id=a.id
          LEFT JOIN agent_runtime_identities i ON i.agent_id=a.id
          WHERE a.status='active'
          ORDER BY a.name
        `);
        const models = env.OPENAI_MODEL_PRICING_JSON ? Object.keys(parseOpenAiPricing(env)) : [];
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
        const pricing = env.OPENAI_MODEL_PRICING_JSON ? parseOpenAiPricing(env) : {};
        const budget = validateAgentAiBudget(await readJsonBody(request), Object.keys(pricing));
        const database = getDatabase(env);
        const savedBudget = await database.begin(async transaction => {
          const globalBudget = await transaction.unsafe("SELECT enabled,monthly_limit_micro_usd FROM ai_usage_global_budget WHERE singleton=true FOR UPDATE");
          if (budget.enabled && globalBudget[0]?.enabled && budget.monthlyLimitMicroUsd > Number(globalBudget[0].monthly_limit_micro_usd)) {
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
        if (actor.role !== ROLE.AGENT || !actor.actorId || actor.status !== "active") {
          throw Object.assign(new Error("Seuls les agents authentifiés peuvent utiliser le gateway IA."), { statusCode: 403 });
        }
        const body = await readJsonBody(request);
        if (typeof body.model !== "string" || !body.model.trim() || body.model.length > 160) {
          throw Object.assign(new Error("Modèle IA invalide."), { statusCode: 400 });
        }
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
        const result = await runOpenAiForAgent({
          agentId,
          missionId,
          model: body.model.trim(),
          input: body.input,
          maxOutputTokens,
          env,
          database,
          pricingByModel: parseOpenAiPricing(env),
          idempotencyKey: request.headers["idempotency-key"]
        });
        return sendJson(response, 200, {
          response: { id: result.id, model: result.model, outputText: result.text },
          usage: result.usage
        });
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
        error: status >= 500 ? "Erreur interne du serveur." : error.message,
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
