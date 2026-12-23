import {
  calculateNextCycleAt,
  createProactiveCycleIdempotencyKey,
  normalizeCycleBatchSize,
  normalizeLeaseSeconds
} from "../domain/autonomy-scheduler.mjs";
import { getDatabase } from "../infrastructure/database.mjs";

const readControl = async tx => {
  const rows = await tx.unsafe(
    "SELECT globally_paused,emergency_stopped FROM autonomy_controls WHERE singleton=true FOR UPDATE"
  );
  return rows[0] ?? { globally_paused: true, emergency_stopped: true };
};

export async function enqueueDueProactiveCycles({ limit = 10, now = new Date() } = {}) {
  const batchSize = normalizeCycleBatchSize(limit);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return { queued: 0, skipped: true, reason: control.emergency_stopped ? "emergency_stop" : "globally_paused" };
    }

    const due = await tx.unsafe(
      "SELECT pm.unit_id,pm.mandate,pm.objectives,pm.cadence_minutes,pm.cycle_budget_limit,pm.max_steps_per_cycle,pm.next_cycle_at,pm.director_agent_id,u.name AS pole_name,a.name AS director_name FROM pole_mandates pm JOIN organizational_units u ON u.id=pm.unit_id JOIN agents a ON a.id=pm.director_agent_id AND a.unit_id=pm.unit_id AND a.status='active' WHERE pm.autonomy_enabled=true AND pm.paused_at IS NULL AND u.status='active' AND pm.next_cycle_at IS NOT NULL AND pm.next_cycle_at <= $1 ORDER BY pm.next_cycle_at,pm.unit_id LIMIT $2 FOR UPDATE OF pm SKIP LOCKED",
      [now, batchSize]
    );

    const queued = [];
    for (const pole of due) {
      const scheduledFor = new Date(pole.next_cycle_at);
      const idempotencyKey = createProactiveCycleIdempotencyKey({ poleId: pole.unit_id, scheduledFor });
      const rationale = {
        trigger: "scheduled_pole_cycle",
        scheduledFor: scheduledFor.toISOString(),
        poleName: pole.pole_name,
        wakeTarget: "pole_director",
        directorAgentId: pole.director_agent_id,
        directorName: pole.director_name,
        mandate: pole.mandate,
        objectives: Array.isArray(pole.objectives) ? pole.objectives : [],
        maxSteps: pole.max_steps_per_cycle
      };
      const inserted = await tx.unsafe(
        "INSERT INTO orchestration_runs(run_type,mission_id,pole_id,status,idempotency_key,requested_by,routing_rationale,assigned_agent_ids,budget_limit) VALUES('proactive_cycle',NULL,$1,'queued',$2,'scheduler',$3::jsonb,ARRAY[$5]::uuid[],$4) ON CONFLICT(idempotency_key) DO NOTHING RETURNING id,pole_id,status,idempotency_key,assigned_agent_ids,created_at",
        [pole.unit_id,idempotencyKey,JSON.stringify(rationale),pole.cycle_budget_limit,pole.director_agent_id]
      );
      const nextCycleAt = calculateNextCycleAt({ scheduledFor, cadenceMinutes: pole.cadence_minutes, now });
      await tx.unsafe(
        "UPDATE pole_mandates SET next_cycle_at=$2,updated_at=now() WHERE unit_id=$1",
        [pole.unit_id,nextCycleAt]
      );
      if (inserted[0]) {
        const objectives = Array.isArray(pole.objectives) ? pole.objectives : [];
        const objective = [
          "Cycle proactif du pôle. Analyse le mandat et les objectifs, les missions et tâches en cours, les résultats récents et les blocages.",
          "Identifie une action utile, limitée et autorisée. Travaille seul si cela suffit ; sinon délègue uniquement les sous-tâches nécessaires à des collaborateurs actifs du pôle.",
          "Ne réalise aucune action externe, dépense, publication, modification de compte ou opération irréversible sans approbation humaine explicite.",
          `Mandat : ${String(pole.mandate ?? "").slice(0,3000)}`,
          `Objectifs : ${JSON.stringify(objectives).slice(0,5000)}`
        ].join("\\n\\n");
        await tx.unsafe(
          "INSERT INTO orchestration_work_items(run_id,mission_id,pole_id,assigned_agent_id,title,objective,priority,required_capabilities,assignment_rationale,status) VALUES($1,NULL,$2,$3,$4,$5,'normal','[]'::jsonb,$6::jsonb,'assigned')",
          [inserted[0].id,pole.unit_id,pole.director_agent_id,`Cycle proactif — ${String(pole.pole_name).slice(0,140)}`,objective,JSON.stringify({role:"pole_director",trigger:"scheduled_proactive_cycle",scheduledFor:scheduledFor.toISOString(),nextStep:"analyze_mandate_and_delegate"})]
        );
        queued.push(inserted[0]);
        await tx.unsafe(
          "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('system',NULL,'autonomy.cycle.queued','organizational_unit',$1,$2::jsonb)",
          [pole.unit_id,JSON.stringify({run_id:inserted[0].id,scheduled_for:scheduledFor.toISOString(),next_cycle_at:nextCycleAt.toISOString(),director_agent_id:pole.director_agent_id,work_item_created:true})]
        );
      }
    }
    return { queued: queued.length, runs: queued, skipped: false };
  });
}

