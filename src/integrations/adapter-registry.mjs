import { createCustomOpenAiAdapter } from "./custom-openai-adapter.mjs";

const adapters = new Map();
const customAdapters = new Map();

export function registerIntegrationAdapter(providerId, adapter) {
  if (typeof providerId !== "string" || !/^[a-z0-9][a-z0-9._-]{1,100}$/i.test(providerId)) {
    throw new TypeError("Identifiant fournisseur invalide.");
  }
  if (!adapter || typeof adapter !== "object" || typeof adapter.test !== "function") {
    throw new TypeError("Un adaptateur doit exposer une fonction test().");
  }
  adapters.set(providerId, Object.freeze({ ...adapter }));
  return () => adapters.delete(providerId);
}

export function createCustomProviderAdapter(adapter = createCustomOpenAiAdapter()) {
  if (!adapter || typeof adapter.test !== "function" ||
      typeof adapter.listModels !== "function" || typeof adapter.execute !== "function") {
    throw new TypeError("Adaptateur API personnalisée invalide.");
  }
  const credentials = secret => ({ baseUrl: secret?.baseUrl, apiKey: secret?.apiKey });
  return Object.freeze({
    test: ({ secret } = {}) => adapter.test(credentials(secret)),
    listModels: ({ secret } = {}) => adapter.listModels(credentials(secret)),
    async execute({ toolKey, input, secret } = {}) {
      if (toolKey !== "generate_text") {
        return { ok: false, message: "Cet outil n'est pas pris en charge par le fournisseur personnalisé." };
      }
      const result = await adapter.execute({
        ...credentials(secret),
        model: input?.model,
        prompt: input?.prompt,
        maxOutputTokens: input?.maxOutputTokens
      });
      if (!result || result.ok !== true || typeof result.text !== "string") {
        return { ok: false, message: typeof result?.message === "string" ? result.message : "Le fournisseur personnalisé n'a pas renvoyé de texte exploitable.", statusCode: result?.statusCode };
      }
      return { ok: true, output: { text: result.text }, usage: result.usage ?? null };
    }
  });
}

export function getIntegrationAdapter(providerId) {
  const registered = adapters.get(providerId);
  if (registered) return registered;
  if (typeof providerId !== "string" || !/^custom-[0-9a-f-]{36}$/i.test(providerId)) return null;
  if (!customAdapters.has(providerId)) customAdapters.set(providerId, createCustomProviderAdapter());
  return customAdapters.get(providerId);
}
