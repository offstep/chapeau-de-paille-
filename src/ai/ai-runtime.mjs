import { calculateAiUsageCost } from "./usage-governor.mjs";
import { getProviderApiKey, validateProviderId } from "./provider-registry.mjs";
import { invokeProvider } from "./provider-adapters.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_INPUT_BYTES = 96 * 1024;

function validateRequest({ agentId, provider, model, input, maxOutputTokens, missionId, requestCategory }) {
  if (typeof agentId !== "string" || !UUID.test(agentId)) throw Object.assign(new Error("Identité d'agent invalide."), { statusCode: 403 });
  validateProviderId(provider);
  if (typeof model !== "string" || !model.trim() || model.length > 160) throw Object.assign(new Error("Modèle requis ou invalide."), { statusCode: 400 });
  if (missionId !== null && missionId !== undefined && (typeof missionId !== "string" || !UUID.test(missionId))) throw Object.assign(new Error("Mission invalide."), { statusCode: 400 });
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw Object.assign(new Error("maxOutputTokens doit être compris entre 1 et 8192."), { statusCode: 400 });
  if (!(typeof input === "string" || Array.isArray(input) || (input && typeof input === "object"))) throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 });
  if (requestCategory !== null && requestCategory !== undefined && (typeof requestCategory !== "string" || requestCategory.length > 120)) throw Object.assign(new Error("Catégorie de requête invalide."), { statusCode: 400 });
  let serialized;
  try { serialized = JSON.stringify(input); } catch { throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 }); }
  if (Buffer.byteLength(serialized, "utf8") > MAX_INPUT_BYTES) throw Object.assign(new Error("Entrée IA trop volumineuse."), { statusCode: 413 });
  return serialized;
}

async function findRoutingPolicy(database, requestCategory) {
  if (!requestCategory) return null;
  const rows = await database.unsafe(`
    SELECT * FROM ai_routing_policies
    WHERE enabled=true AND mission_category IN ($1,'*')
    ORDER BY CASE WHEN mission_category=$1 THEN 0 ELSE 1 END
    LIMIT 1
  `,[requestCategory]);
  return rows[0] ?? null;
}

