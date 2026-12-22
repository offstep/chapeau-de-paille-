import { getProviderDefinition } from "./provider-registry.mjs";

function providerError(message, statusCode = 502, providerCode = "provider_error", httpStatus = null) {
  return Object.assign(new Error(message), { statusCode, providerCode, httpStatus });
}

function responseText(payload) {
  if (typeof payload?.output_text === "string") return payload.output_text;
  const parts = [];
  for (const item of payload?.output ?? []) {
    for (const content of item.content ?? []) {
      if ((content.type === "output_text" || content.type === "text") && typeof content.text === "string") parts.push(content.text);
    }
  }
  return parts.join("\n");
}

function anthropicMessages(input) {
  if (typeof input === "string") return [{ role: "user", content: input }];
  if (!Array.isArray(input)) throw providerError("Anthropic attend une entrée texte ou une liste de messages.", 400, "invalid_input");
  const messages = input.map(item => {
    if (!item || typeof item !== "object" || !["user","assistant"].includes(item.role)) {
      throw providerError("Format de messages incompatible avec Anthropic.", 400, "invalid_input");
    }
    return { role: item.role, content: item.content };
  });
  if (!messages.length) throw providerError("Au moins un message est requis.", 400, "invalid_input");
  return messages;
}

async function parseProviderResponse(provider, response) {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error?.message || payload?.message || `${provider} returned HTTP ${response.status}`;
    const code = payload?.error?.type || payload?.error?.code || payload?.type || "provider_error";
    throw providerError(detail, response.status === 429 ? 429 : 502, String(code), response.status);
  }

  if (provider === "anthropic") {
    const text = (payload?.content ?? []).filter(part => part.type === "text" && typeof part.text === "string").map(part => part.text).join("\n");
    const inputTokens = payload?.usage?.input_tokens;
    const outputTokens = payload?.usage?.output_tokens;
    if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens)) {
      throw providerError("Anthropic n'a pas renvoyé de consommation exploitable.", 502, "missing_usage");
    }
    return { id: payload.id ?? response.headers?.get?.("request-id") ?? null, model: payload.model, text, inputTokens, outputTokens };
  }

  const inputTokens = payload?.usage?.input_tokens;
  const outputTokens = payload?.usage?.output_tokens;
  if (!Number.isSafeInteger(inputTokens) || !Number.isSafeInteger(outputTokens)) {
    throw providerError(`${provider} n'a pas renvoyé de consommation exploitable.`, 502, "missing_usage");
  }
  return {
    id: payload.id ?? response.headers?.get?.("x-request-id") ?? null,
    model: payload.model,
    text: responseText(payload),
    inputTokens,
    outputTokens
  };
}

export async function invokeProvider({ provider, model, input, maxOutputTokens, apiKey, fetchImpl = fetch }) {
  const definition = getProviderDefinition(provider);
  if (!definition) throw providerError("Fournisseur IA non pris en charge.", 400, "unsupported_provider");
  if (typeof apiKey !== "string" || !apiKey) throw providerError("Secret serveur du fournisseur absent.", 503, "missing_secret");
  let headers;
  let body;
  if (provider === "anthropic") {
    headers = {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    };
    body = { model, max_tokens: maxOutputTokens, messages: anthropicMessages(input), stream: false };
  } else {
    headers = { authorization: `Bearer ${apiKey}`, "content-type": "application/json" };
    body = { model, input, max_output_tokens: maxOutputTokens, store: false };
  }

  let response;
  try {
    response = await fetchImpl(definition.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000)
    });
  } catch (error) {
    throw providerError("Le fournisseur IA n'a pas répondu avant la fin de la requête.", 504, "provider_unreachable");
  }
  const normalized = await parseProviderResponse(provider, response);
  return Object.freeze({ ...normalized, provider, model: normalized.model || model });
}
