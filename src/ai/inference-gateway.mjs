import { runOpenAiForAgent } from "./openai-runtime.mjs";
import { calculateAiUsageCost } from "./usage-governor.mjs";
import { estimateInputTokenUpperBound } from "./token-estimate.mjs";

function unavailable(message, statusCode = 503) {
  return Object.assign(new Error(message), { statusCode });
}

/**
 * Provider-neutral inference contract. V1 deliberately enables only OpenAI,
 * whose runtime already reserves, settles and idempotently records usage.
 * This gateway does not execute tools.
 */
export function createInferenceGateway({
  enabled = false,
  allowedModels = [],
  runOpenAi = runOpenAiForAgent,
  runtimeOptions = {}
} = {}) {
  if (!Array.isArray(allowedModels) || allowedModels.length === 0 ||
      allowedModels.some(model => typeof model !== "string" || !model.trim())) {
    throw new TypeError("An explicit server-side model allowlist is required.");
  }
  if (typeof runOpenAi !== "function") throw new TypeError("An OpenAI inference implementation is required.");
  const models = new Set(allowedModels);
  const pricingByModel = runtimeOptions.pricingByModel ?? {};

  return Object.freeze({
    estimateCost({ model, input, maxOutputTokens }) {
      if (!models.has(model)) throw unavailable("Model is not allowed by server configuration.", 403);
      const pricing = pricingByModel[model];
      if (!pricing) throw unavailable("Model pricing is not configured.");
      let inputTokens;
      try { inputTokens = estimateInputTokenUpperBound(input); }
      catch { throw unavailable("Invalid inference input.", 400); }
      return calculateAiUsageCost({ inputTokens, outputTokens: maxOutputTokens, pricing });
    },
    async run({ provider = "openai", ...request }) {
      if (enabled !== true) throw unavailable("Le moteur de raisonnement est désactivé.");
      if (provider !== "openai") throw unavailable("Seul OpenAI est autorisé pour la première version.", 403);
      if (!models.has(request.model)) throw unavailable("Ce modèle n'est pas autorisé par la configuration serveur.", 403);
      return runOpenAi({ ...runtimeOptions, ...request });
    }
  });
}