async function chooseRoutedModel({ database, agentId, policy, requestCategory, env }) {
  if (policy.strategy === "fixed") return { provider:policy.primary_provider,model:policy.primary_model,policy };
  const rows = await database.unsafe(`
    WITH evaluation_stats AS (
      SELECT provider,model,AVG(quality_score)::numeric(6,2) AS avg_quality,
        AVG(reliability_score)::numeric(6,2) AS avg_reliability,
        AVG(autonomy_score)::numeric(6,2) AS avg_autonomy,COUNT(*)::int AS sample_size
      FROM ai_model_evaluations
      WHERE mission_category=$2 AND evaluated_at >= now()-interval '30 days'
      GROUP BY provider,model
    ), usage_stats AS (
      SELECT provider,model,AVG(latency_ms)::numeric(12,2) AS avg_latency_ms,
        CASE WHEN COUNT(*)>0 THEN
          ROUND(COUNT(*) FILTER (WHERE status='succeeded')::numeric/COUNT(*)*100,2)
          ELSE 0 END AS provider_reliability
      FROM ai_provider_attempts
      WHERE occurred_at >= now()-interval '30 days'
      GROUP BY provider,model
    )
    SELECT m.provider,m.model,m.input_rate_micro_usd_per_million,m.output_rate_micro_usd_per_million,
      COALESCE(e.avg_quality,0) AS avg_quality,COALESCE(e.avg_reliability,0) AS avg_reliability,
      COALESCE(e.avg_autonomy,0) AS avg_autonomy,COALESCE(e.sample_size,0) AS sample_size,
      COALESCE(u.avg_latency_ms,0) AS avg_latency_ms,COALESCE(u.provider_reliability,0) AS provider_reliability
    FROM ai_model_catalog m
    JOIN ai_provider_configs p ON p.provider=m.provider
    JOIN ai_usage_agent_budgets b ON b.agent_id=$1 AND b.enabled=true
    JOIN ai_usage_global_budget g ON g.singleton=true AND g.enabled=true
    LEFT JOIN evaluation_stats e ON e.provider=m.provider AND e.model=m.model
    LEFT JOIN usage_stats u ON u.provider=m.provider AND u.model=m.model
    WHERE m.enabled=true AND m.budget_enabled=true AND p.enabled=true AND p.budget_enabled=true
      AND (m.provider || '/' || m.model = ANY(b.allowed_models)
        OR (m.provider='openai' AND m.model=ANY(b.allowed_models)))
      AND (CASE WHEN b.period_start=date_trunc('month',current_date)::date THEN b.monthly_spent_micro_usd ELSE 0 END) + b.monthly_reserved_micro_usd < b.monthly_limit_micro_usd
      AND (CASE WHEN g.period_start=date_trunc('month',current_date)::date THEN g.monthly_spent_micro_usd ELSE 0 END) + g.monthly_reserved_micro_usd < g.monthly_limit_micro_usd
      AND (CASE WHEN m.period_start=date_trunc('month',current_date)::date THEN m.monthly_spent_micro_usd ELSE 0 END) + m.monthly_reserved_micro_usd < m.monthly_limit_micro_usd
      AND (CASE WHEN p.period_start=date_trunc('month',current_date)::date THEN p.monthly_spent_micro_usd ELSE 0 END) + p.monthly_reserved_micro_usd < p.monthly_limit_micro_usd
      AND NOT EXISTS (
        SELECT 1 FROM ai_usage_agent_model_budgets am
        WHERE am.agent_id=$1 AND am.provider=m.provider AND am.model=m.model
          AND (am.enabled=false OR (CASE WHEN am.period_start=date_trunc('month',current_date)::date THEN am.monthly_spent_micro_usd ELSE 0 END) + am.monthly_reserved_micro_usd >= am.monthly_limit_micro_usd)
      )
  `,[agentId,requestCategory]);
  const candidates = rows.filter(row => {
    try { getProviderApiKey(row.provider,env); return true; } catch { return false; }
  }).map(row => ({
    provider:row.provider,model:row.model,
    cost:Number(row.input_rate_micro_usd_per_million)+Number(row.output_rate_micro_usd_per_million),
    quality:Number(row.avg_quality||0),reliability:Number(row.avg_reliability||0),
    autonomy:Number(row.avg_autonomy||0),providerReliability:Number(row.provider_reliability||0),
    latencyMs:Number(row.avg_latency_ms||0),samples:Number(row.sample_size||0)
  }));
  if (!candidates.length) throw Object.assign(new Error("Aucun modèle activé, autorisé et budgété ne correspond à cette mission."), { statusCode: 403 });

  let selected = null;
  if (policy.strategy === "lowest_cost") {
    selected = [...candidates].sort((a,b)=>a.cost-b.cost)[0];
  } else {
    const evaluated = candidates.filter(item=>item.samples>=Number(policy.min_evaluation_samples));
    if (policy.strategy === "best_quality" && evaluated.length) {
      selected = [...evaluated].sort((a,b)=>b.quality-a.quality || a.cost-b.cost)[0];
    } else if (policy.strategy === "best_value" && evaluated.length) {
      const valueScore=item=>(item.quality*0.6+item.providerReliability*0.4)/Math.max(1,item.cost/1_000_000);
      selected = [...evaluated].sort((a,b)=>valueScore(b)-valueScore(a))[0];
    } else if (policy.strategy === "balanced" && evaluated.length) {
      const balancedScore=item=>item.quality*0.35+item.reliability*0.15+item.autonomy*0.10+item.providerReliability*0.25
        -Math.min(20,item.latencyMs/1000)-Math.min(20,item.cost/1_000_000);
      selected = [...evaluated].sort((a,b)=>balancedScore(b)-balancedScore(a))[0];
    }
  }
  if (!selected && policy.primary_provider && policy.primary_model) {
    selected = candidates.find(item=>item.provider===policy.primary_provider&&item.model===policy.primary_model) ?? null;
  }
  if (!selected) selected = [...candidates].sort((a,b)=>a.cost-b.cost)[0];
  return { provider:selected.provider,model:selected.model,policy };
}

