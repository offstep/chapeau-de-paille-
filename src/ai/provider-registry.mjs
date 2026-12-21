const PROVIDERS = Object.freeze({
  openai: Object.freeze({ endpoint: "https://api.openai.com/v1/responses", secretEnv: "OPENAI_API_KEY", protocol: "responses" }),
  anthropic: Object.freeze({ endpoint: "https://api.anthropic.com/v1/messages", secretEnv: "ANTHROPIC_API_KEY", protocol: "messages" }),
  xai: Object.freeze({ endpoint: "https://api.x.ai/v1/responses", secretEnv: "XAI_API_KEY", protocol: "responses" })
});

export function getProviderDefinition(provider) {
  return PROVIDERS[provider] ?? null;
}

export function listProviderDefinitions() {
  return Object.entries(PROVIDERS).map(([id, value]) => Object.freeze({
    id, endpoint: value.endpoint, secretConfiguredBy: value.secretEnv
  }));
}

export function getProviderApiKey(provider, env = process.env) {
  const definition = getProviderDefinition(provider);
  if (!definition) throw Object.assign(new Error("Fournisseur IA non pris en charge."), { statusCode: 400 });
  const key = env[definition.secretEnv];
  if (typeof key !== "string" || !key.trim()) {
    throw Object.assign(new Error("Le secret serveur du fournisseur n'est pas configuré."), { statusCode: 503 });
  }
  return key;
}

export function validateProviderId(provider) {
  if (!Object.hasOwn(PROVIDERS, provider)) {
    throw Object.assign(new Error("Fournisseur IA non pris en charge."), { statusCode: 400 });
  }
  return provider;
}


/**
 * Resolve the legacy request shape and the explicit multi-provider shape.
 * A model without a provider remains an OpenAI request for backwards compatibility.
 */
export function resolveProviderSelection({ provider, model, requestCategory }) {
  const selectedModel = typeof model === "string" && model.trim() ? model.trim() : null;
  const selectedProvider = provider ?? (selectedModel ? "openai" : null);
  const hasCategory = typeof requestCategory === "string" && requestCategory.trim().length > 0;
  if (Boolean(selectedProvider) !== Boolean(selectedModel)) {
    throw Object.assign(new Error("Fournisseur et modèle doivent être indiqués ensemble."), { statusCode: 400 });
  }
  if (!selectedProvider && !hasCategory) {
    throw Object.assign(new Error("Indiquez un modèle ou une catégorie disposant d'une politique de routage."), { statusCode: 400 });
  }
  if (selectedProvider) validateProviderId(selectedProvider);
  if (selectedModel && selectedModel.length > 160) {
    throw Object.assign(new Error("Modèle IA invalide."), { statusCode: 400 });
  }
  return Object.freeze({ provider: selectedProvider, model: selectedModel });
}
