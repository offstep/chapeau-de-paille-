const PROVIDERS = {
  openai: {
    url: "https://api.openai.com/v1/models",
    headers: key => ({ authorization: `Bearer ${key}` })
  },
  anthropic: {
    url: "https://api.anthropic.com/v1/models?limit=1",
    headers: key => ({ "x-api-key": key, "anthropic-version": "2023-06-01" })
  },
  "google-gemini": {
    url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
    headers: key => ({ "x-goog-api-key": key })
  },
  mistral: {
    url: "https://api.mistral.ai/v1/models",
    headers: key => ({ authorization: `Bearer ${key}` })
  },
  tavily: {
    url: "https://api.tavily.com/search",
    method: "POST",
    headers: key => ({ authorization: `Bearer ${key}`, "content-type": "application/json" }),
    body: JSON.stringify({ query: "Chapeau de Paille API connection check", search_depth: "basic", max_results: 1, include_answer: false })
  },
  "brave-search": {
    url: "https://api.search.brave.com/res/v1/web/search?q=Chapeau%20de%20Paille%20API%20connection%20check&count=1",
    headers: key => ({ "x-subscription-token": key, accept: "application/json" })
  },
  firecrawl: {
    url: "https://api.firecrawl.dev/v2/team/credit-usage",
    headers: key => ({ authorization: `Bearer ${key}` })
  }
};

function failureMessage(status) {
  if (status === 401 || status === 403) return "Clé API refusée : vérifiez la clé et ses autorisations.";
  if (status === 404) return "Point de contrôle introuvable chez ce fournisseur.";
  if (status === 429) return "Limite de requêtes atteinte chez le fournisseur. Réessayez plus tard.";
  if (status >= 500) return "Le service du fournisseur rencontre un problème.";
  return "Le fournisseur a refusé la vérification de cette clé API.";
}

function createCheck(config, fetchImpl, timeoutMs) {
  return async ({ secret }) => {
    const apiKey = secret?.apiKey;
    if (typeof apiKey !== "string" || apiKey.trim().length < 8) {
      return { ok: false, message: "Clé API absente ou invalide dans le coffre-fort." };
    }

    try {
      const response = await fetchImpl(config.url, {
        method: config.method ?? "GET",
        headers: config.headers(apiKey),
        ...(config.body ? { body: config.body } : {}),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error"
      });
      if (!response.ok) return { ok: false, message: failureMessage(response.status) };
      return { ok: true, message: "Clé API vérifiée auprès du fournisseur." };
    } catch (error) {
      if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        return { ok: false, message: "Délai dépassé pendant la vérification du fournisseur." };
      }
      return { ok: false, message: "Impossible de joindre le fournisseur. Vérifiez sa disponibilité et réessayez." };
    }
  };
}

export function createProviderAdapters({ fetchImpl = globalThis.fetch, timeoutMs = 8000 } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("Une fonction fetch est obligatoire.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new RangeError("Le délai doit être compris entre 100 et 30 000 ms.");
  }

  return Object.fromEntries(Object.entries(PROVIDERS).map(([providerId, config]) => {
    const check = createCheck(config, fetchImpl, timeoutMs);
    return [providerId, Object.freeze({ test: check, refresh: check })];
  }));
}

export function registerBuiltInIntegrationAdapters(register = undefined) {
  const registerAdapter = register ?? ((awaitlessProviderId, adapter) => {
    // Loaded lazily to keep adapter construction independently testable.
    return globalRegistryRegister(awaitlessProviderId, adapter);
  });
  return Object.entries(createProviderAdapters()).map(([providerId, adapter]) => registerAdapter(providerId, adapter));
}

import { registerIntegrationAdapter as globalRegistryRegister } from "./adapter-registry.mjs";
