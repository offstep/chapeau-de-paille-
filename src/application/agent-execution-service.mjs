import { createHash } from "node:crypto";
import { validateIdempotencyKey } from "../ai/idempotency.mjs";
import { runAgentReasoning } from "../ai/agent-reasoning-engine.mjs";
import { validateAgentToolProposal, sanitizeAgentToolResult } from "../ai/agent-tool-policy.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function fail(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function requirePresident(actor) {
  if (actor?.role !== "president" || actor.status !== "active" || !actor.actorId) {
    throw fail("Une session Président active est requise pour exécuter un renfort ECC.", 403);
  }
}

function validateLimits(limits) {
  const keys = ["maxSteps", "maxDurationMs", "maxInputTokens", "maxOutputTokens", "maxCostMicroUsd"];
  if (!limits || keys.some(key => !Number.isSafeInteger(limits[key]) || limits[key] < 1)) {
    throw fail("Les plafonds serveur du moteur ECC ne sont pas configurés.", 503);
  }
}

function requestHash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function redactValue(value, depth = 0) {
  if (depth > 8) return "[TRUNCATED]";
  if (typeof value === "string") return value
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[REDACTED]")
    .slice(0, 8_000);
  if (Array.isArray(value)) return value.slice(0, 100).map(item => redactValue(item, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).slice(0, 100).map(([key,item]) => [
      key, /secret|password|api[_-]?key|authorization|credential|access[_-]?token/i.test(key) ? "[REDACTED]" : redactValue(item, depth + 1)
    ]));
  }
  return value;
}

function safeExecution(execution) {
  if (!execution) return null;
  const allowed = [
    "id","profile_instance_id","mission_id","agent_id","status","limits_json","metrics_json",
    "result_json","error_code","error_summary","created_at","updated_at","started_at",
    "completed_at","stop_requested_at","profile_id","profile_blob_sha","profile_instance_status"
  ];
  return Object.freeze(Object.fromEntries(allowed.filter(key => Object.hasOwn(execution,key)).map(key => [key,execution[key]])));
}

function safeErrorCode(error) {
  const code = typeof error?.providerCode === "string" ? error.providerCode :
    typeof error?.code === "string" ? error.code : "execution_failed";
  return code.replace(/[^a-zA-Z0-9._:-]/g, "_").slice(0, 100);
}

/**
 * Mission execution service. Only previously approved and activated profile
 * instances can run. This service does not provision new instances or grant tools.
 */
