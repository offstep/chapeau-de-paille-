import Ajv2020 from "ajv/dist/2020.js";
import { lookup as dnsLookup } from "node:dns/promises";
import { Agent } from "undici";
import ipaddr from "ipaddr.js";

const MAX_TOOL_ARGUMENT_BYTES = 32 * 1024;
const MAX_TOOL_RESULT_BYTES = 256 * 1024;
const MAX_TOOLS_PER_SERVER = 200;
const MAX_SCHEMA_BYTES = 64 * 1024;
const TOOL_NAME = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const SECRET_KEY = /(password|passwd|token|secret|private.?key|api.?key|authorization|credential)/i;
const FORBIDDEN_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function validateJson(value, depth = 0) {
  if (depth > 12) fail("Profondeur des arguments MCP dépassée.");
  if (value === null || typeof value === "string" || typeof value === "boolean") return;
  if (typeof value === "number" && Number.isFinite(value)) return;
  if (Array.isArray(value)) {
    for (const item of value) validateJson(item, depth + 1);
    return;
  }
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    fail("Les arguments MCP doivent être un objet JSON simple.");
  }
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key)) fail("Clé d'argument interdite.");
    if (SECRET_KEY.test(key)) fail("Les secrets ne doivent jamais être transmis dans les arguments d'outil.");
    validateJson(item, depth + 1);
  }
}

function validateEndpoint(endpoint, allowedHosts) {
  let url;
  try { url = new URL(endpoint); } catch { fail("URL du serveur MCP invalide."); }
  const host = url.hostname.toLowerCase();
  const allowed = Array.isArray(allowedHosts) && allowedHosts.some(item =>
    typeof item === "string" && item.toLowerCase() === host
  );
  if (url.protocol !== "https:" || (url.port && url.port !== "443") || url.username || url.password || url.hash ||
      !host || host === "localhost" || host.endsWith(".localhost") ||
      host.endsWith(".local") || host.endsWith(".internal") ||
      host === "metadata.google.internal" || host.startsWith("[") ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || !allowed) {
    fail("Endpoint MCP refusé : HTTPS et hôte explicitement autorisé requis.", 403);
  }
  return url;
}

function normalizePinnedAddresses(addresses) {
  if (!Array.isArray(addresses) || addresses.length === 0) {
    fail("Aucune adresse DNS exploitable pour le serveur MCP.", 502);
  }

  return addresses.map(entry => {
    if (!entry || typeof entry.address !== "string") {
      fail("Réponse DNS MCP invalide.", 502);
    }

    let parsed;
    try {
      parsed = ipaddr.parse(entry.address);
    } catch {
      fail("Réponse DNS MCP invalide.", 502);
    }

    const family = parsed.kind() === "ipv4" ? 4 : 6;
    if (parsed.range() !== "unicast" || parsed.zoneId || entry.family !== family) {
      fail("Adresse réseau MCP privée, réservée ou non publique refusée.", 403);
    }

    return { address: parsed.toString(), family };
  });
}

function safeTool(tool) {
  if (!tool || typeof tool.name !== "string" || !TOOL_NAME.test(tool.name)) return null;
  const schema = tool.inputSchema;
  if (!schema || typeof schema !== "object" || Array.isArray(schema) ||
      schema.type !== "object" || Buffer.byteLength(JSON.stringify(schema), "utf8") > MAX_SCHEMA_BYTES) return null;
  return Object.freeze({
    name: tool.name,
    description: typeof tool.description === "string" ? tool.description.slice(0, 2000) : "",
    inputSchema: structuredClone(schema),
    annotations: tool.annotations && typeof tool.annotations === "object"
      ? structuredClone(tool.annotations) : null,
    trust: "untrusted_remote_metadata"
  });
}

function safeResult(result) {
  const encoded = JSON.stringify(result ?? null);
  if (Buffer.byteLength(encoded, "utf8") > MAX_TOOL_RESULT_BYTES) {
    fail("Résultat MCP trop volumineux.", 502);
  }
  return JSON.parse(encoded, (key, value) => {
    if (SECRET_KEY.test(key)) return "[REDACTED]";
    if (typeof value === "string") {
      return value
        .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
        .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[REDACTED]")
        .slice(0, 20_000);
    }
    return value;
  });
}

