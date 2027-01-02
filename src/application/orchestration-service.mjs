import { chooseAgents, choosePole, createRunIdempotencyKey } from "../domain/orchestration.mjs";
import { getDatabase } from "../infrastructure/database.mjs";

const fail = (message, statusCode=400) => { throw Object.assign(new Error(message), {statusCode}); };

export async function routeApprovedMission({ missionId, actor, database = getDatabase() }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(missionId))) fail("Identifiant de mission invalide.");
  const sql = database;
  return sql.begin(async tx => {
    const missionRows = await tx.unsafe(
      "SELECT id,title,objective,instructions,status,priority,unit_id,lead_agent_id,project_id,budget_limit,required_capabilities FROM missions WHERE id=$1 FOR UPDATE",
      [missionId]
    );
    const mission = missionRows[0];
    if (!mission) fail("Mission introuvable.",404);
    if (!["approved","proposed"].includes(mission.status)) fail("La mission doit être proposée ou approuvée avant son routage.",409);

    const existing = await tx.unsafe("SELECT * FROM orchestration_runs WHERE idempotency_key LIKE $1 LIMIT 1",[`mission:${missionId}:%`]);
    if (existing[0]) return { routed:true, duplicate:true, run:existing[0] };

    const poleRows = await tx.unsafe(
      "SELECT u.id,u.name,u.status,pm.mandate,pm.objectives,pm.director_agent_id,pm.cycle_budget_limit,pm.paused_at,pm.autonomy_enabled,(SELECT COUNT(*)::int FROM agents a WHERE a.unit_id=u.id AND a.status='active') AS active_agents FROM organizational_units u JOIN pole_mandates pm ON pm.unit_id=u.id WHERE u.unit_type='pole' AND u.status='active' AND pm.paused_at IS NULL ORDER BY u.name"
    );
    const poles = poleRows.map(p => ({...p, mandate_status:p.paused_at?"paused":"active", capacity_score:Math.min(1,Number(p.active_agents)/3)}));
    const requestedPole = mission.unit_id ? poles.find(p=>p.id===mission.unit_id) : null;
    const pole = requestedPole ?? choosePole({mission,poles});
    if (!pole) return {routed:false,reason:"no_eligible_pole",message:"Aucun pôle actif avec mandat n'est encore configuré."};

    const agentRows = await tx.unsafe(
      "SELECT a.id,a.name,a.role,a.status,a.capabilities,COALESCE((SELECT SUM(e.xp_delta) FROM agent_experience_events e WHERE e.agent_id=a.id),0)::numeric AS experience_xp,(SELECT COUNT(*)::int FROM orchestration_work_items wi WHERE wi.assigned_agent_id=a.id AND wi.status IN ('assigned','running','review')) AS active_workload FROM agents a WHERE a.unit_id=$1 AND a.status='active' ORDER BY a.name",
      [pole.id]
    );
    const required = Array.isArray(mission.required_capabilities) ? mission.required_capabilities : [];

    // Until an approved decomposition exists, route one actionable work item to one lead.
    // Additional agents must not be advertised as contributors without distinct persisted work.
    const selectedAgents = chooseAgents({requiredCapabilities:required,agents:agentRows},1);
    const assignedIds = selectedAgents.map(a=>a.id);
    const hasTeam = assignedIds.length>0;
    const idempotencyKey = createRunIdempotencyKey({missionId,poleId:pole.id});
    const rationale = {
      method: requestedPole ? "president_preferred_pole" : "prime_minister_mandate_match",
      poleScore: pole.score ?? null,
      poleFit: pole.rationale ?? null,
      requiredCapabilities: required,
      selectedAgents: selectedAgents.map(a=>({id:a.id,name:a.name,score:a.score,rationale:a.rationale})),
      staffingStatus: hasTeam ? "staffed_single_lead_no_decomposition" : "awaiting_capable_agents"
    };
    const runRows = await tx.unsafe(
      "INSERT INTO orchestration_runs(run_type,mission_id,pole_id,status,idempotency_key,requested_by,routing_rationale,assigned_agent_ids,budget_limit,error_code,error_summary) VALUES('commanded_mission',$1,$2,$3,$4,$5,$6::jsonb,$7::uuid[],$8,$9,$10) ON CONFLICT(idempotency_key) DO NOTHING RETURNING *",
      [missionId,pole.id,hasTeam?"queued":"blocked",idempotencyKey,actor?.role ?? "president",JSON.stringify(rationale),assignedIds,mission.budget_limit??0,hasTeam?null:"staffing_required",hasTeam?null:"Aucun agent actif ne possède les compétences requises dans ce pôle."]
    );
    const run = runRows[0] ?? (await tx.unsafe("SELECT * FROM orchestration_runs WHERE idempotency_key=$1",[idempotencyKey]))[0];
    // mission_agents is the current assignment view; discard stale contributors before recording the new lead.
    await tx.unsafe("DELETE FROM mission_agents WHERE mission_id=$1",[missionId]);
    if (hasTeam) {
      await tx.unsafe("UPDATE missions SET unit_id=$2,lead_agent_id=$3,status='in_progress',updated_at=now() WHERE id=$1",[missionId,pole.id,assignedIds[0]]);
      await tx.unsafe(
        "INSERT INTO mission_agents(mission_id,agent_id,assignment_role) VALUES($1,$2,'lead') ON CONFLICT(mission_id,agent_id) DO UPDATE SET assignment_role=EXCLUDED.assignment_role",
        [missionId,assignedIds[0]]
      );
      await tx.unsafe(
        "INSERT INTO orchestration_work_items(run_id,mission_id,pole_id,assigned_agent_id,title,objective,priority,required_capabilities,assignment_rationale) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb)",
        [run.id,missionId,pole.id,assignedIds[0],mission.title,mission.objective,mission.priority,JSON.stringify(required),JSON.stringify(rationale.selectedAgents[0]?.rationale??{})]
      );
    } else {
      await tx.unsafe("UPDATE missions SET unit_id=$2,lead_agent_id=NULL,status='blocked',updated_at=now() WHERE id=$1",[missionId,pole.id]);
    }
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES($1,$2,'mission.routed','mission',$3,$4::jsonb)",
      [actor?.role==="president"?"president":"agent",actor?.actorId??null,missionId,JSON.stringify({pole_id:pole.id,run_id:run.id,staffed:hasTeam,rationale})]
    );
    return {routed:true,run,pole:{id:pole.id,name:pole.name},agents:selectedAgents.map(a=>({id:a.id,name:a.name,score:a.score})),staffed:hasTeam};
  });
}
