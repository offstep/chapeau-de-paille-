import { lookup } from "node:dns/promises";
import { isIP, BlockList } from "node:net";
import { request as httpsRequest } from "node:https";

function httpError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

// Only globally routable unicast destinations are allowed. This deliberately
// blocks documentation, benchmarking, transition, multicast and special-use
// ranges as well as RFC1918, loopback and link-local networks.
const blockedIpv4Addresses = new BlockList();
const blockedIpv6Addresses = new BlockList();
const globalIpv6Unicast = new BlockList();
globalIpv6Unicast.addSubnet("2000::", 3, "ipv6");
for (const [subnet, prefix, type] of [
  ["0.0.0.0",8,"ipv4"],["10.0.0.0",8,"ipv4"],["100.64.0.0",10,"ipv4"],
  ["127.0.0.0",8,"ipv4"],["169.254.0.0",16,"ipv4"],["172.16.0.0",12,"ipv4"],
  ["192.0.0.0",24,"ipv4"],["192.0.2.0",24,"ipv4"],["192.88.99.0",24,"ipv4"],
  ["192.168.0.0",16,"ipv4"],["198.18.0.0",15,"ipv4"],["198.51.100.0",24,"ipv4"],
  ["203.0.113.0",24,"ipv4"],["224.0.0.0",4,"ipv4"],["240.0.0.0",4,"ipv4"],
  ["::",96,"ipv6"],["::ffff:0:0",96,"ipv6"],["64:ff9b::",96,"ipv6"],
  ["64:ff9b:1::",48,"ipv6"],["100::",64,"ipv6"],["2001::",23,"ipv6"],
  ["2001:db8::",32,"ipv6"],["2002::",16,"ipv6"],["3fff::",20,"ipv6"],
  ["fc00::",7,"ipv6"],["fe80::",10,"ipv6"],["ff00::",8,"ipv6"]
]) (type === "ipv4" ? blockedIpv4Addresses : blockedIpv6Addresses).addSubnet(subnet, prefix, type);

function isPublicAddress(address) {
  const family = isIP(address);
  if (!family) return false;
  // Reject all IPv4-mapped IPv6 forms; do not normalize them into IPv4.
  if (/^::ffff:/i.test(address)) return false;
  if (family === 6) {
    // IPv6 global unicast is limited to 2000::/3. Everything outside this
    // allocation is rejected before applying the special-use deny list.
    if (!globalIpv6Unicast.check(address, "ipv6")) return false;
  }
  return !(family === 4 ? blockedIpv4Addresses : blockedIpv6Addresses).check(address, family === 4 ? "ipv4" : "ipv6");
}

async function resolvePublicAddresses(hostname, lookupImpl) {
  let records;
  try { records = await lookupImpl(hostname, { all: true, verbatim: true }); }
  catch { throw httpError("Le domaine de l'API personnalisée ne peut pas être résolu."); }
  if (!Array.isArray(records) || records.length === 0 ||
      records.some(record => !record || !isPublicAddress(record.address))) {
    throw httpError("Le domaine de l'API personnalisée doit résoudre uniquement vers des adresses IP publiques.");
  }
  return records;
}

export async function validateCustomBaseUrl(value, lookupImpl = lookup) {
  if (typeof value !== "string" || value.length > 2048) throw httpError("URL de base invalide.");
  let url;
  try { url = new URL(value); } catch { throw httpError("URL de base invalide."); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !url.hostname || (url.port && url.port !== "443") ||
      url.hostname === "localhost" || url.hostname.endsWith(".localhost") ||
      url.hostname.endsWith(".local") || url.hostname.endsWith(".internal")) {
    throw httpError("L'API personnalisée doit utiliser une URL HTTPS publique sans identifiants, paramètres ni port non standard.");
  }
  if (isIP(url.hostname)) throw httpError("Les adresses IP directes ne sont pas autorisées pour l'API personnalisée.");
  await resolvePublicAddresses(url.hostname, lookupImpl);
  return url.toString().replace(/\/$/, "");
}

function safeFailure(status) {
  if (status === 401 || status === 403) return "Clé API refusée ou autorisation insuffisante.";
  if (status === 404) return "Endpoint ou modèle introuvable chez le fournisseur.";
  if (status === 429) return "Limite de requêtes atteinte chez le fournisseur.";
  if (status >= 500) return "Le fournisseur rencontre un problème.";
  return "Le fournisseur a refusé la requête.";
}

export function createPinnedLookup(address) {
  const family = isIP(address);
  if (!family) throw httpError("Adresse IP de destination invalide.", 502);
  return (_hostname, options, callback) => {
    // Node's custom lookup callback has two distinct contracts. With
    // options.all=true it MUST return an array of { address, family };
    // otherwise Node validates the string form and may throw
    // ERR_INVALID_IP_ADDRESS before opening the pinned TLS socket.
    if (options?.all === true) {
      callback(null, [{ address, family }]);
      return;
    }
    callback(null, address, family);
  };
}

