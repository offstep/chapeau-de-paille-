import { getIntegrationAdapter } from "../integrations/adapter-registry.mjs";
import { evaluateApinexModelAccess } from "../domain/apinex-model-policy.mjs";
import { decryptSecret } from "../integrations/secret-vault.mjs";
import { getDirectAiPricingConfig, estimateDirectCostMicroUsd, normalizeDirectUsage, calculateDirectActualCost } from "../integrations/direct-conversation.mjs";
import { claimInferenceRequest, finishInferenceRequest, hashInferenceRequest, markInferenceRequest } from "./idempotency.mjs";

export async function runConnectedProviderForAgent({ agentId, missionId, connectionId, providerId, model, input, maxOutputTokens = 2048, idempotencyKey, database, env = process.env }) {
  const prompt = typeof input === "string" ? input : JSON.stringify(input);
  if (!connectionId || !providerId || !model || !prompt || prompt.length > 16000) throw Object.assign(new Error("Configuration fournisseur de mission invalide."), { statusCode: 400 });
  if (providerId !== "apinex") throw Object.assign(new Error("Politique APInex-only : les fournisseurs IA directs sont interdits pour les missions."), { statusCode: 403 });
  const rows = await database.unsafe("SELECT c.id,c.provider_id,c.status,c.last_tested_at,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1", [connectionId]);
  const connection = rows[0];
  if (!connection || connection.provider_id !== providerId || connection.status !== "connected" || !connection.last_tested_at || !connection.secret_ref || !connection.ciphertext) throw Object.assign(new Error("La connexion fournisseur choisie n'est plus active ou vérifiée."), { statusCode: 409 });
  if (providerId.startsWith("custom-")) {
    const { enforceIntegrationRateLimit } = await import("../security/integration-rate-limit.mjs");
    await enforceIntegrationRateLimit(database, { actorId: "agent:" + agentId, connectionId, action: "direct" });
  }
  const pricingRows = await database.unsafe("SELECT enabled FROM api_pricing_settings WHERE singleton=true LIMIT 1");
  const pricingEnabled = pricingRows[0]?.enabled === true;
  const estimate = pricingEnabled
    ? estimateDirectCostMicroUsd({ providerId, model, prompt, maxOutputTokens, pricing: getDirectAiPricingConfig(env).pricing })
    : null;
  const adapter = getIntegrationAdapter(providerId);
  if (typeof adapter?.listModels !== "function" || typeof adapter?.execute !== "function") throw Object.assign(new Error("L'adaptateur de ce fournisseur ne prend pas en charge l'exécution de missions."), { statusCode: 501 });
  const secret = decryptSecret(connection, env);
  let models;
  try {
    models = await adapter.listModels({ secret, connection: { id: connectionId, providerId } });
  } catch (error) {
    throw Object.assign(error, { providerStage: "model_catalogue" });
  }
  const selectedModel = models.find(item => item.id === model);
  if (!selectedModel) throw Object.assign(new Error("Le modèle choisi n'est plus disponible dans le catalogue APInex."), { statusCode: 409 });
  const paidAuthorizationRows = await database.unsafe(
    "SELECT paid_models_enabled FROM apinex_model_authorization WHERE singleton=true LIMIT 1"
  );
  const paidModelsEnabled = paidAuthorizationRows[0]?.paid_models_enabled === true;
  const admission = evaluateApinexModelAccess({
    providerId,
    model: selectedModel,
    paidModelsEnabled
  });
  if (!admission.allowed) {
    throw Object.assign(new Error(admission.reason === "paid_models_disabled"
      ? "Les modèles payants APInex sont désactivés par le Président."
      : admission.reason === "paid_spending_controls_unavailable"
        ? "Appel payant bloqué : les contrôles de solde, de budget et de rapprochement APInex ne sont pas encore raccordés."
        : "Le modèle n'est pas autorisé par la politique APInex-only."), { statusCode: 403 });
  }
  const claim = await claimInferenceRequest(database, { agentId, idempotencyKey, requestHash: hashInferenceRequest({ model: providerId + ":" + model, input: prompt, maxOutputTokens, missionId }) });
  if (claim.kind === "replay") return claim.response;
  let outcome;
  try {
    outcome = await adapter.execute({ toolKey: "generate_text", input: { prompt, model, maxOutputTokens }, secret, connection: { id: connectionId, providerId } });
  } catch (error) {
    const providerStatusCode = Number(error?.statusCode);
    const definiteRejection = Number.isInteger(providerStatusCode) && providerStatusCode >= 400 && providerStatusCode < 500;
    const diagnosticCode = typeof error?.code === "string" && /^[A-Z0-9_]{2,64}$/.test(error.code)
      ? error.code
      : null;
    if (definiteRejection) {
      await markInferenceRequest(database, claim.id, "failed", "provider_rejected");
      throw Object.assign(new Error("Le fournisseur a refusé la requête : " + String(error?.message ?? "requête non acceptée").slice(0, 180)), {
        statusCode: 502, providerRejected: true, providerStatusCode, diagnosticCode, providerStage: "generation"
      });
    }
    await markInferenceRequest(database, claim.id, "ambiguous", "provider_outcome_uncertain");
    throw Object.assign(new Error("Réponse fournisseur incertaine. La mission est bloquée pour éviter un second appel facturable."), {
      statusCode: 503, idempotencyRequestId: claim.id, providerStatusCode: Number.isInteger(providerStatusCode) ? providerStatusCode : null, diagnosticCode, providerStage: "generation"
    });
  }
  if (outcome?.ok !== true || typeof outcome.output?.text !== "string" || !outcome.output.text.trim()) {
    const definite = Number.isInteger(outcome?.statusCode) && outcome.statusCode >= 400 && outcome.statusCode < 500;
    await markInferenceRequest(database, claim.id, definite ? "failed" : "ambiguous", definite ? "provider_rejected" : "provider_response_uncertain");
    throw Object.assign(new Error(String(outcome?.message ?? "Le fournisseur n'a pas confirmé de réponse exploitable.").slice(0, 240)), {
      statusCode: definite ? 502 : 503,
      ...(definite ? { providerRejected: true, providerStatusCode: outcome.statusCode } : { idempotencyRequestId: claim.id })
    });
  }
  const usage = normalizeDirectUsage(providerId, outcome.usage);
  const actualCostMicroUsd = pricingEnabled && usage ? calculateDirectActualCost(usage, estimate.rates) : null;
  if (pricingEnabled && actualCostMicroUsd === null) {
    await markInferenceRequest(database, claim.id, "ambiguous", "provider_usage_missing");
    throw Object.assign(new Error("Le fournisseur n'a pas fourni de consommation vérifiable. La mission est bloquée pour éviter une facturation non rapprochée."), { statusCode: 503, idempotencyRequestId: claim.id });
  }
  const response = {
    id: outcome.diagnostic?.responseId ?? null, model, provider: providerId,
    text: outcome.output.text.slice(0, 24000),
    usage: { provider: providerId, inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null, costMicroUsd: actualCostMicroUsd }
  };
  await finishInferenceRequest(database, claim.id, { response, providerRequestId: response.id });
  return response;
}
