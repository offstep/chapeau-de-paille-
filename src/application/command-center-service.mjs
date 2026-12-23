import { randomUUID } from "node:crypto";
import { ACTION, authorize } from "../domain/policy.mjs";
import { getDatabase } from "../infrastructure/database.mjs";
import { routeApprovedMission } from "./orchestration-service.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses = {
  project: ["planned", "active", "paused", "completed", "archived"],
  pole: ["active", "paused", "closed"],
  mission: ["draft", "proposed", "approved", "in_progress", "blocked", "completed", "failed", "cancelled"],
  agent: ["planned", "training", "active", "paused", "retired"]
};
const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
const clean = (value, min, max, label, optional = false) => {
  if (optional && (value === undefined || value === null || value === "")) return null;
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) fail(label);
  return value.trim();
};
const json = value => JSON.stringify(value && typeof value === "object" && !Array.isArray(value) ? value : {});
function permission(actor) {
  if (actor.status && actor.status !== "active") fail("Ce compte n'est pas actif.", 403);
  const result = authorize({ role: actor.role, action: ACTION.MANAGE_WORKSPACE });
  if (!result.allowed) fail(result.reason, 403);
}
async function audit(tx, actor, action, entityType, entityId, state) {
  await tx.unsafe("INSERT INTO audit_events (actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES ($1,$2,$3,$4,$5,$6::jsonb)",
    [actor.role === "president" ? "president" : "agent", actor.actorId, action, entityType, entityId, json(state)]);
}
async function bodyFor(readBody) { return await readBody(); }

