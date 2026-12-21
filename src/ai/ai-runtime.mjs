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

async function recordAttempt(database, { agentId, missionId, provider, model, requestReference, status, httpStatus = null, providerErrorCode = null, latencyMs = null, errorSummary = null }) {
  await database.unsafe(
    `INSERT INTO ai_provider_attempts(agent_id,mission_id,provider,model,request_reference,status,http_status,provider_error_code,latency_ms,error_summary)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(request_reference) DO NOTHING`,
    [agentId, missionId, provider, model, requestReference, status, httpStatus, providerErrorCode, latencyMs, errorSummary]
  );
}

export async function runAiForAgent({
  agentId, missionId = null, provider = "openai", model, input,
  maxOutputTokens = 2048, requestCategory = null,
  env = process.env, database, fetchImpl = fetch
}) {
  if (!database || typeof database.unsafe !== "function") throw new Error("Database client unavailable.");
  const serialized = validateRequest({ agentId, missionId, provider, model, input, maxOutputTokens, requestCategory });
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
  const estimatedCost = calculateAiUsageCost({ inputTokens: estimatedInput, outputTokens: maxOutputTokens, pricing });
  const pricingSnapshot = { ...pricing, pricingVersion: config.pricing_version, capturedAt: new Date().toISOString() };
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
    const denied = /budget exceeded|budget is disabled|usage is disabled|not allowed for this agent|model is not allowed/i.test(message);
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
    if (!ambiguous) {
      await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]).catch(() => {});
    }
    await recordAttempt(database, {
      agentId, missionId, provider, model,
      requestReference: `${provider}:${reservationId}`,
      status: ambiguous ? "reconciliation_required" : "failed",
      httpStatus: error?.httpStatus ?? null,
      providerErrorCode: error?.providerCode ?? "provider_error",
      latencyMs,
      errorSummary: "Provider request failed: " + String(error?.providerCode ?? "provider_error").slice(0,120)
    }).catch(() => {});
    throw error;
  }

  const latencyMs = Math.max(0, Date.now() - startedAt);
  const inputCost = calculateAiUsageCost({ inputTokens: result.inputTokens, outputTokens: 0, pricing });
  const outputCost = calculateAiUsageCost({ inputTokens: 0, outputTokens: result.outputTokens, pricing });
  const requestReference = `${provider}:${result.id || reservationId}`;
  try {
    await database.unsafe(
      "SELECT public.settle_ai_usage_for_provider($1::uuid,$2::bigint,$3::bigint,$4::bigint,$5::bigint,$6::text,$7::integer,$8::text)",
      [reservationId, result.inputTokens, result.outputTokens, inputCost, outputCost, result.id, latencyMs, requestCategory]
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
