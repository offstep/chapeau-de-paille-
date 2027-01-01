import { getIntegrationAdapter } from "../integrations/adapter-registry.mjs";
import { decryptSecret } from "../integrations/secret-vault.mjs";
import { estimateDirectCostMicroUsd, normalizeDirectUsage } from "../integrations/direct-conversation.mjs";
import { attachInferenceReservation, claimInferenceRequest, finishInferenceRequest, hashInferenceRequest, markInferenceRequest } from "./idempotency.mjs";

function pricingConfig(env) {
  let pricing;
  try { pricing = JSON.parse(env.DIRECT_AI_MODEL_PRICING_JSON ?? ""); } catch { pricing = null; }
  if (!pricing || typeof pricing !== "object" || Array.isArray(pricing)) throw Object.assign(new Error("Tarification IA fournisseur non configurée."), { statusCode: 503 });
  return pricing;
}

export async function runConnectedProviderForAgent({ agentId, missionId, connectionId, providerId, model, input, maxOutputTokens = 2048, idempotencyKey, database, env = process.env }) {
  const prompt = typeof input === "string" ? input : JSON.stringify(input);
  if (!connectionId || !providerId || !model || !prompt || prompt.length > 16000) throw Object.assign(new Error("Configuration fournisseur de mission invalide."), { statusCode: 400 });
  const rows = await database.unsafe("SELECT c.id,c.provider_id,c.status,c.last_tested_at,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1", [connectionId]);
  const connection = rows[0];
  if (!connection || connection.provider_id !== providerId || connection.status !== "connected" || !connection.last_tested_at || !connection.secret_ref || !connection.ciphertext) throw Object.assign(new Error("La connexion fournisseur choisie n'est plus active ou vérifiée."), { statusCode: 409 });
  if (providerId.startsWith("custom-")) {
    const { enforceIntegrationRateLimit } = await import("../security/integration-rate-limit.mjs");
    await enforceIntegrationRateLimit(database, { actorId: "agent:" + agentId, connectionId, action: "direct" });
  }
  const adapter = getIntegrationAdapter(providerId);
  if (typeof adapter?.listModels !== "function" || typeof adapter?.execute !== "function") throw Object.assign(new Error("L'adaptateur de ce fournisseur ne prend pas en charge l'exécution de missions."), { statusCode: 501 });
  const secret = decryptSecret(connection, env);
  const models = await adapter.listModels({ secret, connection: { id: connectionId, providerId } });
  if (!models.some(item => item.id === model)) throw Object.assign(new Error("Le modèle choisi n'est plus disponible. Sélectionne un modèle actif."), { statusCode: 409 });
  const estimate = estimateDirectCostMicroUsd({ providerId, model, prompt, maxOutputTokens, pricing: pricingConfig(env) });
  const claim = await claimInferenceRequest(database, { agentId, idempotencyKey, requestHash: hashInferenceRequest({ model: providerId + ":" + model, input: prompt, maxOutputTokens, missionId }) });
  if (claim.kind === "replay") return claim.response;
  let reservationId;
  try {
    reservationId = await database.begin(async tx => {
      const reserved = await tx.unsafe("SELECT public.reserve_ai_usage_for_provider($1::uuid,$2::text,$3::text,$4::bigint,$5::uuid) AS reservation_id", [agentId, providerId, model, estimate.estimatedCostMicroUsd, missionId]);
      const id = reserved[0]?.reservation_id;
      if (!id) throw new Error("Réservation budgétaire IA impossible.");
      await attachInferenceReservation(tx, claim.id, id);
      return id;
    });
  } catch (error) {
    await markInferenceRequest(database, claim.id, "failed", "reservation_failed");
    const denied = /budget exceeded|budget is disabled|usage is disabled|not allowed for this agent|model is not allowed/i.test(String(error?.message ?? ""));
    throw Object.assign(new Error(denied ? "Appel IA refusé par les quotas ou la politique de l'agent." : "Le contrôle budgétaire IA est indisponible."), { statusCode: denied ? 429 : 503 });
  }
  let outcome;
  try {
    outcome = await adapter.execute({ toolKey: "generate_text", input: { prompt, model, maxOutputTokens }, secret, connection: { id: connectionId, providerId } });
  } catch (error) {
    const definite = Number.isInteger(error?.statusCode) && error.statusCode >= 400 && error.statusCode < 500;
    if (definite) {
      await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]);
      await markInferenceRequest(database, claim.id, "failed", "provider_rejected");
      throw Object.assign(new Error(String(error.message ?? "Le fournisseur a refusé la mission.").slice(0, 300)), { statusCode: error.statusCode });
    }
    await markInferenceRequest(database, claim.id, "ambiguous", "provider_outcome_uncertain");
    throw Object.assign(new Error("Réponse fournisseur incertaine. La réservation est conservée pour rapprochement ; la mission ne sera pas relancée automatiquement."), { statusCode: 503, reservationId, idempotencyRequestId: claim.id });
  }
  if (outcome?.ok !== true || typeof outcome.output?.text !== "string" || !outcome.output.text.trim()) {
    const definite = Number.isInteger(outcome?.statusCode) && outcome.statusCode >= 400 && outcome.statusCode < 500;
    if (definite) {
      await database.unsafe("SELECT public.release_ai_usage_reservation($1::uuid)", [reservationId]);
      await markInferenceRequest(database, claim.id, "failed", "provider_rejected");
      throw Object.assign(new Error(String(outcome?.message ?? "Le fournisseur a refusé la mission.").slice(0, 300)), { statusCode: 502 });
    }
    await markInferenceRequest(database, claim.id, "ambiguous", "provider_response_uncertain");
    throw Object.assign(new Error("Le fournisseur n'a pas confirmé de réponse exploitable. La réservation est conservée pour rapprochement."), { statusCode: 503, reservationId, idempotencyRequestId: claim.id });
  }
  const usage = normalizeDirectUsage(providerId, outcome.usage);
  const inputTokens = usage?.inputTokens ?? estimate.estimatedInputTokens;
  const outputTokens = usage?.outputTokens ?? maxOutputTokens;
  const inputCost = Math.ceil(inputTokens * estimate.rates.inputRateMicroUsdPerMillion / 1_000_000);
  const outputCost = Math.ceil(outputTokens * estimate.rates.outputRateMicroUsdPerMillion / 1_000_000);
  const response = { id: outcome.diagnostic?.responseId ?? null, model, provider: providerId, text: outcome.output.text.slice(0, 24000), usage: { provider: providerId, inputTokens, outputTokens, costMicroUsd: inputCost + outputCost, costIsEstimate: usage === null } };
  await database.begin(async tx => {
    await tx.unsafe("SELECT public.settle_ai_usage_reservation_for_provider($1::uuid,$2::text,$3::bigint,$4::bigint,$5::bigint,$6::bigint,$7::text)", [reservationId, providerId, inputTokens, outputTokens, inputCost, outputCost, response.id]);
    await finishInferenceRequest(tx, claim.id, { response, providerRequestId: response.id });
  });
  return response;
}
