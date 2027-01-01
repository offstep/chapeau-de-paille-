import { getIntegrationAdapter } from "./adapter-registry.mjs";
import { decryptSecret } from "./secret-vault.mjs";
import { sanitizeAgentToolResult } from "../ai/agent-tool-policy.mjs";
import { evaluateApinexModelAccess } from "../domain/apinex-model-policy.mjs";

function fail(message, statusCode = 400) {
  throw Object.assign(new Error(message), { statusCode });
}

export function validateIntegrationToolInput(providerId, toolKey, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("Un objet input est obligatoire.");
  const valid = (providerId === "apinex" && toolKey === "generate_text") ||
    (["tavily","brave-search"].includes(providerId) && toolKey === "web_search") ||
    (providerId === "firecrawl" && toolKey === "scrape_url") ||
    (providerId === "mcp" && /^mcp_[a-f0-9]{32}_[a-f0-9]{16}$/.test(toolKey) && input.arguments && typeof input.arguments === "object" && !Array.isArray(input.arguments));
  if (!valid) fail("Outil inconnu ou non autorisé pour ce fournisseur.");
  return input;
}

/** Shared internal execution boundary for both the public integration route and governed ECC. */
export function createIntegrationToolExecutor({ database, env = process.env } = {}) {
  if (!database || typeof database.unsafe !== "function") throw new TypeError("Database is required.");
  return Object.freeze({
    async executeForAgent({ agentId, toolId = null, toolKey = null, input, actorType = "agent", actorId = agentId, missionId = null, executionId = null, beforeDispatch = null }) {
      const isMcpToolKey = typeof toolKey === "string" && /^mcp_[a-f0-9]{32}_[a-f0-9]{16}$/.test(toolKey);
      if (!toolId && toolKey !== "web_search" && !isMcpToolKey) fail("Cet outil n'est pas autorisé pour ECC.", 403);
      const selector = toolId
        ? "t.id=$2::uuid"
        : isMcpToolKey
          ? "t.tool_key=$2 AND t.provider_id='mcp'"
          : "t.tool_key=$2 AND t.provider_id IN ('tavily','brave-search')";
      const rows = await database.unsafe(
        `SELECT a.id AS agent_id,a.status AS agent_status,t.id AS tool_id,t.provider_id,t.tool_key,t.enabled,ip.scopes AS provider_scopes,g.granted,c.id AS connection_id,c.secret_ref,v.ciphertext,v.iv,v.auth_tag
         FROM agents a
         JOIN integration_permissions ip ON ip.agent_id=a.id AND ip.allowed=true
         JOIN integration_tools t ON t.provider_id=ip.provider_id AND ${selector}
         JOIN integration_grants g ON g.agent_id=a.id AND g.tool_id=t.id AND g.granted=true
         LEFT JOIN integration_mcp_tool_bindings mcp ON mcp.tool_id=t.id
         JOIN integration_connections c ON c.provider_id=t.provider_id AND c.status='connected' AND (t.provider_id <> 'mcp' OR c.id=mcp.connection_id)
         LEFT JOIN integration_secret_vault v ON v.id=c.secret_ref::uuid
         WHERE a.id=$1::uuid AND a.status='active' AND t.enabled=true AND (t.provider_id <> 'mcp' OR (mcp.approved_at IS NOT NULL AND mcp.trust_status='reviewed'))
         ORDER BY c.updated_at DESC LIMIT 1`,
        [agentId, toolId ?? toolKey]
      );
      const row = rows[0];
      if (!row) fail("Agent inactif, outil désactivé ou autorisation/connexion manquante.", 403);
      if (Array.isArray(row.provider_scopes) && row.provider_scopes.length &&
          !row.provider_scopes.includes(row.tool_key) && !row.provider_scopes.includes("*")) {
        fail("La portée accordée à cet agent ne couvre pas cet outil.", 403);
      }
      if (row.secret_ref && !row.ciphertext) fail("Le secret référencé est absent du coffre-fort.", 409);
      if (row.provider_id !== "mcp" && !row.secret_ref) fail("Aucun secret actif n'est associé à la connexion.", 409);
      const safeInput = validateIntegrationToolInput(row.provider_id, row.tool_key, input);
      const adapter = getIntegrationAdapter(row.provider_id);
      if (typeof adapter?.execute !== "function") fail("Aucun exécuteur n'est enregistré pour ce fournisseur.", 501);
      const secret = row.secret_ref ? decryptSecret(row, env) : null;
      if (row.provider_id === "apinex" && row.tool_key === "generate_text") {
        const models = await adapter.listModels({ secret, connection: { id: row.connection_id, providerId: row.provider_id } });
        const selectedModel = models.find(item => item.id === safeInput.model);
        if (!selectedModel) fail("Le modèle APInex n'est pas présent dans le catalogue vérifié.", 409);
        const authorization = await database.unsafe(
          "SELECT paid_models_enabled FROM apinex_model_authorization WHERE singleton=true LIMIT 1"
        );
        const admission = evaluateApinexModelAccess({
          providerId: row.provider_id,
          model: selectedModel,
          paidModelsEnabled: authorization[0]?.paid_models_enabled === true
        });
        if (!admission.allowed) {
          fail(admission.reason === "paid_models_disabled"
            ? "Les modèles payants APInex sont désactivés par le Président."
            : admission.reason === "paid_spending_controls_unavailable"
              ? "Appel payant bloqué : les contrôles de solde, de budget et de rapprochement APInex ne sont pas encore raccordés."
              : "Modèle non autorisé par la politique APInex-only.", 403);
        }
      }
      await database.unsafe(
        "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES ($1,$2,'integration.tool.dispatch_requested','integration_tool',$3,$4::jsonb,$5::jsonb)",
        [actorType, actorId, row.tool_id,
          JSON.stringify({ agent_id: row.agent_id, provider_id: row.provider_id, tool_key: row.tool_key, status: "dispatch_requested" }),
          JSON.stringify({ connection_id: row.connection_id, mission_id: missionId, execution_id: executionId, source: executionId ? "ecc_reasoning" : "integration_api" })]
      );
      if (beforeDispatch !== null && typeof beforeDispatch !== "function") {
        fail("Le contrôle pré-dispatch est invalide.", 400);
      }
      const dispatch = ({ idempotencyKey = null } = {}) => adapter.execute({
        toolKey: row.tool_key, input: safeInput, secret, toolId: row.tool_id, idempotencyKey,
        connection: { id: row.connection_id, providerId: row.provider_id },
        agent: { id: row.agent_id }
      });
      const outcome = beforeDispatch
        ? await beforeDispatch(dispatch, Object.freeze({
          toolId: row.tool_id,
          providerId: row.provider_id,
          toolKey: row.tool_key,
          connectionId: row.connection_id
        }))
        : await dispatch();
      await database.unsafe(
        "INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES ($1,$2,'integration.tool.executed','integration_tool',$3,$4::jsonb,$5::jsonb)",
        [actorType, actorId, row.tool_id,
          JSON.stringify({ agent_id: row.agent_id, provider_id: row.provider_id, tool_key: row.tool_key, ok: outcome?.ok === true }),
          JSON.stringify({ connection_id: row.connection_id, mission_id: missionId, execution_id: executionId, source: executionId ? "ecc_reasoning" : "integration_api" })]
      );
      if (!outcome || outcome.ok !== true) fail(typeof outcome?.message === "string" ? outcome.message : "Échec de l'appel fournisseur.", 502);
      return Object.freeze({
        provider: row.provider_id, tool: row.tool_key, agentId: row.agent_id, toolId: row.tool_id,
        output: sanitizeAgentToolResult(outcome.output ?? null), usage: outcome.usage ?? null
      });
    }
  });
}
