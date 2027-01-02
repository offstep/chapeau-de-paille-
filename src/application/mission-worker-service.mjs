import { timingSafeEqual } from "node:crypto";
import { runOpenAiForAgent } from "../ai/openai-runtime.mjs";
import { runConnectedProviderForAgent } from "../ai/connected-provider-runtime.mjs";

const MAX_OUTPUT_TOKENS = 2048;
const LEASE_SECONDS = 180;

export function isValidMissionWorkerToken(configured, supplied) {
  if (typeof configured !== "string" || configured.length < 32 ||
      typeof supplied !== "string" || !supplied) return false;
  const expected = Buffer.from(configured);
  const actual = Buffer.from(supplied);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function buildMissionPrompt(mission) {
  const sections = [
    "Tu es un agent d'exécution de Chapeau de Paille.",
    "Travaille uniquement sur l'objectif fourni. N'affirme jamais avoir réalisé une action externe ou modifié un système si aucun outil ne l'a effectivement fait.",
    "Si une information manque, indique-la clairement. Produis un résultat concret, structuré et vérifiable.",
    `MISSION : ${String(mission.title ?? "").slice(0, 180)}`,
    `OBJECTIF : ${String(mission.objective ?? "").slice(0, 3000)}`,
    mission.instructions ? `INSTRUCTIONS : ${String(mission.instructions).slice(0, 5000)}` : null,
    "Réponds en français avec : résultat, éléments réalisés, limites et prochaines étapes."
  ];
  return sections.filter(Boolean).join("\n\n");
}

async function lockActiveExecution(tx, claimed, workerId) {
  // Match lifecycle endpoints' lock order: mission, run, then work item.
  const missionRows = await tx.unsafe(
    "SELECT id FROM missions WHERE id=$1 AND status='in_progress' FOR UPDATE",
    [claimed.mission_id]
  );
  if (!missionRows[0]) return false;
  const runRows = await tx.unsafe(
    "SELECT id FROM orchestration_runs WHERE id=$1 AND mission_id=$2 AND status='running' AND lease_owner=$3 FOR UPDATE",
    [claimed.run_id, claimed.mission_id, workerId]
  );
  if (!runRows[0]) return false;
  const itemRows = await tx.unsafe(
    "SELECT id FROM orchestration_work_items WHERE id=$1 AND run_id=$2 AND mission_id=$3 AND status='running' FOR UPDATE",
    [claimed.work_item_id, claimed.run_id, claimed.mission_id]
  );
  return !!itemRows[0];
}

export function safeFailure(error) {
  if (error?.reservationId || error?.idempotencyRequestId) {
    const networkCode = typeof error?.diagnosticCode === "string" ? error.diagnosticCode : "";
    const networkHint = networkCode === "ENOTFOUND" || networkCode === "EAI_AGAIN"
      ? "Le domaine du fournisseur ne peut pas être résolu depuis le serveur."
      : networkCode === "ECONNREFUSED" ? "Le serveur du fournisseur refuse la connexion."
      : networkCode === "ETIMEDOUT" || networkCode === "ESOCKETTIMEDOUT" ? "Le délai de connexion au fournisseur est dépassé."
      : "La réponse du fournisseur est incertaine.";
    return { status: "blocked", code: "ai_reconciliation_required", summary: networkHint + " La mission reste bloquée pour éviter un second appel facturable." };
  }
  if (error?.providerRejected === true) {
    const message = typeof error?.message === "string" ? error.message.slice(0, 240) : "Le fournisseur a refusé la requête.";
    return { status: "failed", code: "provider_rejected", summary: message };
  }
  const statusCode = Number(error?.statusCode);
  if (statusCode === 429) return { status: "blocked", code: "provider_rate_limited", summary: "Le fournisseur IA limite temporairement les appels." };
  if (statusCode === 409 || statusCode === 501) return { status: "blocked", code: "ai_provider_unavailable", summary: "Le fournisseur, sa connexion ou le modèle choisi n'est plus disponible pour cette mission." };
  if (statusCode === 503) return { status: "blocked", code: "ai_runtime_unavailable", summary: "Le runtime IA est indisponible ou sa configuration est incomplète." };
  if (Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 500) {
    const message = typeof error?.message === "string" ? error.message.slice(0, 240) : "La requête fournisseur a été refusée.";
    return { status: "failed", code: "provider_rejected", summary: message };
  }
  return { status: "failed", code: "mission_execution_failed", summary: "L'exécution de la mission a échoué. Consultez les journaux serveur." };
}

/**
 * Executes at most one queued, already-routed work item.
 * The selected provider is validated at dispatch. Idempotency prevents duplicate
 * paid requests; mission execution is not gated by internal budget settings.
 * Missions may select a connected, verified provider and model. Legacy missions
 * may still use the explicitly configured OpenAI runtime. The worker never
 * retries ambiguous paid requests.
 */
export async function processNextMissionRun({
  database,
  env = process.env,
  workerId,
  missionId = null,
  runInference = runOpenAiForAgent
}) {
  if (!database || typeof database.begin !== "function" || typeof database.unsafe !== "function") {
    throw new TypeError("Transactional database client unavailable.");
  }
  if (typeof workerId !== "string" || !workerId.trim() || workerId.length > 120) {
    throw new TypeError("Worker identity is required.");
  }
  const legacyProvider = typeof env.ORCHESTRATION_PROVIDER === "string" ? env.ORCHESTRATION_PROVIDER.trim().toLowerCase() : "";
  const legacyModel = typeof env.ORCHESTRATION_DEFAULT_MODEL === "string" ? env.ORCHESTRATION_DEFAULT_MODEL.trim() : "";
  let pricingByModel = {};
  if (legacyProvider === "openai" && legacyModel && typeof env.OPENAI_API_KEY === "string" && env.OPENAI_API_KEY) {
    try { pricingByModel = JSON.parse(env.OPENAI_MODEL_PRICING_JSON ?? "{}"); } catch { pricingByModel = {}; }
  }
  const legacyProviderConfigured = legacyProvider === "openai" && !!legacyModel &&
    typeof env.OPENAI_API_KEY === "string" && !!env.OPENAI_API_KEY && !!pricingByModel?.[legacyModel];

  const claimed = await database.begin(async tx => {
    // Serialize worker claims and keep the first release to one paid mission at a time.
    await tx.unsafe("SELECT pg_advisory_xact_lock($1::bigint)", [7820210101]);
    // Discover expired leases without locking runs first. All lifecycle paths lock mission -> run -> work item.
    const expiredCandidates = await tx.unsafe(`
      SELECT id, mission_id
      FROM orchestration_runs
      WHERE status='running' AND run_type='commanded_mission'
        AND mission_id IS NOT NULL AND lease_expires_at < now()
      ORDER BY lease_expires_at ASC, id ASC
    `);
    for (const candidate of expiredCandidates) {
      const missionLocks = await tx.unsafe(
        "SELECT id FROM missions WHERE id=$1 FOR UPDATE SKIP LOCKED",
        [candidate.mission_id]
      );
      if (!missionLocks[0]) continue;
      const expired = await tx.unsafe(`
        UPDATE orchestration_runs
        SET status='blocked', error_code='worker_lease_expired',
          error_summary='Le worker a interrompu son traitement ; vérification opérateur requise.',
          completed_at=now(), lease_owner=NULL, lease_expires_at=NULL, updated_at=now()
        WHERE id=$1 AND status='running' AND lease_expires_at < now()
        RETURNING id, mission_id
      `, [candidate.id]);
      if (!expired[0]) continue;
      await tx.unsafe(
        "UPDATE orchestration_work_items SET status='blocked',updated_at=now() WHERE run_id=$1 AND status='running'",
        [candidate.id]
      );
      await tx.unsafe(
        "UPDATE missions SET status='blocked',updated_at=now() WHERE id=$1 AND status='in_progress'",
        [candidate.mission_id]
      );
      await tx.unsafe(`
        INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state)
        VALUES('system',$1,'mission.execution.lease_expired','mission',$2,$3::jsonb)
      `, [workerId, candidate.mission_id, JSON.stringify({ runId: candidate.id, retryDispatched: false })]);
    }
    const candidates = await tx.unsafe(`
      SELECT r.id AS run_id, r.mission_id, wi.id AS work_item_id
      FROM orchestration_runs r
      JOIN orchestration_work_items wi ON wi.run_id=r.id
      JOIN missions m ON m.id=wi.mission_id
      WHERE ($1::uuid IS NULL OR r.mission_id=$1)
        AND r.status='queued'
        AND wi.status IN ('queued','assigned')
        AND m.status='in_progress'
        AND NOT EXISTS (SELECT 1 FROM orchestration_runs active_run WHERE active_run.run_type='commanded_mission' AND active_run.status='running')
      ORDER BY CASE wi.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
        r.created_at ASC, wi.created_at ASC
      LIMIT 1
    `, [missionId]);
    const candidate = candidates[0];
    if (!candidate) return null;

    // Match cancellation, expiry and finalization lock order to avoid deadlocks.
    const missionLocks = await tx.unsafe(
      "SELECT id FROM missions WHERE id=$1 AND status='in_progress' FOR UPDATE SKIP LOCKED",
      [candidate.mission_id]
    );
    if (!missionLocks[0]) return null;
    const runLocks = await tx.unsafe(
      "SELECT id FROM orchestration_runs WHERE id=$1 AND status='queued' FOR UPDATE SKIP LOCKED",
      [candidate.run_id]
    );
    if (!runLocks[0]) return null;
    const workItemLocks = await tx.unsafe(
      "SELECT id FROM orchestration_work_items WHERE id=$1 AND run_id=$2 AND mission_id=$3 AND status IN ('queued','assigned') FOR UPDATE SKIP LOCKED",
      [candidate.work_item_id, candidate.run_id, candidate.mission_id]
    );
    if (!workItemLocks[0]) return null;

    const rows = await tx.unsafe(`
      SELECT r.id AS run_id, r.mission_id, wi.id AS work_item_id,
        wi.assigned_agent_id, wi.title, wi.objective, m.instructions,
        m.ai_provider_connection_id, m.ai_provider_id, m.ai_model,
        a.name AS agent_name, COALESCE(a.status='active',false) AS agent_active
      FROM orchestration_runs r
      JOIN orchestration_work_items wi ON wi.run_id=r.id
      JOIN missions m ON m.id=wi.mission_id
      LEFT JOIN agents a ON a.id=wi.assigned_agent_id
      WHERE r.id=$1 AND wi.id=$2 AND m.id=$3
    `, [candidate.run_id, candidate.work_item_id, candidate.mission_id]);
    const item = rows[0];
    if (!item) return null;
    const hasMissionProvider = !!(item.ai_provider_connection_id && item.ai_provider_id && item.ai_model);
    const hasLegacyProvider = !item.ai_provider_connection_id && legacyProviderConfigured;
    const blockedReason = !item.agent_active ? ["agent_inactive", "L'agent affecté n'est pas actif."]
      : !hasMissionProvider && !hasLegacyProvider ? ["ai_provider_not_configured", "Aucun fournisseur IA n'est sélectionné ou configuré pour cette mission."]
      : null;
    if (blockedReason) {
      await tx.unsafe("UPDATE orchestration_runs SET status='blocked',error_code=$2,error_summary=$3,completed_at=now(),updated_at=now() WHERE id=$1 AND status='queued'", [item.run_id, blockedReason[0], blockedReason[1]]);
      await tx.unsafe("UPDATE orchestration_work_items SET status='blocked',result=$2::jsonb,updated_at=now() WHERE id=$1 AND status IN ('queued','assigned')", [item.work_item_id, JSON.stringify({ error: blockedReason[1] })]);
      await tx.unsafe("UPDATE missions SET status='blocked',updated_at=now() WHERE id=$1 AND status='in_progress'", [item.mission_id]);
      await tx.unsafe("INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('system',$1,'mission.execution.blocked','mission',$2,$3::jsonb)", [workerId,item.mission_id,JSON.stringify({runId:item.run_id,workItemId:item.work_item_id,errorCode:blockedReason[0]})]);
      return { blocked: true, missionId: item.mission_id, runId: item.run_id, workItemId: item.work_item_id, code: blockedReason[0], error: blockedReason[1] };
    }
    const updatedRuns = await tx.unsafe(`
      UPDATE orchestration_runs
      SET status='running', lease_owner=$2,
        lease_expires_at=now()+($3::int * interval '1 second'),
        heartbeat_at=now(), started_at=COALESCE(started_at,now()),
        attempt_count=attempt_count+1, updated_at=now()
      WHERE id=$1 AND status='queued'
      RETURNING id
    `, [item.run_id, workerId, LEASE_SECONDS]);
    if (!updatedRuns[0]) return null;
    const updatedItems = await tx.unsafe(`
      UPDATE orchestration_work_items
      SET status='running', attempt_count=attempt_count+1,
        started_at=COALESCE(started_at,now()), updated_at=now()
      WHERE id=$1 AND status IN ('queued','assigned')
      RETURNING id
    `, [item.work_item_id]);
    if (!updatedItems[0]) throw new Error("Work item claim lost inside transaction.");
    return item;
  });

  if (!claimed) return { claimed: false, status: "idle" };
  if (claimed.blocked) return { claimed: false, status: "blocked", ...claimed };

  const prompt = buildMissionPrompt(claimed);
  const idempotencyKey = "mission-work-" + claimed.work_item_id;
  const selectedProvider = claimed.ai_provider_id ?? legacyProvider;
  const selectedModel = claimed.ai_model ?? legacyModel;
  try {
    const inferenceInput = { agentId: claimed.assigned_agent_id, missionId: claimed.mission_id, model: selectedModel, input: prompt, maxOutputTokens: MAX_OUTPUT_TOKENS, idempotencyKey, env, database, pricingByModel };
    const result = claimed.ai_provider_connection_id
      ? await runConnectedProviderForAgent({ ...inferenceInput, connectionId: claimed.ai_provider_connection_id, providerId: selectedProvider })
      : await runInference(inferenceInput);
    const output = {
      text: String(result.text ?? "").slice(0, 24000),
      model: result.model ?? selectedModel,
      provider: result.provider ?? selectedProvider,
      usage: result.usage ?? null,
      agentName: claimed.agent_name
    };
    const finalized = await database.begin(async tx => {
      if (!await lockActiveExecution(tx, claimed, workerId)) return false;
      const itemRows = await tx.unsafe(`
        UPDATE orchestration_work_items
        SET status='succeeded', result=$2::jsonb, completed_at=now(), updated_at=now()
        WHERE id=$1 AND status='running'
        RETURNING id
      `, [claimed.work_item_id, JSON.stringify(output)]);
      const runRows = await tx.unsafe(`
        UPDATE orchestration_runs
        SET status='succeeded', result=$2::jsonb, cost_amount=$3,
          completed_at=now(), lease_owner=NULL, lease_expires_at=NULL,
          heartbeat_at=now(), updated_at=now(), error_code=NULL, error_summary=NULL
        WHERE id=$1 AND status='running' AND lease_owner=$4
        RETURNING id
      `, [claimed.run_id, JSON.stringify(output), Math.max(0, Number(output.usage?.costMicroUsd ?? 0) / 1000000), workerId]);
      const missionRows = await tx.unsafe(`
        UPDATE missions SET status='completed', progress=100, result=$2::jsonb, updated_at=now()
        WHERE id=$1 AND status='in_progress'
        RETURNING id
      `, [claimed.mission_id, JSON.stringify(output)]);
      if (!itemRows[0] || !runRows[0] || !missionRows[0]) throw new Error("Mission success transition lost its locked execution state.");
      await tx.unsafe(`
        INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state)
        VALUES('system',$1,'mission.execution.succeeded','mission',$2,$3::jsonb)
      `, [workerId, claimed.mission_id, JSON.stringify({ runId: claimed.run_id, workItemId: claimed.work_item_id, provider: selectedProvider, model: selectedModel, usage: output.usage })]);
      return true;
    });
    if (!finalized) return { claimed: true, status: "stale", missionId: claimed.mission_id, runId: claimed.run_id, workItemId: claimed.work_item_id };
    return { claimed: true, status: "succeeded", missionId: claimed.mission_id, runId: claimed.run_id, workItemId: claimed.work_item_id, result: output };
  } catch (error) {
    const failure = safeFailure(error);
    const diagnosticCode = typeof error?.diagnosticCode === "string" && /^[A-Z0-9_]{2,64}$/.test(error.diagnosticCode)
      ? error.diagnosticCode
      : typeof error?.code === "string" && /^[A-Z0-9_]{2,64}$/.test(error.code) ? error.code : null;
    // Structured diagnostics only: never log prompts, API keys, decrypted secrets or raw provider payloads.
    console.error("mission.execution.failed", {
      missionId: claimed.mission_id,
      runId: claimed.run_id,
      workItemId: claimed.work_item_id,
      providerId: selectedProvider,
      model: selectedModel,
      failureCode: failure.code,
      errorName: typeof error?.name === "string" ? error.name.slice(0, 80) : "Error",
      errorCode: diagnosticCode,
      providerStage: typeof error?.providerStage === "string" ? error.providerStage : null,
      statusCode: Number.isInteger(Number(error?.statusCode)) ? Number(error.statusCode) : null,
      providerStatusCode: Number.isInteger(Number(error?.providerStatusCode)) ? Number(error.providerStatusCode) : null
    });
    const finalized = await database.begin(async tx => {
      if (!await lockActiveExecution(tx, claimed, workerId)) return false;
      const itemRows = await tx.unsafe(`
        UPDATE orchestration_work_items
        SET status=$2, result=$3::jsonb, updated_at=now()
        WHERE id=$1 AND status='running'
        RETURNING id
      `, [claimed.work_item_id, failure.status, JSON.stringify({ error: failure.summary })]);
      const runRows = await tx.unsafe(`
        UPDATE orchestration_runs
        SET status=$2, error_code=$3, error_summary=$4,
          completed_at=now(), lease_owner=NULL, lease_expires_at=NULL, updated_at=now()
        WHERE id=$1 AND status='running' AND lease_owner=$5
        RETURNING id
      `, [claimed.run_id, failure.status, failure.code, failure.summary, workerId]);
      const missionRows = await tx.unsafe(`
        UPDATE missions SET status=$2, updated_at=now()
        WHERE id=$1 AND status='in_progress'
        RETURNING id
      `, [claimed.mission_id, failure.status === "blocked" ? "blocked" : "failed"]);
      if (!itemRows[0] || !runRows[0] || !missionRows[0]) throw new Error("Mission failure transition lost its locked execution state.");
      await tx.unsafe(`
        INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state)
        VALUES('system',$1,'mission.execution.' || $2,'mission',$3,$4::jsonb)
      `, [workerId, failure.status, claimed.mission_id, JSON.stringify({ runId: claimed.run_id, workItemId: claimed.work_item_id, errorCode: failure.code, providerId: selectedProvider, model: selectedModel, diagnosticCode, providerStatusCode: Number.isInteger(Number(error?.providerStatusCode)) ? Number(error.providerStatusCode) : null })]);
      return true;
    });
    if (!finalized) return { claimed: true, status: "stale", missionId: claimed.mission_id, runId: claimed.run_id, workItemId: claimed.work_item_id };
    return { claimed: true, status: failure.status, missionId: claimed.mission_id, runId: claimed.run_id, workItemId: claimed.work_item_id, error: failure.summary, code: failure.code };
  }
}
