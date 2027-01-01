const API_ROOT = "https://api.apinex.bond/v1";
const MAX_RESPONSE_BYTES = 1_000_000;

function failure(status) {
  if (status === 401 || status === 403) return "Clé API APInex refusée ou autorisation insuffisante.";
  if (status === 404) return "Endpoint ou modèle APInex introuvable.";
  if (status === 429) return "Limite de requêtes ou quota APInex atteint.";
  if (status >= 500) return "APInex rencontre un problème temporaire.";
  return "APInex a refusé la requête.";
}

async function readJson(response) {
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_BYTES) throw Object.assign(new Error("Réponse APInex trop volumineuse."), { statusCode: 502 });
  try { return JSON.parse(raw); }
  catch { throw Object.assign(new Error("Réponse JSON APInex invalide."), { statusCode: 502 }); }
}

function credentials(secret) {
  const apiKey = typeof secret?.apiKey === "string" ? secret.apiKey.trim() : "";
  if (apiKey.length < 8 || apiKey.length > 512) {
    throw Object.assign(new Error("Clé API APInex absente ou invalide dans le coffre-fort."), { statusCode: 409 });
  }
  return apiKey;
}

/**
 * Native APInex adapter. The API origin is deliberately fixed; connection
 * metadata cannot redirect credentials to a user-controlled host.
 */
export function createApinexAdapter({ fetchImpl = fetch, timeoutMs = 12_000, generationTimeoutMs = 90_000 } = {}) {
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl must be a function.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000 ||
      !Number.isSafeInteger(generationTimeoutMs) || generationTimeoutMs < 1_000 || generationTimeoutMs > 120_000) {
    throw new TypeError("Invalid APInex timeout configuration.");
  }

  async function request(path, { apiKey, method = "GET", body, timeout = timeoutMs } = {}) {
    let response;
    try {
      response = await fetchImpl(API_ROOT + path, {
        method,
        headers: {
          authorization: "Bearer " + apiKey,
          accept: "application/json",
          ...(body === undefined ? {} : { "content-type": "application/json" })
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeout),
        redirect: "error"
      });
    } catch (error) {
      throw Object.assign(new Error("Impossible de joindre APInex."), {
        statusCode: 503,
        code: typeof error?.code === "string" ? error.code : undefined
      });
    }
    if (!response.ok) {
      throw Object.assign(new Error(failure(response.status)), { statusCode: response.status });
    }
    return readJson(response);
  }

  async function listModels({ secret } = {}) {
    const payload = await request("/models", { apiKey: credentials(secret) });
    if (!Array.isArray(payload?.data)) throw Object.assign(new Error("Catalogue APInex invalide."), { statusCode: 502 });
    return payload.data
      .filter(item => item && typeof item.id === "string" && item.id.trim() && item.id.length <= 200)
      .map(item => ({
        id: item.id,
        name: typeof item.name === "string" && item.name.trim() ? item.name : item.id,
        tier: item.id.startsWith("free/") ? "free" : "paid",
        available: true
      }));
  }

  return Object.freeze({
    async test({ secret } = {}) {
      try {
        const models = await listModels({ secret });
        return { ok: true, message: "Connexion APInex vérifiée.", modelCount: models.length };
      } catch (error) {
        return { ok: false, message: error.message };
      }
    },
    listModels,
    async execute({ toolKey, input, secret } = {}) {
      if (toolKey !== "generate_text") {
        return { ok: false, message: "Outil non pris en charge par APInex.", statusCode: 400 };
      }
      const prompt = typeof input?.prompt === "string" ? input.prompt : "";
      const model = typeof input?.model === "string" ? input.model : "";
      const maxOutputTokens = input?.maxOutputTokens ?? 2048;
      if (!prompt.trim() || prompt.length > 16_000 ||
          !model.trim() || model.length > 200 ||
          !Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) {
        return { ok: false, message: "Paramètres de génération APInex invalides.", statusCode: 400 };
      }
      try {
        const payload = await request("/chat/completions", {
          apiKey: credentials(secret),
          method: "POST",
          timeout: generationTimeoutMs,
          body: {
            model,
            messages: [{ role: "user", content: prompt }],
            max_tokens: maxOutputTokens
          }
        });
        const text = payload?.choices?.[0]?.message?.content;
        if (typeof text !== "string" || !text.trim()) {
          return { ok: false, message: "APInex n'a pas renvoyé de texte exploitable.", statusCode: 502 };
        }
        return {
          ok: true,
          output: { text },
          usage: {
            prompt_tokens: Number.isSafeInteger(payload?.usage?.prompt_tokens) ? payload.usage.prompt_tokens : null,
            completion_tokens: Number.isSafeInteger(payload?.usage?.completion_tokens) ? payload.usage.completion_tokens : null
          },
          diagnostic: { responseId: typeof payload.id === "string" ? payload.id : null }
        };
      } catch (error) {
        return { ok: false, message: error.message, statusCode: error.statusCode ?? 503, code: error.code };
      }
    }
  });
}
