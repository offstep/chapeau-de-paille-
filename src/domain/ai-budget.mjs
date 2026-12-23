const CURRENCIES = new Set(["EUR", "USD", "XOF"]);
const IDENTIFIER = /^[a-zA-Z0-9._:-]{1,160}$/;
const SCALE = 100_000_000n;
const MILLION = 1_000_000n;

function decimalToScaled(value, field) {
  const raw = typeof value === "number" ? String(value) : value;
  if (typeof raw !== "string" || !/^(?:0|[1-9]\\d{0,9})(?:\\.\\d{1,8})?$/.test(raw)) {
    throw Object.assign(new Error(`${field} doit être un montant décimal positif ou nul avec au plus 8 décimales.`), { statusCode: 400 });
  }
  const [whole, fraction = ""] = raw.split(".");
  return BigInt(whole) * SCALE + BigInt(fraction.padEnd(8, "0"));
}

function scaledToDecimal(value) {
  const whole = value / SCALE;
  const fraction = String(value % SCALE).padStart(8, "0");
  return `${whole}.${fraction}`;
}

export function validateAiBudgetQuoteInput(input = {}) {
  const provider = typeof input.provider === "string" ? input.provider.trim() : "";
  const model = typeof input.model === "string" ? input.model.trim() : "";
  if (!IDENTIFIER.test(provider) || !IDENTIFIER.test(model)) {
    throw Object.assign(new Error("Fournisseur et modèle IA invalides."), { statusCode: 400 });
  }
  for (const field of ["maxInputTokens", "maxOutputTokens"]) {
    if (!Number.isSafeInteger(input[field]) || input[field] < 0 || input[field] > 2_000_000) {
      throw Object.assign(new Error(`${field} doit être un entier compris entre 0 et 2 000 000.`), { statusCode: 400 });
    }
  }
  const currency = String(input.currency ?? "").toUpperCase();
  if (!CURRENCIES.has(currency)) throw Object.assign(new Error("Devise IA non prise en charge."), { statusCode: 400 });
  const requestReference = typeof input.requestReference === "string" ? input.requestReference.trim() : "";
  if (requestReference.length < 8 || requestReference.length > 200) {
    throw Object.assign(new Error("Une référence unique de réservation est obligatoire."), { statusCode: 400 });
  }
  return Object.freeze({
    provider, model, maxInputTokens: input.maxInputTokens,
    maxOutputTokens: input.maxOutputTokens, currency, requestReference,
    agentId: input.agentId ?? null, runId: input.runId ?? null, workItemId: input.workItemId ?? null
  });
}

export function calculateAiMaximumCost({ maxInputTokens, maxOutputTokens, inputPricePerMillion, outputPricePerMillion } = {}) {
  for (const [field, value] of Object.entries({maxInputTokens,maxOutputTokens})) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${field} invalide.`);
  }
  const inputRate = decimalToScaled(String(inputPricePerMillion), "inputPricePerMillion");
  const outputRate = decimalToScaled(String(outputPricePerMillion), "outputPricePerMillion");
  const ceilDiv = (numerator, denominator) => (numerator + denominator - 1n) / denominator;
  const inputCost = ceilDiv(BigInt(maxInputTokens) * inputRate, MILLION);
  const outputCost = ceilDiv(BigInt(maxOutputTokens) * outputRate, MILLION);
  return scaledToDecimal(inputCost + outputCost);
}

export function validateAiPricingRecord(input = {}) {
  const provider = typeof input.provider === "string" ? input.provider.trim() : "";
  const model = typeof input.model === "string" ? input.model.trim() : "";
  if (!IDENTIFIER.test(provider) || !IDENTIFIER.test(model)) throw new Error("Fournisseur ou modèle invalide.");
  const currency = String(input.currency ?? "").toUpperCase();
  if (!CURRENCIES.has(currency)) throw new Error("Devise de tarification invalide.");
  decimalToScaled(String(input.inputPricePerMillion), "inputPricePerMillion");
  decimalToScaled(String(input.outputPricePerMillion), "outputPricePerMillion");
  return {provider,model,currency,inputPricePerMillion:String(input.inputPricePerMillion),outputPricePerMillion:String(input.outputPricePerMillion)};
}
