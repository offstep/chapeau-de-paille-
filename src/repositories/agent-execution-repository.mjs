import { transitionExecution } from "../domain/agent-execution.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA1 = /^[0-9a-f]{40}$/i;
const SHA256 = /^[0-9a-f]{64}$/i;

function fail(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function json(value) {
  // postgres.js serializes plain objects as JSON parameters. Returning a JSON
  // string here makes the driver encode that string again, so ::jsonb stores a
  // JSON string instead of the intended object and violates jsonb_typeof(...)= 'object'.
  try { return JSON.parse(JSON.stringify(value ?? {})); }
  catch { throw fail("Données d'exécution non sérialisables."); }
}

function requireUuid(value, label) {
  if (typeof value !== "string" || !UUID.test(value)) throw fail(`${label} invalide.`);
}

function requireDatabase(database) {
  if (!database || typeof database.unsafe !== "function" || typeof database.begin !== "function") {
    throw new Error("Transactional database client unavailable.");
  }
}

/**
 * Persistence adapter for mission-scoped ECC instances and bounded executions.
 * Presidential approval evidence is mandatory before an instance can be created.
 */
export function createAgentExecutionRepository(database) {
  requireDatabase(database);

  return Object.freeze({
    async createProfileInstance(input) {
      requireUuid(input?.missionId, "Mission");
      requireUuid(input?.poleId, "Pôle");
      requireUuid(input?.agentId, "Agent");
      requireUuid(input?.approvalDecisionId, "Décision d'approbation");
      if (typeof input.profileId !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(input.profileId) ||
          !SHA1.test(input.profileBlobSha ?? "") || !SHA1.test(input.sourceRef ?? "")) {
        throw fail("Profil ECC ou provenance invalide.");
      }
      if (typeof input.sourceRepository !== "string" || !input.sourceRepository.startsWith("https://") ||
          typeof input.createdBy !== "string" || !input.createdBy.trim()) {
        throw fail("Références de provenance ou acteur invalides.");
      }
      return database.begin(async tx => {
        const approvals = await tx.unsafe(
          "SELECT id,status,decided_by,decided_at FROM decisions WHERE id=$1::uuid FOR UPDATE",
          [input.approvalDecisionId]
        );
        const approval = approvals[0];
        if (!approval || approval.status !== "approved" || !approval.decided_by || !approval.decided_at) {
          throw fail("Une décision présidentielle approuvée et traçable est obligatoire avant le déploiement du profil.", 403);
        }
        const rows = await tx.unsafe(`
          INSERT INTO agent_profile_instances
            (profile_id,profile_blob_sha,source_repository,source_ref,mission_id,pole_id,agent_id,
             status,authorized_scope,approval_decision_id,approval_reference,approved_by,approved_at,created_by)
          VALUES ($1,$2,$3,$4,$5::uuid,$6::uuid,$7::uuid,'approved',$8::jsonb,$9::uuid,$10,$11,$12,$13)
          RETURNING *
        `, [
          input.profileId,input.profileBlobSha.toLowerCase(),input.sourceRepository,input.sourceRef.toLowerCase(),
          input.missionId,input.poleId,input.agentId,json(input.authorizedScope),
          approval.id,String(approval.id),approval.decided_by,approval.decided_at,input.createdBy.trim()
        ]);
        if (!rows[0]) throw fail("Création de l'instance ECC non confirmée.", 503);
        return rows[0];
      });
    },

    async createExecution(input) {
      requireUuid(input?.profileInstanceId, "Instance ECC");
      requireUuid(input?.missionId, "Mission");
      requireUuid(input?.agentId, "Agent");
      if (typeof input.idempotencyKey !== "string" || input.idempotencyKey.length < 8 || input.idempotencyKey.length > 128 ||
          !SHA256.test(input.requestHash ?? "") || typeof input.createdBy !== "string" || !input.createdBy.trim()) {
        throw fail("Clé idempotente, empreinte ou acteur invalide.");
      }
      const limitsJson = json(input.limits);
      return database.begin(async tx => {
        const inserted = await tx.unsafe(`
          INSERT INTO agent_executions
            (profile_instance_id,mission_id,agent_id,idempotency_key,request_hash,limits_json,created_by)
          VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6::jsonb,$7)
          ON CONFLICT(agent_id,idempotency_key) DO NOTHING
          RETURNING *
        `, [input.profileInstanceId,input.missionId,input.agentId,input.idempotencyKey,input.requestHash,limitsJson,input.createdBy.trim()]);
        if (inserted[0]) return Object.freeze({ execution: inserted[0], duplicate: false });
        const existing = await tx.unsafe(
          "SELECT * FROM agent_executions WHERE agent_id=$1::uuid AND idempotency_key=$2 FOR UPDATE",
          [input.agentId,input.idempotencyKey]
        );
        if (!existing[0]) throw fail("État idempotent indisponible.", 503);
        if (existing[0].request_hash !== input.requestHash) throw fail("Cette clé d'exécution est déjà utilisée avec une autre mission ou un autre contenu.", 409);
        return Object.freeze({ execution: existing[0], duplicate: true });
      });
    },

    async getExecution(executionId) {
      requireUuid(executionId, "Exécution");
      const rows = await database.unsafe(
        "SELECT e.*, i.profile_id, i.profile_blob_sha, i.status AS profile_instance_status FROM agent_executions e JOIN agent_profile_instances i ON i.id=e.profile_instance_id WHERE e.id=$1::uuid",
        [executionId]
      );
      return rows[0] ?? null;
    },

    async recordAudit({ actorId, action, executionId, metadata = {} }) {
      requireUuid(executionId, "Execution");
      if (typeof actorId !== "string" || !actorId.trim() || typeof action !== "string" || !action.trim()) throw fail("Invalid audit event.");
      const rows = await database.unsafe(
        "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,metadata) VALUES('president',$1,$2,'agent_execution',$3,$4::jsonb) RETURNING id,occurred_at",
        [actorId.trim(),action.trim(),executionId,json(metadata)]
      );
      if (!rows[0]) throw fail("Audit write was not confirmed.", 503);
      return rows[0];
    },

    async appendStep(input) {
      requireUuid(input?.executionId, "Exécution");
      if (!Number.isSafeInteger(input.stepNo) || input.stepNo < 1) throw fail("Numéro d'étape invalide.");
      const allowedTypes = ["inference","action_proposal","approval","tool","result","system"];
      const allowedStatuses = ["completed","pending","approved","rejected","failed","skipped"];
      if (!allowedTypes.includes(input.stepType) || !allowedStatuses.includes(input.status)) throw fail("Type ou statut d'étape invalide.");
      const rows = await database.unsafe(`
        INSERT INTO agent_execution_steps
          (execution_id,step_no,step_type,status,input_summary,output_summary,usage_json,provider_request_id)
        VALUES ($1::uuid,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8)
        RETURNING *
      `, [
        input.executionId,input.stepNo,input.stepType,input.status,json(input.inputSummary),
        json(input.outputSummary),json(input.usage),input.providerRequestId ?? null
      ]);
      if (!rows[0]) throw fail("Ajout de l'étape non confirmé.", 503);
      return rows[0];
    },

    async transition({ executionId, from, to, metrics, result, errorCode, errorSummary }) {
      requireUuid(executionId, "Exécution");
      transitionExecution(from, to);
      const terminal = ["completed","failed","stopped","limit_reached"].includes(to);
      const rows = await database.unsafe(`
        UPDATE agent_executions
        SET status=$3,metrics_json=$4::jsonb,
            result_json=CASE WHEN $5::boolean THEN $6::jsonb ELSE result_json END,
            error_code=$7,error_summary=$8,
            started_at=CASE WHEN $3='running' AND started_at IS NULL THEN now() ELSE started_at END,
            completed_at=CASE WHEN $9::boolean THEN now() ELSE NULL END,
            updated_at=now()
        WHERE id=$1::uuid AND status=$2
        RETURNING *
      `, [
        executionId,from,to,json(metrics),result !== undefined,result === undefined ? null : json(result),
        errorCode ?? null,errorSummary ?? null,terminal
      ]);
      if (!rows[0]) throw fail("Transition concurrente ou exécution introuvable.", 409);
      return rows[0];
    },

    async isStopRequested(executionId) {
      requireUuid(executionId, "Exécution");
      const rows = await database.unsafe(
        "SELECT stop_requested_at FROM agent_executions WHERE id=$1::uuid",
        [executionId]
      );
      if (!rows[0]) throw fail("Exécution introuvable.", 404);
      return Boolean(rows[0].stop_requested_at);
    },

    /**
     * Serializes an external tool dispatch against stop requests and revocation.
     * Row locks are held until dispatch returns: stop/revoke either commits first
     * and blocks dispatch, or waits until an already-authorized dispatch finishes.
     */
    async withAuthorizedDispatch({ executionId, missionId, agentId, profileInstanceId, decisionId, toolId, providerId, toolKey, connectionId, dispatch }) {
      requireUuid(executionId, "Exécution");
      requireUuid(missionId, "Mission");
      requireUuid(agentId, "Agent");
      requireUuid(profileInstanceId, "Instance ECC");
      requireUuid(decisionId, "Décision d'approbation de l'outil");
      requireUuid(toolId, "Outil d'intégration");
      requireUuid(connectionId, "Connexion d'intégration");
      if (typeof providerId !== "string" || !providerId.trim() ||
          typeof toolKey !== "string" || !toolKey.trim() ||
          typeof dispatch !== "function") {
        throw fail("Contexte ou callback de dispatch invalide.");
      }
      return database.begin(async tx => {
        await tx.unsafe("SET LOCAL lock_timeout = '5s'");
        // Lock every mutable authorization row before the external adapter is entered.
        // Revocation updates therefore either commit first (and are rejected below)
        // or wait until this already-authorized dispatch has returned.
        const rows = await tx.unsafe(`
          SELECT e.id,e.status,e.stop_requested_at,
                 i.id AS profile_instance_id,i.status AS instance_status,i.pole_id,
                 m.status AS mission_status,a.status AS agent_status,a.unit_id AS agent_pole_id,
                 d.status AS approval_status,td.status AS tool_approval_status,
                 i.approval_reference,i.approved_by,i.approved_at,
                 ip.allowed AS provider_allowed,ip.scopes AS provider_scopes,
                 g.granted AS tool_granted,c.status AS connection_status
          FROM agent_executions e
          JOIN agent_profile_instances i
            ON i.id=e.profile_instance_id AND i.mission_id=e.mission_id AND i.agent_id=e.agent_id
          JOIN missions m ON m.id=e.mission_id
          JOIN agents a ON a.id=e.agent_id
          JOIN decisions d ON d.id=i.approval_decision_id
          JOIN decisions td ON td.id=$5::uuid AND td.decision_type='ecc_tool_execution'
          JOIN integration_permissions ip
            ON ip.agent_id=e.agent_id AND ip.provider_id=$6
          JOIN integration_grants g
            ON g.agent_id=e.agent_id AND g.tool_id=$7::uuid
          JOIN integration_connections c
            ON c.id=$8::uuid AND c.provider_id=$6
          WHERE e.id=$1::uuid AND e.mission_id=$2::uuid AND e.agent_id=$3::uuid
            AND e.profile_instance_id=$4::uuid
          FOR UPDATE OF e,i,m,a,d,td,ip,g,c
        `, [executionId,missionId,agentId,profileInstanceId,decisionId,providerId,toolId,connectionId]);
        const row = rows[0];
        if (!row) throw fail("Autorisation de dispatch ECC introuvable ou révoquée.", 403);
        if (row.status !== "running" || row.stop_requested_at) {
          throw fail("Exécution arrêtée ou non active : dispatch refusé.", 409);
        }
        if (row.instance_status !== "active" || row.approval_status !== "approved" ||
            row.tool_approval_status !== "approved" || !row.approval_reference || !row.approved_by || !row.approved_at) {
          throw fail("Instance ECC révoquée ou approbation inactive : dispatch refusé.", 403);
        }
        if (!["approved","in_progress"].includes(row.mission_status) ||
            row.agent_status !== "active" || row.agent_pole_id !== row.pole_id) {
          throw fail("Mission ou identité opérationnelle inactive : dispatch refusé.", 403);
        }
        if (row.provider_allowed !== true || row.tool_granted !== true) {
          throw fail("Permission fournisseur ou délégation de l'outil révoquée : dispatch refusé.", 403);
        }
        if (Array.isArray(row.provider_scopes) && row.provider_scopes.length &&
            !row.provider_scopes.includes(toolKey) && !row.provider_scopes.includes("*")) {
          throw fail("La portée fournisseur ne couvre plus cet outil : dispatch refusé.", 403);
        }
        if (row.connection_status !== "connected") {
          throw fail("Connexion fournisseur inactive : dispatch refusé.", 403);
        }

        // MCP approval updates lock the binding before the catalogue tool. Keep
        // this same order to avoid deadlocks with approveMcpTool().
        if (providerId === "mcp") {
          const bindings = await tx.unsafe(`
            SELECT trust_status,approved_by,approved_at
            FROM integration_mcp_tool_bindings
            WHERE connection_id=$1::uuid AND tool_id=$2::uuid
            FOR UPDATE
          `, [connectionId,toolId]);
          const binding = bindings[0];
          if (!binding || binding.trust_status !== "reviewed" || !binding.approved_by || !binding.approved_at) {
            throw fail("Outil MCP non approuvé ou confiance révoquée : dispatch refusé.", 403);
          }
        }

        const tools = await tx.unsafe(
          "SELECT provider_id,tool_key,enabled FROM integration_tools WHERE id=$1::uuid FOR UPDATE",
          [toolId]
        );
        const tool = tools[0];
        if (!tool || tool.provider_id !== providerId || tool.tool_key !== toolKey || tool.enabled !== true) {
          throw fail("Outil désactivé ou identité d'outil modifiée : dispatch refusé.", 403);
        }
        return dispatch();
      });
    },

    async reserveToolDispatch({ executionId, decisionId, toolId, providerId, toolKey, connectionId }) {
      requireUuid(executionId, "Exécution");
      requireUuid(decisionId, "Décision d'approbation");
      requireUuid(toolId, "Outil d'intégration");
      requireUuid(connectionId, "Connexion d'intégration");
      if (typeof providerId !== "string" || !providerId.trim() ||
          typeof toolKey !== "string" || !toolKey.trim()) {
        throw fail("Identité de dispatch invalide.");
      }
      return database.begin(async tx => {
        const inserted = await tx.unsafe(`
          INSERT INTO ecc_tool_dispatch_attempts
            (execution_id,decision_id,tool_id,provider_id,tool_key,connection_id,status)
          VALUES ($1::uuid,$2::uuid,$3::uuid,$4,$5,$6::uuid,'reserved')
          ON CONFLICT (execution_id,decision_id) DO NOTHING
          RETURNING dispatch_key,status
        `, [executionId,decisionId,toolId,providerId,toolKey,connectionId]);
        if (inserted[0]) return Object.freeze({ dispatchKey: inserted[0].dispatch_key, duplicate: false });
        const existing = await tx.unsafe(
          "SELECT status,dispatch_key FROM ecc_tool_dispatch_attempts WHERE execution_id=$1::uuid AND decision_id=$2::uuid FOR UPDATE",
          [executionId,decisionId]
        );
        if (!existing[0]) throw fail("État durable du dispatch indisponible.", 503);
        if (existing[0].status === "not_dispatched") {
          const retried = await tx.unsafe(
            "UPDATE ecc_tool_dispatch_attempts SET status='reserved',dispatch_key=gen_random_uuid(),error_code=NULL,finished_at=NULL,created_at=now() WHERE execution_id=$1::uuid AND decision_id=$2::uuid RETURNING dispatch_key",
            [executionId,decisionId]
          );
          if (!retried[0]) throw fail("Réservation idempotente du dispatch impossible.", 503);
          return Object.freeze({ dispatchKey: retried[0].dispatch_key, duplicate: false });
        }
        throw fail("Ce dispatch a déjà été réservé ou exécuté. Aucun nouvel appel externe ne sera tenté sans rapprochement explicite.", 409);
      });
    },

    async finishToolDispatch({ executionId, decisionId, status, errorCode = null }) {
      requireUuid(executionId, "Exécution");
      requireUuid(decisionId, "Décision d'approbation");
      if (!["succeeded","not_dispatched","unknown"].includes(status)) throw fail("État final du dispatch invalide.");
      const rows = await database.unsafe(
        "UPDATE ecc_tool_dispatch_attempts SET status=$3,error_code=$4,finished_at=now() WHERE execution_id=$1::uuid AND decision_id=$2::uuid AND status='reserved' RETURNING status",
        [executionId,decisionId,status,typeof errorCode === "string" ? errorCode.slice(0,100) : null]
      );
      if (rows[0]) return rows[0];
      const current = await database.unsafe(
        "SELECT status FROM ecc_tool_dispatch_attempts WHERE execution_id=$1::uuid AND decision_id=$2::uuid",
        [executionId,decisionId]
      );
      if (current[0]?.status === status || (current[0]?.status === "succeeded" && status === "unknown")) return current[0];
      throw fail("La finalisation du dispatch durable n'a pas été confirmée.", 503);
    },

    async requestStop(executionId) {
      requireUuid(executionId, "Exécution");
      const rows = await database.unsafe(`
        UPDATE agent_executions
        SET stop_requested_at=COALESCE(stop_requested_at,now()),updated_at=now()
        WHERE id=$1::uuid AND status IN ('queued','running','awaiting_approval')
        RETURNING *
      `, [executionId]);
      if (rows[0]) return rows[0];
      const current = await database.unsafe("SELECT * FROM agent_executions WHERE id=$1::uuid", [executionId]);
      if (!current[0]) throw fail("Exécution introuvable.", 404);
      return current[0];
    }
  });
}
