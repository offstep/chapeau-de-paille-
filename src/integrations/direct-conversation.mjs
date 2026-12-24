const MAX_PROMPT_CHARS = 16000;
const MAX_OUTPUT_TOKENS = 2048;

export function validateDirectMessage(input) {
  const message = typeof input?.message === "string" ? input.message.trim() : "";
  if (!message || message.length > MAX_PROMPT_CHARS) {
    throw Object.assign(new Error("Le message doit contenir entre 1 et 16 000 caractères."), { statusCode: 400 });
  }
  return { message, maxOutputTokens: MAX_OUTPUT_TOKENS };
}

export function validateIdempotencyKey(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 128 || !/^[a-zA-Z0-9._:-]+$/.test(value)) {
    throw Object.assign(new Error("Une clé Idempotency-Key valide est obligatoire."), { statusCode: 400 });
  }
  return value;
}

export function getDirectAiBudgetConfig(env = process.env) {
  const limit = Number(env.DIRECT_AI_MONTHLY_BUDGET_MICRO_USD);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw Object.assign(new Error("Plafond mensuel direct IA non configuré. Définissez DIRECT_AI_MONTHLY_BUDGET_MICRO_USD côté serveur."), { statusCode: 503 });
  }
  let pricing;
  try { pricing = JSON.parse(env.DIRECT_AI_MODEL_PRICING_JSON ?? ""); }
  catch { pricing = null; }
  if (!pricing || typeof pricing !== "object" || Array.isArray(pricing)) {
    throw Object.assign(new Error("Tarification directe IA non configurée. Définissez DIRECT_AI_MODEL_PRICING_JSON côté serveur."), { statusCode: 503 });
  }
  return { monthlyLimitMicroUsd: limit, pricing };
}

export function estimateDirectCostMicroUsd({ providerId, model, prompt, maxOutputTokens, pricing }) {
  const rates = pricing[`${providerId}:${model}`];
  if (!rates || !Number.isSafeInteger(rates.inputRateMicroUsdPerMillion) ||
      !Number.isSafeInteger(rates.outputRateMicroUsdPerMillion) ||
      rates.inputRateMicroUsdPerMillion < 0 || rates.outputRateMicroUsdPerMillion < 0 ||
      (rates.inputRateMicroUsdPerMillion === 0 && rates.outputRateMicroUsdPerMillion === 0)) {
    throw Object.assign(new Error("Tarification vérifiée absente pour ce modèle. Aucun appel n'a été lancé."), { statusCode: 503 });
  }
  // Conservative reservation: assume up to one input token per character.
  const estimatedInputTokens = Math.max(1, prompt.length);
  const estimated = Math.ceil(
    (estimatedInputTokens * rates.inputRateMicroUsdPerMillion +
      maxOutputTokens * rates.outputRateMicroUsdPerMillion) / 1_000_000
  );
  if (!Number.isSafeInteger(estimated)) {
    throw Object.assign(new Error("Estimation de coût hors limites. Vérifiez la tarification configurée."), { statusCode: 503 });
  }
  return { estimatedCostMicroUsd: Math.max(1, estimated), rates, estimatedInputTokens };
}

export function normalizeDirectUsage(providerId, usage) {
  if (!usage || typeof usage !== "object") return null;
  const inputTokens = Number(usage.input_tokens ?? usage.prompt_tokens ?? usage.promptTokenCount);
  const outputTokens = Number(usage.output_tokens ?? usage.completion_tokens ?? usage.candidatesTokenCount);
  if (!Number.isSafeInteger(inputTokens) || inputTokens < 0 ||
      !Number.isSafeInteger(outputTokens) || outputTokens < 0) return null;
  return { providerId, inputTokens, outputTokens };
}

export function calculateDirectActualCost(usage, rates) {
  if (!usage) return null;
  const actual = Math.ceil((usage.inputTokens * rates.inputRateMicroUsdPerMillion +
    usage.outputTokens * rates.outputRateMicroUsdPerMillion) / 1_000_000);
  return Number.isSafeInteger(actual) ? actual : null;
}
