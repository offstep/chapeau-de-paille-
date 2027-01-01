import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

function httpError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function isPrivateAddress(address) {
  if (isIP(address) === 4) {
    const [a,b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const value = address.toLowerCase().split("%")[0];
  return value === "::" || value === "::1" || value.startsWith("fc") ||
    value.startsWith("fd") || /^fe[89ab]/.test(value) ||
    value.startsWith("::ffff:") || value.startsWith("2001:db8:");
}

export async function validateCustomBaseUrl(value, lookupImpl = lookup) {
  if (typeof value !== "string" || value.length > 2048) throw httpError("URL de base invalide.");
  let url;
  try { url = new URL(value); } catch { throw httpError("URL de base invalide."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !url.hostname || url.port && url.port !== "443" ||
      url.hostname === "localhost" || url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) {
    throw httpError("L'API personnalisée doit utiliser une URL HTTPS publique sans identifiants, paramètres ni port non standard.");
  }
  if (isIP(url.hostname)) throw httpError("Les adresses IP directes ne sont pas autorisées pour l'API personnalisée.");
  let addresses;
  try { addresses = await lookupImpl(url.hostname, { all: true, verbatim: true }); }
  catch { throw httpError("Le domaine de l'API personnalisée ne peut pas être résolu."); }
  if (!addresses.length || addresses.some(item => isPrivateAddress(item.address))) {
    throw httpError("Le domaine de l'API personnalisée doit résoudre uniquement vers des adresses IP publiques.");
  }
  return url.toString().replace(/\/$/, "");
}

function safeFailure(status) {
  if (status === 401 || status === 403) return "Clé API refusée ou autorisation insuffisante.";
  if (status === 404) return "Endpoint ou modèle introuvable chez le fournisseur.";
  if (status === 429) return "Limite de requêtes atteinte chez le fournisseur.";
  if (status >= 500) return "Le fournisseur rencontre un problème.";
  return "Le fournisseur a refusé la requête.";
}

async function jsonResponse(response) {
  const raw = await response.text();
  if (raw.length > 1_000_000) throw httpError("Réponse fournisseur trop volumineuse.", 502);
  try { return JSON.parse(raw); } catch { throw httpError("Réponse JSON invalide du fournisseur.", 502); }
}

function extractText(data) {
  if (typeof data?.choices?.[0]?.message?.content === "string") return data.choices[0].message.content;
  if (Array.isArray(data?.choices?.[0]?.message?.content)) {
    return data.choices[0].message.content.filter(x => x.type === "text").map(x => x.text ?? "").join("\n");
  }
  if (typeof data?.output_text === "string") return data.output_text;
  return "";
}

export function createCustomOpenAiAdapter({ fetchImpl = fetch, lookupImpl = lookup, timeoutMs = 12000 } = {}) {
  async function request({ baseUrl, apiKey, path = "/models", method = "GET", body }) {
    const safeBase = await validateCustomBaseUrl(baseUrl, lookupImpl);
    if (typeof apiKey !== "string" || apiKey.trim().length < 8 || apiKey.length > 4096) {
      throw httpError("Clé API absente ou invalide.", 400);
    }
    const response = await fetchImpl(safeBase + path, {
      method,
      headers: { authorization: `Bearer ${apiKey}`, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "error"
    });
    if (!response.ok) throw httpError(safeFailure(response.status), response.status >= 400 && response.status < 600 ? response.status : 502);
    return jsonResponse(response);
  }

  return Object.freeze({
    async test(input) {
      try {
        await request({ ...input, path: "/models" });
        return { ok: true, message: "API personnalisée joignable : catalogue de modèles reçu." };
      } catch (error) {
        return { ok: false, message: error?.name === "TimeoutError" || error?.name === "AbortError"
          ? "Délai dépassé pendant la vérification de l'API personnalisée."
          : error?.statusCode ? error.message : "Impossible de joindre l'API personnalisée. Vérifiez l'URL et sa disponibilité." };
      }
    },
    async listModels(input) {
      const data = await request({ ...input, path: "/models" });
      const rows = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
      return [...new Map(rows.map(item => {
        const id = typeof item?.id === "string" ? item.id.trim() : "";
        return /^[a-zA-Z0-9._:/-]{1,160}$/.test(id) ? [id, { id, name: (item.name ?? id).toString().slice(0,160) }] : null;
      }).filter(Boolean)).values()].sort((a,b) => a.name.localeCompare(b.name));
    },
    async execute({ baseUrl, apiKey, model, prompt, maxOutputTokens = 1024 }) {
      if (typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) throw httpError("Identifiant de modèle invalide.");
      if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 16000) throw httpError("Le prompt doit contenir entre 1 et 16 000 caractères.");
      if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1 || maxOutputTokens > 8192) throw httpError("Limite de tokens invalide.");
      const data = await request({ baseUrl, apiKey, path: "/chat/completions", method: "POST",
        body: { model, messages: [{ role: "user", content: prompt }], max_tokens: maxOutputTokens } });
      const output = extractText(data);
      if (!output) throw httpError("Le fournisseur n'a renvoyé aucun texte exploitable.", 502);
      return { ok: true, text: output, usage: data.usage ?? null };
    }
  });
}