async function defaultClientFactory({ endpoint, headers, fetchImpl }) {
  const { Client, StreamableHTTPClientTransport } = await import("@modelcontextprotocol/client");
  const client = new Client({ name: "chapeau-de-paille", version: "0.4.0" });
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers },
    fetch: fetchImpl
  });
  return { client, transport };
}

/**
 * Governed remote MCP client.
 *
 * The application owns authorization, credential retrieval and audit. The MCP
 * server only supplies protocol capabilities; it never grants Chapeau authority.
 * stdio is intentionally not supported here because spawning arbitrary commands
 * would cross the current server-side trust boundary.
 */
export function createMcpConnector({
  resolveConnection,
  authorize,
  audit,
  clientFactory = defaultClientFactory,
  fetchImpl = globalThis.fetch,
  timeoutMs = 15_000,
  lookupHost = (hostname) => dnsLookup(hostname, { all: true, verbatim: true }),
  dispatcherFactory = options => new Agent(options)
} = {}) {
  if (typeof resolveConnection !== "function") throw new TypeError("resolveConnection is required.");
  if (typeof authorize !== "function") throw new TypeError("authorize is required.");
  if (typeof audit !== "function") throw new TypeError("audit is required.");
  if (typeof clientFactory !== "function") throw new TypeError("clientFactory is invalid.");
  if (typeof fetchImpl !== "function") throw new TypeError("fetchImpl is required.");
  if (typeof lookupHost !== "function") throw new TypeError("lookupHost is required.");
  if (typeof dispatcherFactory !== "function") throw new TypeError("dispatcherFactory is invalid.");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30_000) {
    throw new RangeError("timeoutMs must be between 100 and 30000.");
  }

  async function withClient({ connectionId, actor, operation, toolName = null, approval = null }, callback) {
    const decision = await authorize({ connectionId, actor, operation, toolName, approval });
    if (!decision || decision.allowed !== true) {
      await audit({ actorId: actor?.id ?? null, connectionId, operation, toolName, outcome: "denied" });
      fail(decision?.reason ?? "Accès MCP refusé par défaut.", decision?.statusCode ?? 403);
    }

    const connection = await resolveConnection(connectionId);
    if (!connection || connection.status !== "connected") fail("Connexion MCP indisponible.", 409);
    const endpoint = validateEndpoint(connection.endpoint, connection.allowedHosts);
    const deadline = Date.now() + timeoutMs;
    const headers = {};
    if (connection.auth?.type === "bearer") {
      if (typeof connection.auth.token !== "string" || connection.auth.token.length < 8) {
        fail("Credential MCP manquant dans le coffre serveur.", 409);
      }
      headers.authorization = `Bearer ${connection.auth.token}`;
    } else if (connection.auth?.type && connection.auth.type !== "none") {
      fail("Type d'authentification MCP non pris en charge dans cette version.", 501);
    }

    // Resolve once, reject every non-global address, then pin the HTTP connector
    // to this exact address set. This prevents DNS rebinding between validation
    // and socket creation while retaining the hostname for TLS certificate checks.
    let addresses;
    let dnsTimer;
    try {
      addresses = await Promise.race([
        lookupHost(endpoint.hostname),
        new Promise((_, reject) => {
          dnsTimer = setTimeout(() => reject(new Error("DNS timeout")), Math.max(1, deadline - Date.now()));
          dnsTimer.unref?.();
        })
      ]);
    } catch {
      fail("Résolution DNS du serveur MCP impossible ou expirée.", 502);
    } finally {
      clearTimeout(dnsTimer);
    }
    const pinnedAddresses = normalizePinnedAddresses(addresses);
    let addressIndex = 0;
    const dispatcher = dispatcherFactory({
      connect: {
        lookup(_hostname, options, callback) {
          const requestedFamily = typeof options === "number" ? options : Number(options?.family) || 0;
          const candidates = requestedFamily
            ? pinnedAddresses.filter(entry => entry.family === requestedFamily)
            : pinnedAddresses;
          if (candidates.length === 0) {
            const error = Object.assign(new Error("Aucune adresse DNS MCP ne correspond à la famille demandée."), {
              code: "ENOTFOUND"
            });
            return callback(error);
          }
          if (typeof options === "object" && options?.all === true) {
            return callback(null, candidates);
          }
          const selected = candidates[addressIndex++ % candidates.length];
          return callback(null, selected.address, selected.family);
        }
      }
    });
    const boundedFetch = (input, init = {}) => {
      const requestUrl = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
      if (requestUrl.origin !== endpoint.origin || requestUrl.hostname !== endpoint.hostname) {
        fail("Redirection ou destination MCP hors origine refusée.", 403);
      }
      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) fail("Délai global de l'opération MCP dépassé.", 504);
      return fetchImpl(input, {
        ...init,
        dispatcher,
        redirect: "error",
        signal: init.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(remainingMs)]) : AbortSignal.timeout(remainingMs)
      });
    };

    let client;
    let transport;
    try {
      ({ client, transport } = await clientFactory({ endpoint, headers, fetchImpl: boundedFetch, dispatcher }));
      await client.connect(transport);
      const result = await callback(client);
      await audit({
        actorId: actor?.id ?? null,
        connectionId,
        operation,
        toolName,
        outcome: "succeeded"
      });
      return result;
    } catch (error) {
      await audit({
        actorId: actor?.id ?? null,
        connectionId,
        operation,
        toolName,
        outcome: "failed",
        errorCode: typeof error?.code === "string" ? error.code.slice(0, 80) : "mcp_operation_failed"
      }).catch(() => {});
      throw error;
    } finally {
      await transport?.terminateSession?.().catch?.(() => {});
      await client?.close?.().catch?.(() => {});
      await dispatcher.close().catch(() => {});
    }
  }

  return Object.freeze({
    async discover({ connectionId, actor }) {
      return withClient({ connectionId, actor, operation: "tools.list" }, async client => {
        const response = await client.listTools();
        if (!Array.isArray(response?.tools) || response.tools.length > MAX_TOOLS_PER_SERVER) {
          fail("Catalogue MCP invalide ou trop volumineux.", 502);
        }
        const tools = response.tools.map(safeTool).filter(Boolean);
        return Object.freeze({
          server: client.getServerVersion?.() ?? null,
          tools,
          discoveredCount: response.tools.length,
          rejectedCount: response.tools.length - tools.length,
          activation: "requires_explicit_review"
        });
      });
    },

    async callTool({ connectionId, actor, toolName, arguments: toolArguments = {}, approval = null, idempotencyKey = null }) {
      if (typeof toolName !== "string" || !TOOL_NAME.test(toolName)) fail("Nom d'outil MCP invalide.");
      validateJson(toolArguments);
      if (Buffer.byteLength(JSON.stringify(toolArguments), "utf8") > MAX_TOOL_ARGUMENT_BYTES) {
        fail("Arguments MCP trop volumineux.");
      }
      return withClient({
        connectionId, actor, operation: "tools.call", toolName, approval
      }, async client => {
        const response = await client.listTools();
        const tool = response?.tools?.map(safeTool).find(item => item?.name === toolName);
        if (!tool) fail("Outil absent du catalogue actuel du serveur MCP.", 404);
        const ajv = new Ajv2020({ allErrors: false, strict: false, validateFormats: false, addUsedSchema: false });
        let validate;
        try { validate = ajv.compile(tool.inputSchema); }
        catch { fail("Schéma JSON distant invalide ou non pris en charge.", 502); }
        if (!validate(toolArguments)) fail("Arguments refusés par le schéma de l'outil MCP.", 400);
        if (idempotencyKey !== null && (typeof idempotencyKey !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey))) {
          fail("Clé idempotente MCP invalide.");
        }
        const result = await client.callTool({
          name: toolName,
          arguments: toolArguments,
          ...(idempotencyKey ? { _meta: { "com.chapeau-de-paille/idempotency-key": idempotencyKey } } : {})
        });
        return Object.freeze({
          toolName,
          isError: result?.isError === true,
          result: safeResult(result)
        });
      });
    }
  });
}