export async function handleCommandCenterRequest({ method, pathname, actor, readBody }) {
  const handled = pathname === "/api/command-center/overview" || pathname === "/api/projects" || pathname === "/api/poles" || new RegExp("^/api/(projects|poles|missions|agents)/[0-9a-f-]{36}$", "i").test(pathname) || new RegExp("^/api/missions/[0-9a-f-]{36}/route$", "i").test(pathname) || (method === "POST" && new RegExp("^/api/(projects|poles|missions|agents)$").test(pathname));
  if (!handled) return null;
  if (method === "GET") { const readAccess = authorize({ role: actor.role, action: ACTION.VIEW_REPORTS }); if (!readAccess.allowed) fail(readAccess.reason, 403); }
  const sql = getDatabase();
  if (method === "GET" && pathname === "/api/command-center/overview") {
    const [agents, missions, projects, poles, events] = await Promise.all([
      sql.unsafe("SELECT a.id,a.name,a.status,a.role,a.unit_id,a.project_id,a.updated_at,work.title AS current_mission_title,work.status AS current_mission_status,work.progress AS current_mission_progress FROM agents a LEFT JOIN LATERAL (SELECT m.title,m.status,m.progress FROM mission_agents ma JOIN missions m ON m.id=ma.mission_id WHERE ma.agent_id=a.id AND m.status NOT IN ('completed','cancelled') ORDER BY CASE WHEN ma.assignment_role='lead' THEN 0 ELSE 1 END,m.updated_at DESC LIMIT 1) work ON true ORDER BY a.updated_at DESC LIMIT 100"),
      sql.unsafe("SELECT m.id,m.title,m.status,m.priority,m.progress,m.project_id,m.unit_id,m.lead_agent_id,m.updated_at,COALESCE((SELECT json_agg(ma.agent_id) FROM mission_agents ma WHERE ma.mission_id=m.id),'[]'::json) AS agent_ids FROM missions m WHERE m.status NOT IN ('completed','cancelled') ORDER BY m.updated_at DESC LIMIT 100"),
      sql.unsafe("SELECT id,name,status,pole_id,updated_at FROM projects WHERE status <> 'archived' ORDER BY updated_at DESC LIMIT 50"),
      sql.unsafe("SELECT id,name,status,updated_at FROM organizational_units WHERE unit_type='pole' ORDER BY name LIMIT 50"),
      sql.unsafe("SELECT id,action,entity_type,entity_id,occurred_at FROM audit_events ORDER BY occurred_at DESC LIMIT 30")
    ]);
    return { status: 200, payload: { overview: { agents, missions, projects, poles, events, generatedAt: new Date().toISOString() } } };
  }
  if (method === "GET" && pathname === "/api/projects") {
    const projects = await sql.unsafe("SELECT p.*,u.name AS pole_name,a.name AS owner_agent_name FROM projects p LEFT JOIN organizational_units u ON u.id=p.pole_id LEFT JOIN agents a ON a.id=p.owner_agent_id ORDER BY p.updated_at DESC LIMIT 100");
    return { status: 200, payload: { projects } };
  }
  if (method === "GET" && pathname === "/api/poles") {
    const poles = await sql.unsafe("SELECT id,name,unit_type,parent_id,status,metadata,created_at,updated_at FROM organizational_units WHERE unit_type='pole' ORDER BY name LIMIT 100");
    return { status: 200, payload: { poles } };
  }
  if (method === "POST" && pathname === "/api/projects") {
    permission(actor); const b = await bodyFor(readBody);
    const name = clean(b.name, 2, 160, "Le nom du projet doit contenir 2 à 160 caractères.");
    const description = clean(b.description ?? "", 0, 4000, "Description trop longue.");
    const status = statuses.project.includes(b.status) ? b.status : "planned";
    const poleId = b.pole_id || null; const ownerId = b.owner_agent_id || null;
    if (poleId && !UUID.test(poleId)) fail("Pôle invalide.");
    if (ownerId && !UUID.test(ownerId)) fail("Agent responsable invalide.");
    const id = randomUUID();
    const project = await sql.begin(async tx => {
      const rows = await tx.unsafe("INSERT INTO projects(id,name,description,status,pole_id,owner_agent_id) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",[id,name,description,status,poleId,ownerId]);
      await audit(tx,actor,"project.created","project",id,{name,status}); return rows[0];
    });
    return { status: 201, payload: { project } };
  }
  const projectMatch = pathname.match(/^\/api\/projects\/([0-9a-f-]{36})$/i);
  if (method === "PUT" && projectMatch) {
    permission(actor); const b = await bodyFor(readBody); const id = projectMatch[1];
    const name = clean(b.name,2,160,"Nom de projet invalide."); const description = clean(b.description ?? "",0,4000,"Description trop longue.");
    if (!statuses.project.includes(b.status)) fail("Statut de projet invalide.");
    const project = await sql.begin(async tx => {
      const rows = await tx.unsafe("UPDATE projects SET name=$2,description=$3,status=$4,pole_id=$5,owner_agent_id=$6,updated_at=now() WHERE id=$1 RETURNING *",[id,name,description,b.status,b.pole_id || null,b.owner_agent_id || null]);
      if (!rows[0]) fail("Projet introuvable.",404);
      await audit(tx,actor,"project.updated","project",id,{name,status:b.status}); return rows[0];
    });
    return { status: 200, payload: { project } };
  }
  if (method === "POST" && pathname === "/api/poles") {
    permission(actor); const b = await bodyFor(readBody); const name = clean(b.name,2,120,"Nom de pôle invalide.");
    const id = randomUUID(); const pole = await sql.begin(async tx => {
      const rows = await tx.unsafe("INSERT INTO organizational_units(id,name,unit_type,parent_id,status,metadata) VALUES($1,$2,'pole',$3,$4,$5::jsonb) RETURNING *",[id,name,b.parent_id || null,statuses.pole.includes(b.status)?b.status:"active",json(b.metadata)]);
      await audit(tx,actor,"pole.created","organizational_unit",id,{name}); return rows[0];
    });
    return { status: 201, payload: { pole } };
  }
  const poleMatch = pathname.match(/^\/api\/poles\/([0-9a-f-]{36})$/i);
  if (method === "PUT" && poleMatch) {
    permission(actor); const b = await bodyFor(readBody); const name = clean(b.name,2,120,"Nom de pôle invalide.");
    if (!statuses.pole.includes(b.status)) fail("Statut de pôle invalide.");
    const pole = await sql.begin(async tx => {
      const rows = await tx.unsafe("UPDATE organizational_units SET name=$2,status=$3,updated_at=now() WHERE id=$1 AND unit_type='pole' RETURNING *",[poleMatch[1],name,b.status]);
      if (!rows[0]) fail("Pôle introuvable.",404);
      await audit(tx,actor,"pole.updated","organizational_unit",poleMatch[1],{name,status:b.status}); return rows[0];
    });
    return { status: 200, payload: { pole } };
  }
  const routeMissionMatch = pathname.match(/^\\/api\\/missions\\/([0-9a-f-]{36})\\/route$/i);
  if (method === "POST" && routeMissionMatch) {
    permission(actor);
    const result = await routeApprovedMission({ missionId: routeMissionMatch[1], actor });
    return { status: result.routed ? 200 : 409, payload: result };
  }
  if (method === "POST" && pathname === "/api/missions") {
    permission(actor); const b = await bodyFor(readBody);
    const title = clean(b.title,2,180,"Titre de mission invalide.");
    const objective = clean(b.objective,3,3000,"Objectif de mission obligatoire.");
    const status = statuses.mission.includes(b.status) ? b.status : "draft";
    const priority = ["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal";
    const id = randomUUID();
    const mission = await sql.begin(async tx => {
      const rows = await tx.unsafe("INSERT INTO missions(id,title,objective,instructions,status,priority,unit_id,lead_agent_id,project_id,budget_limit,due_at,progress) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,0) RETURNING *",
        [id,title,objective,clean(b.instructions??"",0,5000,"Instructions trop longues."),status,priority,b.unit_id||null,b.lead_agent_id||null,b.project_id||null,b.budget_limit??null,b.due_at??null]);
      const agentIds = Array.isArray(b.agent_ids)?[...new Set(b.agent_ids.filter(x=>typeof x==="string"&&UUID.test(x)))].slice(0,30):[];
      for (const agentId of agentIds) await tx.unsafe("INSERT INTO mission_agents(mission_id,agent_id,assignment_role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[id,agentId,agentId===b.lead_agent_id?"lead":"contributor"]);
      await audit(tx,actor,"mission.created","mission",id,{title,status,priority,assignedAgents:agentIds.length}); return rows[0];
    });
    return { status: 201, payload: { mission } };
  }
  const missionMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})$/i);
  if (method === "PUT" && missionMatch) {
    permission(actor); const b = await bodyFor(readBody); const id=missionMatch[1];
    const title=clean(b.title,2,180,"Titre de mission invalide."); const objective=clean(b.objective,3,3000,"Objectif obligatoire.");
    if (!statuses.mission.includes(b.status)) fail("Statut de mission invalide.");
    if (!Number.isInteger(b.progress) || b.progress<0 || b.progress>100) fail("Progression invalide (0 à 100).");
    const agentIds = Array.isArray(b.agent_ids) ? [...new Set(b.agent_ids)] : null;
    if (agentIds && agentIds.some(agentId => typeof agentId !== "string" || !UUID.test(agentId))) fail("Affectation d'agent invalide.");
    if (agentIds && agentIds.length > 30) fail("Une mission ne peut pas dépasser 30 agents.");
    if (b.lead_agent_id && !UUID.test(b.lead_agent_id)) fail("Agent responsable invalide.");
    if (b.project_id && !UUID.test(b.project_id)) fail("Projet invalide.");
    const mission=await sql.begin(async tx=>{
      const rows=await tx.unsafe("UPDATE missions SET title=$2,objective=$3,instructions=$4,status=$5,priority=$6,unit_id=$7,lead_agent_id=$8,project_id=$9,progress=$10,updated_at=now() WHERE id=$1 RETURNING *",
        [id,title,objective,clean(b.instructions??"",0,5000,"Instructions trop longues."),b.status,["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal",b.unit_id||null,b.lead_agent_id||null,b.project_id||null,b.progress]);
      if(!rows[0]) fail("Mission introuvable.",404);
      if (agentIds) {
        const assigned = new Set(agentIds);
        if (b.lead_agent_id) assigned.add(b.lead_agent_id);
        await tx.unsafe("DELETE FROM mission_agents WHERE mission_id=$1", [id]);
        for (const agentId of assigned) await tx.unsafe("INSERT INTO mission_agents(mission_id,agent_id,assignment_role) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [id,agentId,agentId===b.lead_agent_id?"lead":"contributor"]);
      }
      await audit(tx,actor,"mission.updated","mission",id,{title,status:b.status,progress:b.progress,assignedAgents:agentIds?.length}); return rows[0];
    });
    return {status:200,payload:{mission}};
  }
  if (method === "POST" && pathname === "/api/agents") {
    permission(actor); const b=await bodyFor(readBody); const name=clean(b.name,2,120,"Nom d'agent invalide.");
    const role=clean(b.role,2,120,"Rôle d'agent invalide.");
    const status=statuses.agent.includes(b.status)?b.status:"planned";
    const id=randomUUID();
    const agent=await sql.begin(async tx=>{
      const rows=await tx.unsafe("INSERT INTO agents(id,name,role,unit_id,project_id,status,capabilities,permissions) VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb) RETURNING *",
        [id,name,role,b.unit_id||null,b.project_id||null,status,json(b.capabilities),json(b.permissions)]);
      await audit(tx,actor,"agent.profile_created","agent",id,{name,role,status,launched:false}); return rows[0];
    });
    return {status:201,payload:{agent,launched:false}};
  }
  const agentMatch=pathname.match(/^\/api\/agents\/([0-9a-f-]{36})$/i);
  if(method==="PUT"&&agentMatch){
    permission(actor); const b=await bodyFor(readBody); const name=clean(b.name,2,120,"Nom d'agent invalide."); const role=clean(b.role,2,120,"Rôle d'agent invalide.");
    if(!statuses.agent.includes(b.status)) fail("Statut d'agent invalide.");
    const agent=await sql.begin(async tx=>{
      const rows=await tx.unsafe("UPDATE agents SET name=$2,role=$3,unit_id=$4,project_id=$5,status=$6,capabilities=$7::jsonb,permissions=$8::jsonb,updated_at=now() WHERE id=$1 RETURNING *",
        [agentMatch[1],name,role,b.unit_id||null,b.project_id||null,b.status,json(b.capabilities),json(b.permissions)]);
      if(!rows[0]) fail("Agent introuvable.",404);
      await audit(tx,actor,"agent.profile_updated","agent",agentMatch[1],{name,role,status:b.status}); return rows[0];
    });
    return {status:200,payload:{agent,launched:false}};
  }
  return null;
}
