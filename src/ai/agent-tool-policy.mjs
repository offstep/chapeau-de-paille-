const MAX_QUERY_LENGTH = 500;

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

function plainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

/**
 * ECC v1 deliberately exposes only bounded, read-only research tools.
 * Every proposal still requires a recorded human approval before execution.
 */
export function validateAgentToolProposal(proposal, { missionId, agentId } = {}) {
  if (!plainObject(proposal) || typeof missionId !== "string" || typeof agentId !== "string") {
    fail("Contexte de proposition ECC invalide.");
  }
  if (proposal.tool !== "web_search") fail("Cet outil n'est pas autorisé pour les spécialistes ECC.", 403);
  if (!plainObject(proposal.input) || Object.keys(proposal.input).some(key => !["query","maxResults"].includes(key))) {
    fail("Paramètres de recherche non autorisés.");
  }
  const query = typeof proposal.input.query === "string" ? proposal.input.query.trim() : "";
  const maxResults = proposal.input.maxResults ?? 5;
  if (!query || query.length > MAX_QUERY_LENGTH) fail("La recherche doit contenir entre 1 et 500 caractères.");
  if (!Number.isSafeInteger(maxResults) || maxResults < 1 || maxResults > 5) fail("maxResults doit être compris entre 1 et 5.");
  if (typeof proposal.reason !== "string" || proposal.reason.trim().length < 1 || proposal.reason.length > 2000) {
    fail("La justification de l'action est invalide.");
  }
  return Object.freeze({
    tool: "web_search",
    input: Object.freeze({ query, maxResults }),
    reason: proposal.reason.trim(),
    missionId,
    agentId,
    risk: "low",
    approvalRequired: true
  });
}

export function sanitizeAgentToolResult(value, depth = 0) {
  if (depth > 6) return "[TRUNCATED]";
  if (typeof value === "string") return value.slice(0, 6000);
  if (Array.isArray(value)) return value.slice(0, 5).map(item => sanitizeAgentToolResult(item, depth + 1));
  if (plainObject(value)) {
    return Object.fromEntries(Object.entries(value).slice(0, 20).map(([key, item]) => [
      key, /secret|password|api[_-]?key|authorization|credential|access[_-]?token/i.test(key)
        ? "[REDACTED]" : sanitizeAgentToolResult(item, depth + 1)
    ]));
  }
  if (value === null || ["number","boolean"].includes(typeof value)) return value;
  return null;
}
