import { calculateAiUsageCost } from "./usage-governor.mjs";
import {
  attachInferenceReservation,
  claimInferenceRequest,
  finishInferenceRequest,
  hashInferenceRequest,
  markInferenceRequest,
  validateIdempotencyKey
} from "./idempotency.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_INPUT_BYTES = 96 * 1024;

function validateRequest({ agentId, model, input, maxOutputTokens, missionId }) {
  if (typeof agentId !== "string" || !UUID.test(agentId)) throw Object.assign(new Error("Identité d'agent invalide."), { statusCode: 403 });
  if (typeof model !== "string" || !model.trim() || model.length > 160) throw Object.assign(new Error("Modèle requis ou invalide."), { statusCode: 400 });
  if (missionId !== null && missionId !== undefined && (typeof missionId !== "string" || !UUID.test(missionId))) throw Object.assign(new Error("Mission invalide."), { statusCode: 400 });
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw Object.assign(new Error("maxOutputTokens doit être compris entre 1 et 8192."), { statusCode: 400 });
  if (!(typeof input === "string" || Array.isArray(input) || (input && typeof input === "object"))) throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 });
  let serialized;
  try { serialized = JSON.stringify(input); } catch { throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 }); }
  if (Buffer.byteLength(serialized, "utf8") > MAX_INPUT_BYTES) throw Object.assign(new Error("Entrée IA trop volumineuse."), { statusCode: 413 });
  return serialized;
}

function extractText(response) {
  if (typeof response.output_text === "string") return response.output_text;
  const parts = [];
  for (const item of response.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.type === "output_text" && typeof content.text === "string") parts.push(content.text);
    }
  }
  return parts.join("\n");
}

async function safelyMark(database, id, status, code) {
  try { await markInferenceRequest(database,id,status,code); } catch { /* retain the durable processing lock; never redispatch */ }
}

/**
 * Paid inference is single-dispatch per (agentId, idempotencyKey). Ambiguous
 * provider outcomes remain blocked for operator reconciliation; they are never
 * retried automatically because a second dispatch could be billed twice.
 */