export async function claimNextProactiveCycle({ workerId, leaseSeconds = 120 } = {}) {
  if (typeof workerId !== "string" || !/^[a-zA-Z0-9._:-]{3,120}$/.test(workerId)) {
    throw Object.assign(new Error("Identifiant de worker invalide."), { statusCode: 400 });
  }
  const lease = normalizeLeaseSeconds(leaseSeconds);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return { claimed: false, reason: control.emergency_stopped ? "emergency_stop" : "globally_paused" };
    }
    await tx.unsafe(
      "UPDATE orchestration_runs SET status='failed',error_code='lease_exhausted',error_summary='Le bail a expiré après le nombre maximal de tentatives.',completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE run_type='proactive_cycle' AND status='running' AND lease_expires_at < now() AND attempt_count >= max_attempts"
    );
    const rows = await tx.unsafe(
      "WITH candidate AS (SELECT r0.id FROM orchestration_runs r0 JOIN pole_mandates pm ON pm.unit_id=r0.pole_id JOIN organizational_units u ON u.id=pm.unit_id JOIN agents director ON director.id=pm.director_agent_id AND director.unit_id=pm.unit_id AND director.status='active' AND director.id=ANY(r0.assigned_agent_ids) WHERE r0.run_type='proactive_cycle' AND NOT EXISTS (SELECT 1 FROM orchestration_work_items wi WHERE wi.run_id=r0.id) AND pm.autonomy_enabled=true AND pm.paused_at IS NULL AND u.status='active' AND (r0.status='queued' OR (r0.status='running' AND r0.lease_expires_at < now() AND r0.attempt_count < r0.max_attempts)) ORDER BY r0.created_at,r0.id LIMIT 1 FOR UPDATE OF r0 SKIP LOCKED) UPDATE orchestration_runs r SET status='running',lease_owner=$1,lease_expires_at=now()+($2 * interval '1 second'),heartbeat_at=now(),started_at=COALESCE(r.started_at,now()),attempt_count=r.attempt_count+1,updated_at=now() FROM candidate WHERE r.id=candidate.id RETURNING r.id,r.pole_id,r.status,r.idempotency_key,r.routing_rationale,r.assigned_agent_ids,r.budget_limit,r.attempt_count,r.max_attempts,r.lease_expires_at",
      [workerId,lease]
    );
    return rows[0] ? { claimed: true, run: rows[0] } : { claimed: false, reason: "queue_empty" };
  });
}

