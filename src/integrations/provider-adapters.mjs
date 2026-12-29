import { registerIntegrationAdapter } from "./adapter-registry.mjs";

const CHECKS = {
  openai: { url: "https://api.openai.com/v1/models", headers: key => ({ authorization: `Bearer ${key}` }) },
  anthropic: { url: "https://api.anthropic.com/v1/models?limit=1000", headers: key => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }) },
  "google-gemini": { url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", headers: key => ({ "x-goog-api-key": key }) },
  mistral: { url: "https://api.mistral.ai/v1/models", headers: key => ({ authorization: `Bearer ${key}` }) },
  deepseek: { url: "https://api.deepseek.com/models", headers: key => ({ authorization: `Bearer ${key}` }) },
  xai: { url: "https://api.x.ai/v1/models", headers: key => ({ authorization: `Bearer ${key}` }) },
  tavily: {
    url: "https://api.tavily.com/search", method: "POST",
    headers: key => ({ authorization: `Bearer ${key}`, "content-type": "application/json" }),
    body: JSON.stringify({ query: "Chapeau de Paille API connection check", search_depth: "basic", max_results: 1, include_answer: false })
  },
  "brave-search": {
    url: "https://api.search.brave.com/res/v1/web/search?q=Chapeau%20de%20Paille%20API%20connection%20check&count=1",
    headers: key => ({ "x-subscription-token": key, accept: "application/json" })
  },
  firecrawl: { url: "https://api.firecrawl.dev/v2/team/credit-usage", headers: key => ({ authorization: `Bearer ${key}` }) }
};

const PROVIDER_URLS = {
  openai: "https://api.openai.com/v1/responses",
  anthropic: "https://api.anthropic.com/v1/messages",
  "google-gemini": "https://generativelanguage.googleapis.com/v1beta/models/",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  tavily: "https://api.tavily.com/search",
  "brave-search": "https://api.search.brave.com/res/v1/web/search",
  firecrawl: "https://api.firecrawl.dev/v2/scrape"
};

function failureMessage(status) {
  if (status === 401 || status === 403) return "Clé API refusée : vérifiez la clé et ses autorisations.";
  if (status === 404) return "Point de contrôle introuvable chez ce fournisseur.";
  if (status === 429) return "Limite de requêtes atteinte chez le fournisseur. Réessayez plus tard.";
  if (status >= 500) return "Le service du fournisseur rencontre un problème.";
  return "Le fournisseur a refusé la requête.";
}

function validatePromptInput(input) {
  const prompt = typeof input?.prompt === "string" ? input.prompt.trim() : "";
  const model = typeof input?.model === "string" ? input.model.trim() : "";
  const maxOutputTokens = input?.maxOutputTokens ?? 1024;
  if (!prompt || prompt.length > 16000) throw Object.assign(new Error("Le prompt doit contenir entre 1 et 16 000 caractères."), { statusCode: 400 });
  if (!/^[a-zA-Z0-9._:-]{1,100}$/.test(model)) throw Object.assign(new Error("Un identifiant de modèle valide est obligatoire."), { statusCode: 400 });
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 2048) throw Object.assign(new Error("maxOutputTokens doit être compris entre 1 et 2 048."), { statusCode: 400 });
  return { prompt, model, maxOutputTokens };
}

function validateSearchInput(input) {
  const query = typeof input?.query === "string" ? input.query.trim() : "";
  const maxResults = input?.maxResults ?? 5;
  if (!query || query.length > 500) throw Object.assign(new Error("La recherche doit contenir entre 1 et 500 caractères."), { statusCode: 400 });
  if (!Number.isSafeInteger(maxResults) || maxResults < 1 || maxResults > 5) throw Object.assign(new Error("maxResults doit être compris entre 1 et 5."), { statusCode: 400 });
  return { query, maxResults };
}

function validatePublicUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw Object.assign(new Error("URL invalide."), { statusCode: 400 }); }
  const host = url.hostname.toLowerCase();
  const ipv4 = host.split(".").map(Number);
  const privateIpv4 = ipv4.length === 4 && ipv4.every(n => Number.isInteger(n) && n >= 0 && n <= 255) &&
    (ipv4[0] === 10 || ipv4[0] === 127 || ipv4[0] === 0 || (ipv4[0] === 169 && ipv4[1] === 254) ||
     (ipv4[0] === 172 && ipv4[1] >= 16 && ipv4[1] <= 31) || (ipv4[0] === 192 && ipv4[1] === 168));
  if (url.protocol !== "https:" || url.username || url.password || !host || host === "localhost" ||
      host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" || privateIpv4 || host.startsWith("[") || host === "::1") {
    throw Object.assign(new Error("Seules les URL HTTPS publiques sont autorisées pour l'extraction."), { statusCode: 400 });
  }
  return url.toString();
}