export function createAgentExecutionService({
  database, repository, profileRepository, inferenceGateway, limits, model,
  enabled = false, toolExecutor = null, now = Date.now
} = {}) {
  if (!database || typeof database.unsafe !== "function") throw new TypeError("Database is required.");
  if (!repository) throw new TypeError("Execution repository is required.");
  if (!profileRepository) throw new TypeError("ECC profile repository is required.");
  if (!inferenceGateway) throw new TypeError("Inference gateway is required.");
  const controllers = new Map();
  if (toolExecutor !== null && typeof toolExecutor.executeForAgent !== "function") throw new TypeError("Tool executor is invalid.");

  async function loadApprovedInstance(missionId, profileInstanceId) {
    const rows = await database.unsafe(`
      SELECT i.id,i.profile_id,i.profile_blob_sha,i.source_ref,i.source_repository,
             i.mission_id,i.pole_id,i.agent_id,i.status AS instance_status,
             i.approval_reference,i.approved_by,i.approved_at,
             m.title,m.objective,m.instructions,m.status AS mission_status,m.priority,
             a.status AS agent_status,a.unit_id AS agent_pole_id
      FROM agent_profile_instances i
      JOIN missions m ON m.id=i.mission_id
      JOIN agents a ON a.id=i.agent_id
      JOIN decisions d ON d.id=i.approval_decision_id AND d.status='approved'
      WHERE i.id=$1::uuid AND i.mission_id=$2::uuid
      LIMIT 1
    `, [profileInstanceId,missionId]);
    const instance = rows[0];
    if (!instance) throw fail("Instance ECC introuvable pour cette mission.", 404);
    if (instance.instance_status !== "active" || !instance.approval_reference || !instance.approved_by || !instance.approved_at) {
      throw fail("Le renfort ECC doit être approuvé et activé par la Présidence avant son exécution.", 403);
    }
    if (!["approved","in_progress"].includes(instance.mission_status)) throw fail("La mission n'est pas autorisée à recevoir une exécution ECC.", 409);
    if (instance.agent_status !== "active" || instance.agent_pole_id !== instance.pole_id) {
      throw fail("L'identité opérationnelle du spécialiste n'est pas active dans le pôle autorisé.", 403);
    }
    return instance;
  }

  async function loadAvailableTools(agentId) {
    const rows = await database.unsafe(`
      SELECT t.tool_key,t.name,t.description,t.input_schema,b.remote_tool_name,b.server_name
      FROM agents a
      JOIN integration_permissions p ON p.agent_id=a.id AND p.provider_id='mcp' AND p.allowed=true
      JOIN integration_grants g ON g.agent_id=a.id AND g.granted=true
      JOIN integration_tools t ON t.id=g.tool_id AND t.provider_id='mcp' AND t.enabled=true
      JOIN integration_mcp_tool_bindings b ON b.tool_id=t.id AND b.trust_status='reviewed' AND b.approved_at IS NOT NULL
      JOIN integration_connections c ON c.id=b.connection_id AND c.status='connected'
      WHERE a.id=$1::uuid AND a.status='active'
      ORDER BY t.name
      LIMIT 50
    `, [agentId]);
    const available = [];
    let totalBytes = 0;
    for (const row of rows) {
      let inputSchema = row.input_schema;
      if (typeof inputSchema === "string") {
        try { inputSchema = JSON.parse(inputSchema); } catch { continue; }
      }
      if (!inputSchema || typeof inputSchema !== "object" || Array.isArray(inputSchema)) continue;
      const entry = {
        tool: row.tool_key,
        name: String(row.name ?? "").slice(0, 160),
        description: String(row.description ?? "").slice(0, 1000),
        inputSchema,
        server: row.server_name ?? null
      };
      const entryBytes = Buffer.byteLength(JSON.stringify(entry), "utf8");
      if (entryBytes > 8 * 1024 || totalBytes + entryBytes > 12 * 1024 || available.length >= 20) break;
      available.push(entry);
      totalBytes += entryBytes;
    }
    return available;
  }

  async function start({ missionId, profileInstanceId, idempotencyKey, actor }) {
    if (enabled !== true) throw fail("Le moteur ECC est désactivé par configuration.", 503);
    requirePresident(actor);
    if (!UUID.test(String(missionId)) || !UUID.test(String(profileInstanceId))) throw fail("Mission ou instance ECC invalide.");
    const key = validateIdempotencyKey(idempotencyKey);
    validateLimits(limits);
    if (typeof model !== "string" || !model.trim()) throw fail("Modèle IA serveur non configuré.", 503);

    const instance = await loadApprovedInstance(missionId,profileInstanceId);
    const context = {
      title: instance.title,
      objective: instance.objective,
      instructions: instance.instructions ?? "",
      priority: instance.priority,
      availableTools: await loadAvailableTools(instance.agent_id)
    };
    const runHash = requestHash({ missionId, profileInstanceId, profileId: instance.profile_id,
      profileBlobSha: instance.profile_blob_sha, model, context, limits });
    const created = await repository.createExecution({
      profileInstanceId, missionId, agentId: instance.agent_id, idempotencyKey: key,
      requestHash: runHash, limits, createdBy: actor.actorId
    });
    if (created.duplicate) return Object.freeze({ duplicate: true, execution: safeExecution(created.execution) });

    const executionId = created.execution.id;
    const startedAt = now();
    await repository.transition({ executionId, from: "queued", to: "running", metrics: {
      steps: 0, elapsedMs: 0, inputTokens: 0, outputTokens: 0, costMicroUsd: 0
    } });
    const controller = new AbortController();
    controllers.set(executionId, controller);
    try {
      await repository.recordAudit({ actorId: actor.actorId, action: "ecc_execution.started", executionId, metadata: { missionId, profileInstanceId, profileId: instance.profile_id, model } });
      const checkedProfileRepository = {
        loadProfile: async profileId => {
          const profile = await profileRepository.loadProfile(profileId);
          if (profile.blobSha !== instance.profile_blob_sha || profile.sourceRef !== instance.source_ref) {
            throw fail("Le profil ECC chargé ne correspond pas à la version approuvée.", 409);
          }
          return profile;
        }
      };
      const result = await runAgentReasoning({
        profileId: instance.profile_id,
        agentId: instance.agent_id,
        missionId,
        missionContext: context,
        model,
        idempotencyKey: key,
        limits,
        profileRepository: checkedProfileRepository,
        inferenceGateway,
        now,
        signal: controller.signal,
        shouldStop: () => repository.isStopRequested(executionId),
        beforeStep: step => repository.recordAudit({
          actorId: actor.actorId,
          action: "ecc_execution.inference_dispatch_requested",
          executionId,
          metadata: { stepNo: step.stepNo, model: step.model, inputTokenUpperBound: step.inputTokenUpperBound, estimatedCostMicroUsd: step.estimatedCostMicroUsd }
        }),
        onStep: async step => {
          await repository.appendStep({
          executionId,
          stepNo: step.stepNo,
          stepType: step.stepType,
          status: step.status,
          inputSummary: { model, stepNo: step.stepNo },
          outputSummary: redactValue(step.outputSummary),
          usage: step.usage,
          providerRequestId: step.providerRequestId
          });
          await repository.recordAudit({ actorId: actor.actorId, action: "ecc_execution.step_recorded", executionId, metadata: { stepNo: step.stepNo, stepType: step.stepType, status: step.status, usage: step.usage } });
        }
      });
      let proposalDecisionId = null;
      if (result.status === "awaiting_approval") {
        const proposal = validateAgentToolProposal(result.proposal, { missionId, agentId: instance.agent_id });
        const decisions = await database.unsafe(
          "INSERT INTO decisions (title,description,decision_type,status,requested_by,payload) VALUES ($1,$2,'ecc_tool_execution','pending',$3,$4::jsonb) RETURNING id",
          ["Autoriser l'outil " + proposal.tool + " pour la mission", proposal.reason, actor.actorId,
            JSON.stringify({ executionId, missionId, agentId: instance.agent_id, proposal })]
        );
        if (!decisions[0]) throw fail("La demande d'approbation de l'outil n'a pas été enregistrée.", 503);
        proposalDecisionId = decisions[0].id;
        await repository.recordAudit({ actorId: actor.actorId, action: "ecc_tool_proposal.created", executionId, metadata: { decisionId: proposalDecisionId, tool: proposal.tool, risk: proposal.risk, approvalRequired: true } });
      }
      const terminal = result.status === "completed" ? "completed" :
        result.status === "awaiting_approval" ? "awaiting_approval" :
        result.status === "limit_reached" ? "limit_reached" :
        result.status === "stopped" ? "stopped" : "failed";
      await repository.recordAudit({ actorId: actor.actorId, action: `ecc_execution.${terminal}`, executionId, metadata: { metrics: result.metrics } });
      const safeOutcome = Object.freeze({
        ...result,
        ...(result.status === "completed" ? { result: redactValue(result.result) } : {}),
        ...(result.status === "awaiting_approval" ? { proposal: redactValue({ ...result.proposal, decisionId: proposalDecisionId }) } : {})
      });
      const saved = await repository.transition({
        executionId, from: "running", to: terminal,
        metrics: result.metrics,
        ...(result.status === "completed" ? { result: { result: safeOutcome.result } } :
          result.status === "awaiting_approval" ? { result: { proposal: safeOutcome.proposal } } :
          { result: { reason: result.reason ?? terminal } })
      });
      return Object.freeze({ duplicate: false, execution: safeExecution(saved), outcome: safeOutcome });
    } catch (error) {
      await repository.transition({
        executionId, from: "running", to: "failed",
        metrics: { steps: 0, elapsedMs: Math.max(0, now() - startedAt), inputTokens: 0, outputTokens: 0, costMicroUsd: 0 },
        errorCode: safeErrorCode(error),
        errorSummary: "L'exécution du spécialiste a échoué. Vérifiez le journal et le rapprochement IA."
      }).catch(() => {});
      throw error;
    } finally {
      controllers.delete(executionId);
    }
  }


  async function approveProposal({ decisionId, rationale, actor }) {
    requirePresident(actor);
    if (typeof decisionId !== "string" || !UUID.test(decisionId) || typeof rationale !== "string" || rationale.trim().length < 8 || rationale.length > 2000) {
      throw fail("Identifiant de décision ou justification invalide.");
    }
    const rows = await database.unsafe(
      "SELECT id,status,decision_type,payload FROM decisions WHERE id=$1::uuid AND decision_type='ecc_tool_execution' LIMIT 1",
      [decisionId]
    );
    const decision = rows[0];
    if (!decision) throw fail("Proposition d'outil ECC introuvable.", 404);
    if (decision.status === "pending") {
      const updated = await database.unsafe(
        "UPDATE decisions SET status='approved',decided_by=$2,rationale=$3,decided_at=now(),updated_at=now() WHERE id=$1::uuid AND status='pending' RETURNING id",
        [decisionId, actor.actorId, rationale.trim()]
      );
      if (!updated[0]) throw fail("Cette décision a déjà été traitée.", 409);
      await database.unsafe(
        "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state,metadata) VALUES('president',$1,'decision.approved','decision',$2,$3::jsonb,$4::jsonb)",
        [actor.actorId, decisionId, JSON.stringify({ status: "approved", rationale: rationale.trim() }), JSON.stringify({ decisionType: "ecc_tool_execution" })]
      );
    } else if (decision.status !== "approved") {
      throw fail("Cette proposition a été refusée ou n'est plus approuvable.", 409);
    }
    const payload = typeof decision.payload === "string" ? JSON.parse(decision.payload) : decision.payload;
    if (!payload || typeof payload !== "object" || !UUID.test(String(payload.executionId)) ||
        !UUID.test(String(payload.missionId)) || !UUID.test(String(payload.agentId))) throw fail("Charge utile de décision invalide.", 409);
    const proposal = validateAgentToolProposal(payload.proposal, { missionId: payload.missionId, agentId: payload.agentId });
    const execution = await repository.getExecution(payload.executionId);
    if (!execution || execution.mission_id !== payload.missionId || execution.agent_id !== payload.agentId) {
      throw fail("L'exécution liée à cette proposition est introuvable.", 404);
    }
    const persistedProposal = execution.result_json?.proposal;
    if (!persistedProposal || persistedProposal.decisionId !== decisionId) {
      throw fail("La décision ne correspond pas à la proposition immuable de cette exécution.", 409);
    }
    const storedProposal = validateAgentToolProposal({
      tool: persistedProposal.tool, input: persistedProposal.input, reason: persistedProposal.reason
    }, { missionId: payload.missionId, agentId: payload.agentId });
    if (storedProposal.tool !== proposal.tool ||
        JSON.stringify(storedProposal.input) !== JSON.stringify(proposal.input) ||
        storedProposal.reason !== proposal.reason) {
      throw fail("La décision ne correspond pas à la proposition immuable de cette exécution.", 409);
    }
    if (execution.status === "completed") return Object.freeze({ decisionId, execution: safeExecution(execution), duplicate: true });
    if (execution.status !== "awaiting_approval") throw fail("L'exécution n'attend plus cette approbation.", 409);
    if (execution.stop_requested_at || await repository.isStopRequested(execution.id)) throw fail("Cette exécution a été arrêtée ; la proposition ne sera pas exécutée.", 409);
    await loadApprovedInstance(payload.missionId, execution.profile_instance_id);
    if (!toolExecutor) throw fail("Le runtime d'outils ECC n'est pas configuré.", 503);
    const metrics = execution.metrics_json ?? { steps: 0, elapsedMs: 0, inputTokens: 0, outputTokens: 0, costMicroUsd: 0 };
    const limits = execution.limits_json ?? {};
    if (!Number.isSafeInteger(limits.maxSteps) || metrics.steps + 1 > limits.maxSteps) throw fail("Le plafond d'étapes interdit l'exécution de cet outil.", 409);
    await repository.recordAudit({ actorId: actor.actorId, action: "ecc_tool_proposal.approved", executionId: execution.id, metadata: { decisionId, tool: proposal.tool } });
    await repository.transition({ executionId: execution.id, from: "awaiting_approval", to: "running", metrics });
    try {
      await repository.recordAudit({ actorId: actor.actorId, action: "ecc_tool.dispatch_requested", executionId: execution.id, metadata: { decisionId, tool: proposal.tool } });
      const outcome = await toolExecutor.executeForAgent({
        agentId: payload.agentId, toolKey: proposal.tool, input: proposal.input,
        actorType: "president", actorId: actor.actorId, missionId: payload.missionId, executionId: execution.id,
        beforeDispatch: async (dispatch, authorization) => {
          const latest = await repository.getExecution(execution.id);
          if (!latest || latest.status !== "running" || latest.stop_requested_at ||
              await repository.isStopRequested(execution.id)) {
            throw fail("Cette exécution a été arrêtée avant le dispatch de l'outil.", 409);
          }
          if (typeof repository.withAuthorizedDispatch !== "function" ||
              typeof repository.reserveToolDispatch !== "function" ||
              typeof repository.finishToolDispatch !== "function") {
            throw fail("Le verrou transactionnel et le registre durable de dispatch ECC ne sont pas configurés.", 503);
          }
          const attempt = await repository.reserveToolDispatch({
            executionId: execution.id, decisionId, ...authorization
          });
          let dispatchStarted = false;
          try {
            const dispatched = await repository.withAuthorizedDispatch({
              executionId: execution.id,
              missionId: payload.missionId,
              agentId: payload.agentId,
              profileInstanceId: latest.profile_instance_id,
              decisionId,
              ...authorization,
              dispatch: () => {
                dispatchStarted = true;
                return dispatch({ idempotencyKey: attempt.dispatchKey });
              }
            });
            await repository.finishToolDispatch({
              executionId: execution.id, decisionId,
              status: dispatched?.ok === true ? "succeeded" : "unknown",
              errorCode: dispatched?.ok === true ? null : "provider_result_ambiguous"
            });
            return dispatched;
          } catch (error) {
            await repository.finishToolDispatch({
              executionId: execution.id, decisionId,
              status: dispatchStarted ? "unknown" : "not_dispatched",
              errorCode: safeErrorCode(error)
            }).catch(() => {});
            throw error;
          }
        }
      });
      const safeOutput = sanitizeAgentToolResult(outcome.output);
      await repository.appendStep({
        executionId: execution.id, stepNo: metrics.steps + 1, stepType: "tool", status: "completed",
        inputSummary: { tool: proposal.tool, decisionId },
        outputSummary: safeOutput && typeof safeOutput === "object" && !Array.isArray(safeOutput) ? safeOutput : { result: safeOutput },
        usage: {}, providerRequestId: null
      });
      await repository.recordAudit({ actorId: actor.actorId, action: "ecc_tool.completed", executionId: execution.id, metadata: { decisionId, tool: proposal.tool, provider: outcome.provider } });
      const finalMetrics = { ...metrics, steps: metrics.steps + 1 };
      const saved = await repository.transition({
        executionId: execution.id, from: "running", to: "completed", metrics: finalMetrics,
        result: { tool: proposal.tool, provider: outcome.provider, output: safeOutput }
      });
      return Object.freeze({ decisionId, duplicate: false, execution: safeExecution(saved), outcome: { tool: proposal.tool, output: safeOutput } });
    } catch (error) {
      await repository.recordAudit({ actorId: actor.actorId, action: "ecc_tool.failed", executionId: execution.id, metadata: { decisionId, tool: proposal.tool, errorCode: safeErrorCode(error) } }).catch(() => {});
      await repository.transition({
        executionId: execution.id, from: "running", to: "failed", metrics,
        errorCode: safeErrorCode(error), errorSummary: "L'exécution de l'outil approuvé a échoué."
      }).catch(() => {});
      throw error;
    }
  }

  async function status({ executionId, actor }) {
    requirePresident(actor);
    const execution = await repository.getExecution(executionId);
    if (!execution) throw fail("Exécution introuvable.", 404);
    return safeExecution(execution);
  }

  async function stop({ executionId, actor }) {
    requirePresident(actor);
    const execution = await repository.requestStop(executionId);
    const active = ["queued","running","awaiting_approval"].includes(execution.status);
    const stopRequested = active && Boolean(execution.stop_requested_at);
    if (stopRequested) controllers.get(executionId)?.abort();
    let auditRecorded = true;
    if (stopRequested) {
      try { await repository.recordAudit({ actorId: actor.actorId, action: "ecc_execution.stop_requested", executionId, metadata: { status: execution.status } }); }
      catch { auditRecorded = false; }
    }
    return Object.freeze({ execution: safeExecution(execution), stopRequested, auditRecorded });
  }

  return Object.freeze({ start, status, stop, approveProposal });
}
