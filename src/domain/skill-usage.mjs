const PHASES = new Set(["discovery", "loading", "execution"]);
const TOKEN_SOURCES = new Set(["provider", "estimated", "not_applicable", "unknown"]);
const CURRENCIES = new Set(["EUR", "USD", "XOF"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function tokenValue(value, field) {
  if (value === null || value === undefined) return null;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw Object.assign(new Error(`${field} doit être un entier positif ou nul.`), { statusCode: 400 });
  }
  return value;
}

export function validateSkillUsage(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw Object.assign(new Error("Un objet de consommation skill est obligatoire."), { statusCode: 400 });
  }
  if (typeof body.agentId !== "string" || !UUID.test(body.agentId)) {
    throw Object.assign(new Error("Un identifiant d'agent valide est obligatoire."), { statusCode: 400 });
  }
  if (!PHASES.has(body.phase)) {
    throw Object.assign(new Error("Phase invalide : discovery, loading ou execution."), { statusCode: 400 });
  }
  const skillId = body.skillId == null ? null : String(body.skillId).trim();
  const skillVersion = body.skillVersion == null ? null : String(body.skillVersion).trim();
  if (skillId && skillId.length > 180) throw Object.assign(new Error("Identifiant de skill trop long."), { statusCode: 400 });
  if (skillVersion && skillVersion.length > 80) throw Object.assign(new Error("Version de skill trop longue."), { statusCode: 400 });
  const tokenCountSource = body.tokenCountSource ?? "not_applicable";
  if (!TOKEN_SOURCES.has(tokenCountSource)) throw Object.assign(new Error("Source de comptage des tokens invalide."), { statusCode: 400 });
  const inputTokens = tokenValue(body.inputTokens, "inputTokens");
  const outputTokens = tokenValue(body.outputTokens, "outputTokens");
  if (tokenCountSource === "not_applicable" && (inputTokens !== null || outputTokens !== null)) {
    throw Object.assign(new Error("Une opération sans appel IA ne doit pas déclarer de tokens."), { statusCode: 400 });
  }
  const amount = body.costAmount == null ? null : String(body.costAmount);
  if (amount !== null && !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,8})?$/.test(amount)) {
    throw Object.assign(new Error("Coût skill invalide."), { statusCode: 400 });
  }
  const currency = body.currency == null ? null : String(body.currency).toUpperCase();
  if ((amount === null) !== (currency === null) || (currency !== null && !CURRENCIES.has(currency))) {
    throw Object.assign(new Error("Devise de coût invalide ou manquante."), { statusCode: 400 });
  }
  const missionId = body.missionId == null ? null : String(body.missionId);
  if (missionId && !UUID.test(missionId)) throw Object.assign(new Error("Identifiant de mission invalide."), { statusCode: 400 });
  const requestReference = typeof body.requestReference === "string" ? body.requestReference.trim() : "";
  if (requestReference.length < 4 || requestReference.length > 200) {
    throw Object.assign(new Error("Une référence unique de consommation est obligatoire."), { statusCode: 400 });
  }
  const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata) ? body.metadata : {};
  if (JSON.stringify(metadata).length > 8000) throw Object.assign(new Error("Métadonnées trop volumineuses."), { statusCode: 400 });
  return {
    agentId: body.agentId, missionId, skillId, skillVersion, phase: body.phase,
    provider: typeof body.provider === "string" ? body.provider.trim().slice(0,100) || null : null,
    model: typeof body.model === "string" ? body.model.trim().slice(0,160) || null : null,
    inputTokens, outputTokens, tokenCountSource, costAmount: amount, currency,
    requestReference, metadata
  };
}

// Normalize only provider-reported usage. Missing values stay null; never fabricate counts.
export function normalizeProviderTokenUsage(provider, raw) {
  if (!raw || typeof raw !== "object") return { inputTokens: null, outputTokens: null, tokenCountSource: "unknown" };
  const value = provider === "google-gemini"
    ? { input: raw.promptTokenCount, output: raw.candidatesTokenCount }
    : provider === "mistral"
      ? { input: raw.prompt_tokens, output: raw.completion_tokens }
      : { input: raw.input_tokens, output: raw.output_tokens };
  const valid = n => Number.isSafeInteger(n) && n >= 0 ? n : null;
  const inputTokens = valid(value.input);
  const outputTokens = valid(value.output);
  return {
    inputTokens, outputTokens,
    tokenCountSource: inputTokens === null && outputTokens === null ? "unknown" : "provider"
  };
}