async function resolveRoute({ database, agentId, provider, model, requestCategory, env }) {
  if (Boolean(provider) !== Boolean(model)) throw Object.assign(new Error("Fournisseur et modèle doivent être indiqués ensemble."), { statusCode: 400 });
  const policy = await findRoutingPolicy(database,requestCategory);
  if (provider && model) {
    validateProviderId(provider);
    const matchingPolicy = policy && policy.primary_provider===provider && policy.primary_model===model ? policy : null;
    return { provider,model,policy:matchingPolicy };
  }
  if (!requestCategory || !policy) throw Object.assign(new Error("Fournisseur/modèle absent et aucune politique de routage active pour cette catégorie de mission."), { statusCode: 400 });
  return chooseRoutedModel({database,agentId,policy,requestCategory,env});
}

async function recordAttempt(database, { agentId, missionId, provider, model, requestReference, status, httpStatus = null, providerErrorCode = null, latencyMs = null, errorSummary = null }) {
  await database.unsafe(
    `INSERT INTO ai_provider_attempts(agent_id,mission_id,provider,model,request_reference,status,http_status,provider_error_code,latency_ms,error_summary)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(request_reference) DO NOTHING`,
    [agentId, missionId, provider, model, requestReference, status, httpStatus, providerErrorCode, latencyMs, errorSummary]
  );
}