export async function heartbeatProactiveCycle({ runId, workerId, leaseSeconds = 120 } = {}) {
  const lease = normalizeLeaseSeconds(leaseSeconds);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return { renewed: false, stopRequested: true, reason: control.emergency_stopped ? "emergency_stop" : "globally_paused" };
    }
    const rows = await tx.unsafe(
      "UPDATE orchestration_runs r SET heartbeat_at=now(),lease_expires_at=now()+($3 * interval '1 second'),updated_at=now() WHERE r.id=$1 AND r.run_type='proactive_cycle' AND r.status='running' AND r.lease_owner=$2 AND EXISTS (SELECT 1 FROM pole_mandates pm JOIN organizational_units u ON u.id=pm.unit_id JOIN agents director ON director.id=pm.director_agent_id AND director.unit_id=pm.unit_id AND director.status='active' AND director.id=ANY(r.assigned_agent_ids) WHERE pm.unit_id=r.pole_id AND pm.autonomy_enabled=true AND pm.paused_at IS NULL AND u.status='active') RETURNING r.id,r.lease_expires_at",
      [runId,workerId,lease]
    );
    return rows[0] ? { renewed: true, run: rows[0] } : { renewed: false, stopRequested: true, reason: "lease_not_owned_or_pole_paused" };
  });
}

export async function finishProactiveCycle({ runId, workerId, result = {}, error = null } = {}) {
  const safeResult = result && typeof result === "object" && !Array.isArray(result) ? result : {};
  const status = error ? "failed" : "succeeded";
  const errorCode = error && typeof error.code === "string" ? error.code.slice(0,80) : null;
  const errorSummary = error && typeof error.message === "string" ? error.message.slice(0,500) : null;
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "UPDATE orchestration_runs SET status=$3,result=$4::jsonb,error_code=$5,error_summary=$6,completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1 AND run_type='proactive_cycle' AND status='running' AND lease_owner=$2 RETURNING id,status,completed_at",
    [runId,workerId,status,JSON.stringify(safeResult),errorCode,errorSummary]
  );
  return rows[0] ? { finished: true, run: rows[0] } : { finished: false, reason: "lease_not_owned" };
}

export async function getAutonomyStatus() {
  const sql = getDatabase();
  const [controlRows, poles, runs] = await Promise.all([
    sql.unsafe("SELECT globally_paused,emergency_stopped,updated_by,updated_at FROM autonomy_controls WHERE singleton=true"),
    sql.unsafe("SELECT u.id,u.name,u.status,pm.autonomy_enabled,pm.paused_at,pm.cadence_minutes,pm.next_cycle_at,pm.cycle_budget_limit,pm.monthly_budget_limit FROM pole_mandates pm JOIN organizational_units u ON u.id=pm.unit_id ORDER BY u.name"),
    sql.unsafe("SELECT status,COUNT(*)::int AS count FROM orchestration_runs WHERE run_type='proactive_cycle' GROUP BY status")
  ]);
  return {
    control: controlRows[0] ?? {globally_paused:true,emergency_stopped:true},
    poles,
    runs: Object.fromEntries(runs.map(row=>[row.status,row.count]))
  };
}

export async function setAutonomyControl({ globallyPaused, emergencyStopped, actorId } = {}) {
  if (typeof globallyPaused !== "boolean" && typeof emergencyStopped !== "boolean") {
    throw Object.assign(new Error("Un état de pause ou d'arrêt d'urgence est obligatoire."), { statusCode: 400 });
  }
  const sql = getDatabase();
  return sql.begin(async tx => {
    const current = await readControl(tx);
    const nextEmergency = typeof emergencyStopped === "boolean" ? emergencyStopped : current.emergency_stopped;
    const requestedPause = typeof globallyPaused === "boolean" ? globallyPaused : current.globally_paused;
    const nextPause = nextEmergency ? true : requestedPause;
    const rows = await tx.unsafe(
      "UPDATE autonomy_controls SET globally_paused=$1,emergency_stopped=$2,updated_by=$3,updated_at=now() WHERE singleton=true RETURNING globally_paused,emergency_stopped,updated_by,updated_at",
      [nextPause,nextEmergency,actorId ?? null]
    );
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('president',$1,$2,'autonomy_control','global',$3::jsonb)",
      [actorId ?? null,nextEmergency ? "autonomy.emergency_stop" : (nextPause ? "autonomy.paused" : "autonomy.resumed"),JSON.stringify(rows[0])]
    );
    return rows[0];
  });
}