async function readJsonResponse(response) {
  const raw = await response.text();
  if (raw.length > 1_000_000) throw Object.assign(new Error("Réponse fournisseur trop volumineuse."), { statusCode: 502 });
  try { return JSON.parse(raw); } catch { throw Object.assign(new Error("Réponse JSON invalide du fournisseur."), { statusCode: 502 }); }
}

function extractText(value) {
  if (typeof value?.output_text === "string") return value.output_text;
  if (Array.isArray(value?.output)) return value.output.flatMap(item => item.content ?? []).filter(item => item.type === "output_text" || item.type === "text").map(item => item.text ?? "").join("\n");
  if (Array.isArray(value?.content)) return value.content.filter(item => item.type === "text").map(item => item.text ?? "").join("\n");
  if (Array.isArray(value?.candidates)) return value.candidates.flatMap(candidate => candidate.content?.parts ?? []).map(part => part.text ?? "").join("\n");
  if (Array.isArray(value?.choices)) return value.choices.map(choice => choice.message?.content ?? "").join("\n");
  return "";
}

function createAdapter(providerId, { fetchImpl, timeoutMs, generationTimeoutMs }) {
  const checkConfig = CHECKS[providerId];
  const test = async ({ secret }) => {
    const apiKey = secret?.apiKey;
    if (typeof apiKey !== "string" || apiKey.trim().length < 8) return { ok: false, message: "Clé API absente ou invalide dans le coffre-fort." };
    try {
      const response = await fetchImpl(checkConfig.url, {
        method: checkConfig.method ?? "GET",
        headers: checkConfig.headers(apiKey),
        ...(checkConfig.body ? { body: checkConfig.body } : {}),
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error"
      });
      return response.ok ? { ok: true, message: "Clé API vérifiée auprès du fournisseur." } : { ok: false, message: failureMessage(response.status) };
    } catch (error) {
      return { ok: false, message: error?.name === "TimeoutError" || error?.name === "AbortError"
        ? "Délai dépassé pendant la vérification du fournisseur."
        : "Impossible de joindre le fournisseur. Vérifiez sa disponibilité et réessayez." };
    }
  };

  const listModels = async ({ secret }) => {
    const apiKey = secret?.apiKey;
    if (typeof apiKey !== "string" || apiKey.trim().length < 8) {
      throw Object.assign(new Error("Clé API absente du coffre-fort."), { statusCode: 409 });
    }
    const response = await fetchImpl(checkConfig.url, {
      method: "GET",
      headers: checkConfig.headers(apiKey),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error"
    });
    if (!response.ok) throw Object.assign(new Error(failureMessage(response.status)), { statusCode: response.status });
    const data = await readJsonResponse(response);
    const entries = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
    const models = entries.map(item => {
      const rawId = typeof item.id === "string" ? item.id : typeof item.name === "string" ? item.name : "";
      const id = providerId === "google-gemini" ? rawId.startsWith("models/") ? rawId.slice(7) : rawId : rawId;
      if (!/^[a-zA-Z0-9._:-]{1,100}$/.test(id)) return null;
      const name = typeof (item.display_name ?? item.displayName) === "string" && (item.display_name ?? item.displayName).trim()
        ? (item.display_name ?? item.displayName).trim()
        : typeof item.name === "string" && providerId !== "google-gemini" ? item.name : id;
      return { id, name: name.slice(0, 160) };
    }).filter(Boolean);
    return [...new Map(models.map(model => [model.id, model])).values()]
      .sort((a, b) => a.name.localeCompare(b.name));
  };

  const execute = async ({ toolKey, input, secret }) => {
    const apiKey = secret?.apiKey;
    if (typeof apiKey !== "string" || apiKey.trim().length < 8) return { ok: false, message: "Clé API absente du coffre-fort." };
    let url = PROVIDER_URLS[providerId];
    let method = "POST";
    let headers = { authorization: `Bearer ${apiKey}`, "content-type": "application/json" };
    let body;

    if (["openai", "anthropic", "google-gemini", "mistral", "deepseek", "xai"].includes(providerId) && toolKey === "generate_text") {
      const { prompt, model, maxOutputTokens } = validatePromptInput(input);
      if (providerId === "openai") body = { model, input: prompt, max_output_tokens: maxOutputTokens };
      if (providerId === "anthropic") {
        headers = { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" };
        body = { model, max_tokens: maxOutputTokens, messages: [{ role: "user", content: prompt }] };
      }
      if (providerId === "google-gemini") {
        url += `${encodeURIComponent(model)}:generateContent`;
        headers = { "x-goog-api-key": apiKey, "content-type": "application/json" };
        body = { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens } };
      }
      if (["mistral", "deepseek", "xai"].includes(providerId)) body = { model, messages: [{ role: "user", content: prompt }], max_tokens: maxOutputTokens };
    } else if (["tavily", "brave-search"].includes(providerId) && toolKey === "web_search") {
      const { query, maxResults } = validateSearchInput(input);
      if (providerId === "tavily") body = { query, search_depth: "basic", max_results: maxResults, include_answer: false };
      else {
        method = "GET";
        url += `?q=${encodeURIComponent(query)}&count=${maxResults}`;
        headers = { "x-subscription-token": apiKey, accept: "application/json" };
      }
    } else if (providerId === "firecrawl" && toolKey === "scrape_url") {
      let targetUrl;
      try { targetUrl = validatePublicUrl(input?.url); }
      catch (error) { return { ok: false, message: error.message }; }
      body = { url: targetUrl, formats: ["markdown"], onlyMainContent: true, timeout: 15000 };
    } else {
      return { ok: false, message: "Cet outil n'est pas pris en charge par cet adaptateur." };
    }

    try {
      const response = await fetchImpl(url, {
        method, headers, ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(toolKey === "generate_text" ? generationTimeoutMs : timeoutMs), redirect: "error"
      });
      if (!response.ok) return { ok: false, message: failureMessage(response.status), statusCode: response.status };
      const data = await readJsonResponse(response);
      if (toolKey === "generate_text") {
        const text = extractText(data);
        const usage = data.usage ?? data.usageMetadata ?? null;
        const diagnostic = providerId === "anthropic" ? {
          provider: "anthropic",
          responseId: typeof data.id === "string" ? data.id.slice(0, 120) : null,
          responseModel: typeof data.model === "string" ? data.model.slice(0, 120) : null,
          stopReason: typeof data.stop_reason === "string" ? data.stop_reason.slice(0, 80) : null,
          contentBlockTypes: Array.isArray(data.content) ? data.content.map(item => String(item?.type ?? "unknown").slice(0, 40)).slice(0, 12) : [],
          usage
        } : { provider: providerId, usage };
        if (!text.trim()) return {
          ok: false,
          statusCode: response.status,
          message: "Le fournisseur a répondu sans texte exploitable.",
          usage,
          diagnostic
        };
        return { ok: true, output: { text: text.slice(0, 50000) }, usage, diagnostic };
      }
      if (toolKey === "web_search") {
        const results = providerId === "tavily" ? data.results ?? [] : data.web?.results ?? [];
        return { ok: true, output: { answer: typeof data.answer === "string" ? data.answer.slice(0, 8000) : null, results: results.slice(0, 5).map(item => ({
          title: String(item.title ?? "").slice(0, 500),
          url: String(item.url ?? "").slice(0, 2000),
          snippet: String(item.content ?? item.description ?? "").slice(0, 3000)
        })) } };
      }
      const scraped = data.data ?? data;
      const markdown = scraped.markdown ?? scraped.content ?? "";
      return { ok: true, output: { title: String(scraped.metadata?.title ?? "").slice(0, 500), url: String(scraped.metadata?.sourceURL ?? scraped.metadata?.url ?? "").slice(0, 2000), markdown: String(markdown).slice(0, 30000) } };
    } catch (error) {
      return { ok: false, message: error?.statusCode === 400 ? error.message :
        error?.name === "TimeoutError" || error?.name === "AbortError"
          ? "Délai dépassé pendant l'appel au fournisseur."
          : "Impossible de joindre ou de lire la réponse du fournisseur." };
    }
  };

  return Object.freeze({ test, refresh: test, listModels, execute });
}

export function createProviderAdapters({ fetchImpl = globalThis.fetch, timeoutMs = 15000, generationTimeoutMs = 120000 } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("Une fonction fetch est obligatoire.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) throw new RangeError("Le délai doit être compris entre 100 et 30 000 ms.");
  if (!Number.isSafeInteger(generationTimeoutMs) || generationTimeoutMs < 100 || generationTimeoutMs > 120000) throw new RangeError("Le délai de génération doit être compris entre 100 et 45 000 ms.");
  return Object.fromEntries(Object.keys(CHECKS).map(providerId => [providerId, createAdapter(providerId, { fetchImpl, timeoutMs, generationTimeoutMs })]));
}

export function registerBuiltInIntegrationAdapters(register = registerIntegrationAdapter) {
  return Object.entries(createProviderAdapters()).map(([providerId, adapter]) => register(providerId, adapter));
}
