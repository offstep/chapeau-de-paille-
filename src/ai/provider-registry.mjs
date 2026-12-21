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