export async function runOpenAiForAgent({
  agentId, missionId = null, model, input, maxOutputTokens = 2048,
  idempotencyKey, env = process.env, database, fetchImpl = fetch, pricingByModel, providerTimeoutMs = 30_000, signal = null
}) {
  if (!database || typeof database.unsafe !== "function" || typeof database.begin !== "function") throw new Error("Transactional database client unavailable.");
  if (signal?.aborted) throw Object.assign(new Error("Execution stopped before provider dispatch."), { statusCode: 499 });
  const serialized = validateRequest({ agentId, missionId, model, input, maxOutputTokens });
  const key = validateIdempotencyKey(idempotencyKey);
  const apiKey = env.OPENAI_API_KEY;
  if (typeof apiKey !== "string" || !apiKey) throw Object.assign(new Error("OPENAI_API_KEY is not configured."), { statusCode: 503 });
  const pricing = pricingByModel?.[model];
  if (!pricing) throw Object.assign(new Error("Tarification du modèle absente de la configuration."), { statusCode: 503 });
  if (!Number.isSafeInteger(providerTimeoutMs) || providerTimeoutMs < 1_000 || providerTimeoutMs > 120_000) {
    throw Object.assign(new Error("Délai maximal fournisseur invalide."), { statusCode: 500 });
  }

  const requestHash = hashInferenceRequest({ model, input, maxOutputTokens, missionId });
  const claim = await claimInferenceRequest(database,{agentId,idempotencyKey:key,requestHash});
  if (claim.kind === "replay") return Object.freeze(claim.response);

  // One byte per input token is a conservative text-only ceiling. Actual usage
  // returned by OpenAI is authoritative for settlement.
  const inputEstimate = Math.max(1, Buffer.byteLength(serialized, "utf8"));
  const estimatedCost = calculateAiUsageCost({ inputTokens: inputEstimate, outputTokens: maxOutputTokens, pricing });
  let reservationId;
  try {
    reservationId = await database.begin(async transaction => {
      const reserved = await transaction.unsafe(
        "SELECT public.reserve_ai_usage($1::uuid,$2::text,$3::bigint,$4::uuid) AS reservation_id",
        [agentId, model, estimatedCost, missionId]
      );
      const createdReservationId = reserved[0]?.reservation_id;
      if (!createdReservationId) throw new Error("AI usage reservation was not created.");
      await attachInferenceReservation(transaction,claim.id,createdReservationId);
      return createdReservationId;
    });
  } catch (error) {
    await safelyMark(database,claim.id,"failed","reservation_failed");
    const message = String(error?.message ?? "");
    const denied = /budget exceeded|budget is disabled|usage is disabled|not allowed for this agent|model is not allowed/i.test(message);
    throw Object.assign(new Error(denied ? "Appel IA refusé par les quotas ou la politique." : "Le contrôle budgétaire IA est temporairement indisponible."), {
      statusCode: denied ? 429 : 503, cause: error
    });
  }

  let http;
  try {
    http = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model, input, max_output_tokens: maxOutputTokens, store: false }),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(providerTimeoutMs)]) : AbortSignal.timeout(providerTimeoutMs)
    });
  } catch (error) {
    await safelyMark(database,claim.id,"ambiguous","provider_transport_ambiguous");
    throw Object.assign(new Error("Résultat fournisseur incertain : réservation conservée pour rapprochement. Ne relancez pas avec une nouvelle clé."), {
      statusCode: 503, reservationId, idempotencyRequestId: claim.id, cause: error
    });
  }

  if (!http.ok) {
    const detail = await http.json().catch(() => ({}));
    const definitiveFailure = http.status >= 400 && http.status < 500 && http.status !== 408;
    if (definitiveFailure) {
      try {
        await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]);
        await safelyMark(database,claim.id,"failed",detail?.error?.code || `provider_http_${http.status}`);
      } catch (error) {
        await safelyMark(database,claim.id,"ambiguous","provider_rejected_release_failed");
        throw Object.assign(new Error("Le fournisseur a rejeté la demande, mais la libération budgétaire doit être rapprochée."), {
          statusCode: 503, reservationId, idempotencyRequestId: claim.id, cause: error
        });
      }
    } else {
      await safelyMark(database,claim.id,"ambiguous",`provider_http_${http.status}`);
    }
    throw Object.assign(new Error(detail?.error?.message || `OpenAI returned HTTP ${http.status}`), {
      statusCode: definitiveFailure ? (http.status === 429 ? 429 : 502) : 503,
      providerCode: detail?.error?.code || detail?.error?.type || "provider_error",
      ...(definitiveFailure ? {} : { reservationId, idempotencyRequestId: claim.id })
    });
  }

  let providerResponse;
  try {
    providerResponse = await http.json();
  } catch (error) {
    await safelyMark(database,claim.id,"ambiguous","provider_success_body_unreadable");
    throw Object.assign(new Error("Réponse fournisseur illisible : réservation conservée pour rapprochement."), {
      statusCode: 503, reservationId, idempotencyRequestId: claim.id, cause: error
    });
  }

  const inputTokens = providerResponse.usage?.input_tokens;
  const outputTokens = providerResponse.usage?.output_tokens;
  if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens)) {
    await safelyMark(database,claim.id,"ambiguous","provider_usage_missing");
    throw Object.assign(new Error("Usage OpenAI absent : réservation conservée pour rapprochement."), {
      statusCode: 502, reservationId, idempotencyRequestId: claim.id
    });
  }

  const inputCost = calculateAiUsageCost({ inputTokens, outputTokens: 0, pricing });
  const outputCost = calculateAiUsageCost({ inputTokens: 0, outputTokens, pricing });
  const requestId = providerResponse.id || null;
  try {
    await database.unsafe(
      "SELECT public.settle_ai_usage_reservation($1::uuid,$2::bigint,$3::bigint,$4::bigint,$5::bigint,$6::text)",
      [reservationId, inputTokens, outputTokens, inputCost, outputCost, requestId]
    );
  } catch (error) {
    await safelyMark(database,claim.id,"ambiguous","provider_settlement_failed");
    throw Object.assign(new Error("Appel OpenAI réussi, mais comptabilisation à réconcilier."), {
      statusCode: 503, reservationId, idempotencyRequestId: claim.id, cause: error
    });
  }

  const result = Object.freeze({
    id: providerResponse.id,
    model: providerResponse.model || model,
    text: extractText(providerResponse),
    usage: Object.freeze({ inputTokens, outputTokens, costMicroUsd: inputCost + outputCost })
  });
  try {
    await finishInferenceRequest(database,claim.id,{response:result,providerRequestId:requestId});
  } catch (error) {
    // The provider call and ledger settlement already happened. Keep this key
    // blocked rather than allowing a retry to dispatch another paid request.
    throw Object.assign(new Error("Appel et comptabilisation effectués, mais la réponse idempotente doit être rétablie."), {
      statusCode: 503, reservationId, idempotencyRequestId: claim.id, cause: error
    });
  }
  return result;
}