export async function runAiForAgent(options) {
  const {
    agentId, missionId = null, provider:requestedProvider = null, model:requestedModel = null,
    input, maxOutputTokens = 2048, requestCategory = null,
    env = process.env, database, fetchImpl = fetch, allowFailover = true
  } = options;
  if (!database || typeof database.unsafe !== "function") throw new Error("Database client unavailable.");
  if (requestCategory !== null && requestCategory !== undefined && (typeof requestCategory !== "string" || requestCategory.trim().length === 0 || requestCategory.length > 120)) {
    throw Object.assign(new Error("Catégorie de requête invalide."), { statusCode: 400 });
  }
  const normalizedCategory = requestCategory ? requestCategory.trim().toLowerCase() : null;
  const route = await resolveRoute({database,agentId,provider:requestedProvider,model:requestedModel,requestCategory:normalizedCategory,env});
  const provider = route.provider;
  const model = route.model;
  const serialized = validateRequest({ agentId, provider, model, input, maxOutputTokens, missionId, requestCategory:normalizedCategory });
  const catalog = await database.unsafe(`
    SELECT p.enabled AS provider_enabled,m.enabled AS model_enabled,
      m.input_rate_micro_usd_per_million,m.output_rate_micro_usd_per_million,m.pricing_version
    FROM ai_provider_configs p
    JOIN ai_model_catalog m ON m.provider=p.provider
    WHERE p.provider=$1 AND m.model=$2 LIMIT 1
  `, [provider, model]);
  const config = catalog[0];
  if (!config || config.provider_enabled !== true || config.model_enabled !== true) {
    throw Object.assign(new Error("Ce fournisseur ou ce modèle n'est pas activé par la Présidence."), { statusCode: 403 });
  }
  const apiKey = getProviderApiKey(provider, env);
  const pricing = {
    inputRateMicroUsdPerMillion: Number(config.input_rate_micro_usd_per_million),
    outputRateMicroUsdPerMillion: Number(config.output_rate_micro_usd_per_million)
  };
  if (!Number.isSafeInteger(pricing.inputRateMicroUsdPerMillion) || !Number.isSafeInteger(pricing.outputRateMicroUsdPerMillion)) {
    throw Object.assign(new Error("Tarification serveur du modèle invalide."), { statusCode: 503 });
  }

  const estimatedInput = Math.max(1, Buffer.byteLength(serialized, "utf8"));
  const estimatedCost = Math.ceil(calculateAiUsageCost({ inputTokens: estimatedInput, outputTokens: maxOutputTokens, pricing }) * 1.2);
  const pricingSnapshot = { ...pricing, pricingVersion: config.pricing_version, reservationBufferPercent:20, capturedAt: new Date().toISOString() };
  let reservationId;
  try {
    const reserved = await database.unsafe(
      "SELECT public.reserve_ai_usage_for_provider($1::uuid,$2::text,$3::text,$4::bigint,$5::uuid,$6::jsonb) AS reservation_id",
      [agentId, provider, model, estimatedCost, missionId, JSON.stringify(pricingSnapshot)]
    );
    reservationId = reserved[0]?.reservation_id;
    if (!reservationId) throw new Error("AI usage reservation was not created.");
  } catch (error) {
    const message = String(error?.message ?? "");
    const denied = /budget exceeded|budget is disabled|usage is disabled|not allowed for this agent|model is not allowed|provider or provider budget is disabled|model or model budget is disabled|agent model budget is disabled/i.test(message);
    throw Object.assign(new Error(denied ? "Appel IA refusé par les quotas ou la politique." : "Le contrôle budgétaire IA est temporairement indisponible."), {
      statusCode: denied ? 429 : 503, cause: error
    });
  }

  const startedAt = Date.now();
  let result;
  try {
    result = await invokeProvider({ provider, model, input, maxOutputTokens, apiKey, fetchImpl });
  } catch (error) {
    const latencyMs = Math.max(0, Date.now() - startedAt);
    const ambiguous = error?.statusCode === 504 || error?.providerCode === "provider_unreachable";
    let reservationReleased = false;
    if (!ambiguous) {
      try {
        await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]);
        reservationReleased = true;
      } catch {}
    }
    const needsReconciliation = ambiguous || !reservationReleased;
    let attemptLogged = false;
    try {
      await recordAttempt(database, {
        agentId, missionId, provider, model,
        requestReference: `${provider}:${reservationId}`,
        status: needsReconciliation ? "reconciliation_required" : "failed",
        httpStatus: error?.httpStatus ?? null,
        providerErrorCode: error?.providerCode ?? "provider_error",
        latencyMs,
        errorSummary: "Provider request failed: " + String(error?.providerCode ?? "provider_error").slice(0,120)
      });
      attemptLogged = true;
    } catch {}
    const retryable = error?.httpStatus === 429 || (Number(error?.httpStatus) >= 500 && Number(error?.httpStatus) !== 504);
    if (!needsReconciliation && attemptLogged && retryable && allowFailover && route.policy?.failover_enabled && route.policy.fallback_provider && route.policy.fallback_model) {
      return runAiForAgent({
        ...options,provider:route.policy.fallback_provider,model:route.policy.fallback_model,
        allowFailover:false
      });
    }
    throw error;
  }

  const latencyMs = Math.max(0, Date.now() - startedAt);
  const inputCost = calculateAiUsageCost({ inputTokens: result.inputTokens, outputTokens: 0, pricing });
  const outputCost = calculateAiUsageCost({ inputTokens: 0, outputTokens: result.outputTokens, pricing });
  const requestReference = `${provider}:${result.id || reservationId}`;
  try {
    await database.unsafe(
      "SELECT public.settle_ai_usage_for_provider($1::uuid,$2::bigint,$3::bigint,$4::bigint,$5::bigint,$6::text,$7::integer,$8::text)",
      [reservationId, result.inputTokens, result.outputTokens, inputCost, outputCost, result.id, latencyMs, normalizedCategory]
    );
  } catch (error) {
    await recordAttempt(database, {
      agentId, missionId, provider, model, requestReference,
      status: "reconciliation_required", latencyMs,
      providerErrorCode: "settlement_failed",
      errorSummary: "Provider response received; usage settlement requires reconciliation."
    }).catch(() => {});
    throw Object.assign(new Error("Appel IA réussi, mais comptabilisation à réconcilier."), { statusCode: 503, reservationId, cause: error });
  }

  await recordAttempt(database, {
    agentId, missionId, provider, model, requestReference,
    status: "succeeded", latencyMs, httpStatus: 200
  }).catch(() => {});

  return Object.freeze({
    id: result.id, provider, model: result.model, text: result.text,
    usage: Object.freeze({
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      costMicroUsd: inputCost + outputCost,
      latencyMs
    })
  });
}