function pinnedHttpsRequest({ url, address, method, headers, body, timeoutMs, maxResponseBytes }) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const family = isIP(address);
    const req = httpsRequest(target, {
      method, headers, servername: target.hostname, rejectUnauthorized: true,
      // Pin the socket to the exact address that passed validation. TLS SNI
      // and certificate verification continue to use the original hostname.
      lookup: createPinnedLookup(address)
    }, response => {
      const chunks = [];
      let size = 0;
      response.on("data", chunk => {
        size += chunk.length;
        if (size > maxResponseBytes) {
          req.destroy(httpError("Réponse fournisseur trop volumineuse.", 502));
          return;
        }
        chunks.push(chunk);
      });
      response.on("end", () => {
        clearTimeout(deadline);
        resolve({ status: response.statusCode ?? 502, body: Buffer.concat(chunks).toString("utf8") });
      });
      response.on("aborted", () => {
        clearTimeout(deadline);
        reject(httpError("Réponse fournisseur interrompue.", 502));
      });
      response.on("error", error => { clearTimeout(deadline); reject(error); });
    });
    const deadline = setTimeout(() => req.destroy(httpError("Délai dépassé pendant la requête fournisseur.", 504)), timeoutMs);
    req.setTimeout(timeoutMs, () => req.destroy(httpError("Délai dépassé pendant la requête fournisseur.", 504)));
    req.on("error", error => { clearTimeout(deadline); reject(error); });
    if (body !== undefined) req.write(body);
    req.end();
  });
}

function transportFailureMessage(error) {
  const code = typeof error?.code === "string" ? error.code : "";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN" || code === "EAI_FAIL") {
    return "Échec DNS : le domaine APInex ne peut pas être résolu depuis le serveur.";
  }
  if (code === "ECONNREFUSED") {
    return "Connexion refusée par le serveur APInex.";
  }
  if (code === "ECONNRESET" || code === "EPIPE") {
    return "La connexion au serveur APInex a été interrompue.";
  }
  if (code === "ETIMEDOUT" || code === "ESOCKETTIMEDOUT") {
    return "Délai dépassé pendant la connexion au serveur APInex.";
  }
  if (code === "CERT_HAS_EXPIRED" || code === "ERR_TLS_CERT_ALTNAME_INVALID" ||
      code === "UNABLE_TO_VERIFY_LEAF_SIGNATURE" || code === "DEPTH_ZERO_SELF_SIGNED_CERT") {
    return "Échec de vérification du certificat TLS du serveur APInex.";
  }
  if (code.startsWith("ERR_TLS_") || code.startsWith("ERR_SSL_")) {
    return "Échec de négociation TLS avec le serveur APInex.";
  }
  return "Erreur réseau inattendue pendant la connexion à APInex. Consultez les journaux serveur avec l'identifiant de diagnostic.";
}

function parseResponse(raw) {
  try { return JSON.parse(raw); }
  catch { throw httpError("Réponse JSON invalide du fournisseur.", 502); }
}

function extractText(data) {
  if (typeof data?.choices?.[0]?.message?.content === "string") return data.choices[0].message.content;
  if (Array.isArray(data?.choices?.[0]?.message?.content)) {
    return data.choices[0].message.content.filter(x => x.type === "text").map(x => x.text ?? "").join("\n");
  }
  if (typeof data?.output_text === "string") return data.output_text;
  return "";
}

export function createCustomOpenAiAdapter({
  lookupImpl = lookup, requestImpl = pinnedHttpsRequest, timeoutMs = 12000,
  maxResponseBytes = 1_000_000
} = {}) {
  async function request({ baseUrl, apiKey, path = "/models", method = "GET", body }) {
    const safeBase = await validateCustomBaseUrl(baseUrl, lookupImpl);
    if (typeof apiKey !== "string" || apiKey.trim().length < 8 || apiKey.length > 4096) {
      throw httpError("Clé API absente ou invalide.", 400);
    }
    const target = new URL(safeBase + path);
    // Resolve once, validate every answer, then pin the socket to one of those
    // exact answers. A later DNS answer cannot redirect this request internally.
    const addresses = await resolvePublicAddresses(target.hostname, lookupImpl);
    const address = addresses[0].address;
    const result = await requestImpl({
      url: target.toString(), address, method,
      headers: { authorization: `Bearer ${apiKey}`, accept: "application/json",
        ...(body !== undefined ? { "content-type": "application/json" } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      timeoutMs, maxResponseBytes
    });
    if (result.status < 200 || result.status >= 300) {
      throw httpError(safeFailure(result.status), result.status >= 400 && result.status < 600 ? result.status : 502);
    }
    if (Buffer.byteLength(result.body, "utf8") > maxResponseBytes) {
      throw httpError("Réponse fournisseur trop volumineuse.", 502);
    }
    return parseResponse(result.body);
  }

  return Object.freeze({
    async test(input) {
      try {
        await request({ ...input, path: "/models" });
        return { ok: true, message: "API personnalisée joignable : catalogue de modèles reçu." };
      } catch (error) {
        const code = typeof error?.code === "string" ? error.code : "";
        // Keep provider secrets and raw low-level error text out of API responses.
        // The stable code lets operators correlate the failure in server logs.
        const diagnosticId = code && /^[A-Z0-9_]{2,64}$/.test(code) ? code : "NETWORK_ERROR";
        return { ok: false, message: error?.statusCode
          ? error.message
          : transportFailureMessage(error), diagnosticCode: diagnosticId };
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
