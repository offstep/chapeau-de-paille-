import { choosePole, createRunIdempotencyKey, createDirectorHandoff } from "../domain/orchestration.mjs";
import { getDatabase } from "../infrastructure/database.mjs";
import { AGENT_PROFILE_IDS } from "../domain/agent-registry.mjs";

const fail = (message, statusCode=400) => { throw Object.assign(new Error(message), {statusCode}); };

export async function routeApprovedMission({ missionId, actor }) {
  if (!/^[0-9a-f-]{36}$/i.test(String(missionId))) fail("Identifiant de mission invalide.");
  const sql = getDatabase();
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

    // A pole is eligible only when its designated director is active and belongs to it.
    const poleRows = await tx.unsafe(
      "SELECT u.id,u.name,u.status,pm.mandate,pm.objectives,pm.director_agent_id,pm.cycle_budget_limit,pm.paused_at,pm.autonomy_enabled,d.id AS active_director_id,d.name AS director_name,d.role AS director_role,d.status AS director_status,d.profile_id AS director_profile_id,(SELECT COUNT(*)::int FROM agents a WHERE a.unit_id=u.id AND a.status='active' AND a.profile_id=ANY($1::text[])) AS active_agents FROM organizational_units u JOIN pole_mandates pm ON pm.unit_id=u.id JOIN agents d ON d.id=pm.director_agent_id AND d.unit_id=u.id AND d.status='active' AND d.profile_id=ANY($1::text[]) WHERE u.unit_type='pole' AND u.status='active' AND pm.paused_at IS NULL ORDER BY u.name",
      [AGENT_PROFILE_IDS]
    );
    const poles = poleRows.map(p => ({...p, mandate_status:"active", capacity_score:Math.min(1,Number(p.active_agents)/3)}));
    const requestedPole = mission.unit_id ? poles.find(p=>p.id===mission.unit_id) : null;
    if (mission.unit_id && !requestedPole) {
      return {routed:false,reason:"requested_pole_without_active_director",message:"Le pôle demandé n'a pas de directeur actif désigné. La mission reste en attente."};
    }
    const pole = requestedPole ?? choosePole({mission,poles});
    if (!pole) return {routed:false,reason:"no_eligible_pole",message:"Aucun pôle actif avec mandat et directeur actif n'est configuré."};

    const director = {id:pole.active_director_id,name:pole.director_name,role:pole.director_role,status:pole.director_status,unit_id:pole.id,profile_id:pole.director_profile_id};
    const handoff = createDirectorHandoff({mission,pole,director});
    if (!handoff) return {routed:false,reason:"director_unavailable",message:"Le directeur du pôle n'est plus disponible. La mission reste en attente."};

    const idempotencyKey = createRunIdempotencyKey({missionId,poleId:pole.id});
    const rationale = {
      ...handoff.rationale,
      poleScore: pole.score ?? null,
      poleFit: pole.rationale ?? null,
      requestedBy: actor?.role ?? "president"
    };
    const runRows = await tx.unsafe(
      "INSERT INTO orchestration_runs(run_type,mission_id,pole_id,status,idempotency_key,requested_by,routing_rationale,assigned_agent_ids,budget_limit) VALUES('commanded_mission',$1,$2,'queued',$3,$4,$5::jsonb,$6::uuid[],$7) ON CONFLICT(idempotency_key) DO NOTHING RETURNING *",
      [missionId,pole.id,idempotencyKey,actor?.role ?? "president",JSON.stringify(rationale),handoff.assignedAgentIds,mission.budget_limit??0]
    );
    const run = runRows[0] ?? (await tx.unsafe("SELECT * FROM orchestration_runs WHERE idempotency_key=$1",[idempotencyKey]))[0];

    // The director receives the first work item. Teammates are not selected or awakened here.
    await tx.unsafe("UPDATE missions SET unit_id=$2,lead_agent_id=$3,status='in_progress',updated_at=now() WHERE id=$1",[missionId,pole.id,director.id]);
    await tx.unsafe(
      "INSERT INTO mission_agents(mission_id,agent_id,assignment_role) VALUES($1,$2,'lead') ON CONFLICT(mission_id,agent_id) DO UPDATE SET assignment_role='lead'",
      [missionId,director.id]
    );
    await tx.unsafe(
      "INSERT INTO orchestration_work_items(run_id,mission_id,pole_id,assigned_agent_id,title,objective,priority,required_capabilities,assignment_rationale,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,'assigned')",
      [run.id,missionId,pole.id,director.id,mission.title,mission.objective,mission.priority,JSON.stringify(Array.isArray(mission.required_capabilities)?mission.required_capabilities:[]),JSON.stringify({role:"pole_director",nextStep:"analyze_and_delegate"})]
    );
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES($1,$2,'mission.routed_to_director','mission',$3,$4::jsonb)",
      [actor?.role==="president"?"president":"agent",actor?.actorId??null,missionId,JSON.stringify({pole_id:pole.id,run_id:run.id,director_id:director.id,teammates_selected:0,rationale})]
    );
    return {routed:true,run,pole:{id:pole.id,name:pole.name},director:{id:director.id,name:director.name},agents:[],staffed:true,delegation:"awaiting_director_decision"};
  });
}
