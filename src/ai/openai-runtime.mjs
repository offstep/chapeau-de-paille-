import { calculateAiUsageCost } from "./usage-governor.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_INPUT_BYTES = 96 * 1024;

function validateRequest({ agentId, model, input, maxOutputTokens, missionId }) {
  if (typeof agentId !== "string" || !UUID.test(agentId)) throw Object.assign(new Error("Identité d'agent invalide."), { statusCode: 403 });
  if (typeof model !== "string" || !model.trim()) throw Object.assign(new Error("Modèle requis."), { statusCode: 400 });
  if (missionId !== null && missionId !== undefined && (typeof missionId !== "string" || !UUID.test(missionId))) throw Object.assign(new Error("Mission invalide."), { statusCode: 400 });
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw Object.assign(new Error("maxOutputTokens doit être compris entre 1 et 8192."), { statusCode: 400 });
  if (!(typeof input === "string" || Array.isArray(input) || (input && typeof input === "object"))) throw Object.assign(new Error("Entrée IA invalide."), { statusCode: 400 });
  const serialized = JSON.stringify(input);
  if (Buffer.byteLength(serialized, "utf8") > MAX_INPUT_BYTES) throw Object.assign(new Error("Entrée IA trop volumineuse."), { statusCode: 413 });
  return serialized;
}

function estimateInputTokens(serialized) {
  // Conservative text-only estimate; provider usage is authoritative after completion.
  return Math.max(1, Buffer.byteLength(serialized, "utf8"));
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

/**
 * Central OpenAI Responses API call. Agent identity must come from trusted auth,
 * never from request JSON. Quota reservation/settlement are DB-side atomic functions.
 */
export async function runOpenAiForAgent({
  agentId, missionId = null, model, input, maxOutputTokens = 2048,
  env = process.env, database, fetchImpl = fetch, pricingByModel
}) {
  if (!database || typeof database.unsafe !== "function") throw new Error("Database client unavailable.");
  const serialized = validateRequest({ agentId, missionId, model, input, maxOutputTokens });
  const apiKey = env.OPENAI_API_KEY;
  if (typeof apiKey !== "string" || !apiKey) throw new Error("OPENAI_API_KEY is not configured.");
  const pricing = pricingByModel?.[model];
  if (!pricing) throw Object.assign(new Error("Tarification du modèle absente de la configuration."), { statusCode: 503 });

  const inputEstimate = estimateInputTokens(serialized);
  const estimatedCost = calculateAiUsageCost({
    inputTokens: inputEstimate, outputTokens: maxOutputTokens, pricing
  });

  let reservationId;
  try {
    const reserved = await database.unsafe(
      "SELECT public.reserve_ai_usage($1::uuid,$2::text,$3::bigint,$4::uuid) AS reservation_id",
      [agentId, model, estimatedCost, missionId]
    );
    reservationId = reserved[0]?.reservation_id;
    if (!reservationId) throw new Error("AI usage reservation was not created.");
  } catch (error) {
    const message = String(error?.message ?? "");
    const denied = /quota exceeded|budget is disabled|not allowed for this agent/i.test(message);
    throw Object.assign(new Error(denied ? "Appel IA refusé par les quotas ou la politique." : "Le contrôle budgétaire IA est temporairement indisponible."), {
      statusCode: denied ? 429 : 503,
      cause: error
    });
  }

  let providerResponse;
  try {
    const http = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model, input, max_output_tokens: maxOutputTokens })
    });
    if (!http.ok) {
      const detail = await http.json().catch(() => ({}));
      const error = Object.assign(new Error(detail?.error?.message || `OpenAI returned HTTP ${http.status}`), {
        statusCode: http.status === 429 ? 429 : 502,
        providerCode: detail?.error?.code || detail?.error?.type || "provider_error"
      });
      throw error;
    }
    providerResponse = await http.json();
  } catch (error) {
    await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]).catch(() => {});
    throw error;
  }

  const inputTokens = providerResponse.usage?.input_tokens;
  const outputTokens = providerResponse.usage?.output_tokens;
  if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens)) {
    // Keep the reservation open for reconciliation: provider may already have billed this call.
    throw Object.assign(new Error("Usage OpenAI absent : réservation conservée pour rapprochement."), { statusCode: 502, reservationId });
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
    // Provider completed successfully; do not release. Leave a recoverable reservation.
    throw Object.assign(new Error("Appel OpenAI réussi, mais comptabilisation à réconcilier."), { statusCode: 503, reservationId, cause: error });
  }

  return Object.freeze({
    id: providerResponse.id,
    model: providerResponse.model || model,
    text: extractText(providerResponse),
    usage: Object.freeze({ inputTokens, outputTokens, costMicroUsd: inputCost + outputCost })
  });
}
