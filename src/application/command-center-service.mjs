import { randomUUID } from "node:crypto";
import { ACTION, authorize } from "../domain/policy.mjs";
import { getDatabase } from "../infrastructure/database.mjs";
import { routeApprovedMission } from "./orchestration-service.mjs";
import { processNextMissionRun } from "./mission-worker-service.mjs";
import { inngest } from "../inngest/client.mjs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses = {
  project: ["planned", "active", "paused", "completed", "archived"],
  pole: ["active", "paused", "closed"],
  mission: ["draft", "proposed", "approved", "in_progress", "blocked", "completed", "failed", "cancelled", "archived", "deleted"],
  agent: ["planned", "training", "active", "paused", "retired"]
};
export function restoredMissionStatus({ previousStatus, result }) {
  const restorableStatuses = statuses.mission.filter(status => status !== "deleted");
  if (restorableStatuses.includes(previousStatus)) {
    return previousStatus === "in_progress" ? "proposed" : previousStatus;
  }
  return result?.text ? "completed" : "proposed";
}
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

export async function handleCommandCenterRequest({ method, pathname, actor, readBody, env = process.env }) {
  const handled = pathname === "/api/command-center/overview" || pathname === "/api/projects" || pathname === "/api/poles" || pathname === "/api/pole-parents" || new RegExp("^/api/(projects|poles|missions|agents)/[0-9a-f-]{36}$", "i").test(pathname) || new RegExp("^/api/missions/[0-9a-f-]{36}/(route|archive|restore)$", "i").test(pathname) || (method === "DELETE" && new RegExp("^/api/missions/[0-9a-f-]{36}$", "i").test(pathname)) || (method === "POST" && new RegExp("^/api/(projects|poles|missions|agents)$").test(pathname));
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
  if (method === "GET" && pathname === "/api/pole-parents") {
    const parents = await sql.unsafe("SELECT id,name,unit_type,status FROM organizational_units WHERE unit_type IN ('ministry','prime_minister') AND status='active' ORDER BY CASE WHEN unit_type='ministry' THEN 0 ELSE 1 END,name");
    return { status: 200, payload: { parents } };
  }
  if (method === "GET" && pathname === "/api/projects") {
    const projects = await sql.unsafe("SELECT p.*,u.name AS pole_name,a.name AS owner_agent_name FROM projects p LEFT JOIN organizational_units u ON u.id=p.pole_id LEFT JOIN agents a ON a.id=p.owner_agent_id ORDER BY p.updated_at DESC LIMIT 100");
    return { status: 200, payload: { projects } };
  }
  if (method === "GET" && pathname === "/api/poles") {
    const poles = await sql.unsafe("SELECT u.id,u.name,u.unit_type,u.parent_id,u.status,u.metadata,u.created_at,u.updated_at,pm.mandate,pm.objectives,pm.autonomy_enabled,pm.cadence_minutes,pm.director_agent_id FROM organizational_units u LEFT JOIN pole_mandates pm ON pm.unit_id=u.id WHERE u.unit_type='pole' ORDER BY u.name LIMIT 100");
    return { status: 200, payload: { poles } };
  }
  const poleDetailMatch = pathname.match(/^\/api\/poles\/([0-9a-f-]{36})$/i);
  if (method === "GET" && poleDetailMatch) {
    const id = poleDetailMatch[1];
    const [poleRows, agents, missions, projects] = await Promise.all([
      sql.unsafe("SELECT u.id,u.name,u.unit_type,u.parent_id,u.status,u.metadata,u.created_at,u.updated_at,pm.mandate,pm.objectives,pm.autonomy_enabled,pm.cadence_minutes,pm.director_agent_id FROM organizational_units u LEFT JOIN pole_mandates pm ON pm.unit_id=u.id WHERE u.id=$1 AND u.unit_type='pole' LIMIT 1", [id]),
      sql.unsafe("SELECT a.id,a.name,a.role,a.status,a.capabilities,a.project_id,a.created_at,a.updated_at FROM agents a WHERE a.unit_id=$1 ORDER BY a.created_at DESC", [id]),
      sql.unsafe("SELECT m.id,m.title,m.objective,m.status,m.priority,m.progress,m.project_id,m.updated_at FROM missions m WHERE m.unit_id=$1 ORDER BY m.updated_at DESC LIMIT 100", [id]),
      sql.unsafe("SELECT p.id,p.name,p.description,p.status,p.owner_agent_id,p.updated_at FROM projects p WHERE p.pole_id=$1 ORDER BY p.updated_at DESC LIMIT 100", [id])
    ]);
    if (!poleRows[0]) fail("Pôle introuvable.", 404);
    return { status: 200, payload: { pole: poleRows[0], agents, missions, projects } };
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
      const mandate = clean(b.mandate ?? "",0,4000,"Mandat trop long.");
      const objectives = Array.isArray(b.objectives) ? b.objectives.filter(x=>typeof x==="string").map(x=>x.trim()).filter(Boolean).slice(0,20) : [];
      const defaultParent = b.parent_id ? null : (await tx.unsafe("SELECT id FROM organizational_units WHERE unit_type='prime_minister' ORDER BY created_at LIMIT 1"))[0];
      const parentId = b.parent_id || defaultParent?.id || null;
      if (parentId && !UUID.test(parentId)) fail("Rattachement organisationnel invalide.");
      if (parentId) {
        const validParent = await tx.unsafe("SELECT id FROM organizational_units WHERE id=$1 AND unit_type IN ('ministry','prime_minister') AND status='active' LIMIT 1",[parentId]);
        if (!validParent[0]) fail("Le pôle doit être rattaché à un ministère ou au Premier ministre actif.",409);
      }
      const rows = await tx.unsafe("INSERT INTO organizational_units(id,name,unit_type,parent_id,status,metadata) VALUES($1,$2,'pole',$3,$4,$5::jsonb) RETURNING *",[id,name,parentId,statuses.pole.includes(b.status)?b.status:"active",json(b.metadata)]);
      await tx.unsafe("INSERT INTO pole_mandates(unit_id,mandate,objectives,autonomy_enabled,cadence_minutes,cycle_budget_limit,monthly_budget_limit) VALUES($1,$2,$3::jsonb,$4,$5,$6,$7)",[id,mandate,JSON.stringify(objectives),b.autonomy_enabled===true,Math.max(60,Math.min(10080,Number(b.cadence_minutes)||360)),Math.max(0,Number(b.cycle_budget_limit)||0),Math.max(0,Number(b.monthly_budget_limit)||0)]);
      await audit(tx,actor,"pole.created","organizational_unit",id,{name,mandate,objectives}); return {...rows[0],mandate,objectives,autonomy_enabled:b.autonomy_enabled===true};
    });
    return { status: 201, payload: { pole } };
  }
  const poleMatch = pathname.match(/^\/api\/poles\/([0-9a-f-]{36})$/i);
  if (method === "PUT" && poleMatch) {
    permission(actor); const b = await bodyFor(readBody); const name = clean(b.name,2,120,"Nom de pôle invalide.");
    if (!statuses.pole.includes(b.status)) fail("Statut de pôle invalide.");
    const pole = await sql.begin(async tx => {
      const currentUnitRows = await tx.unsafe("SELECT id,parent_id FROM organizational_units WHERE id=$1 AND unit_type='pole' LIMIT 1",[poleMatch[1]]);
      if (!currentUnitRows[0]) fail("Pôle introuvable.",404);
      const parentId = b.parent_id === undefined ? currentUnitRows[0].parent_id : (b.parent_id || null);
      if (parentId && !UUID.test(parentId)) fail("Rattachement organisationnel invalide.");
      if (parentId) {
        const validParent = await tx.unsafe("SELECT id FROM organizational_units WHERE id=$1 AND unit_type IN ('ministry','prime_minister') AND status='active' LIMIT 1",[parentId]);
        if (!validParent[0]) fail("Le pôle doit être rattaché à un ministère ou au Premier ministre actif.",409);
      }
      const rows = await tx.unsafe("UPDATE organizational_units SET name=$2,status=$3,parent_id=$4,updated_at=now() WHERE id=$1 AND unit_type='pole' RETURNING *",[poleMatch[1],name,b.status,parentId]);
      const existingRows = await tx.unsafe("SELECT * FROM pole_mandates WHERE unit_id=$1 LIMIT 1",[poleMatch[1]]);
      const current = existingRows[0] ?? {};
      const mandate = b.mandate === undefined ? (current.mandate ?? "") : clean(b.mandate,0,4000,"Mandat trop long.");
      const objectives = Array.isArray(b.objectives) ? b.objectives.filter(x=>typeof x==="string").map(x=>x.trim()).filter(Boolean).slice(0,20) : (current.objectives ?? []);
      const directorAgentId = b.director_agent_id === undefined ? (current.director_agent_id ?? null) : (b.director_agent_id || null);
      if (directorAgentId && !UUID.test(directorAgentId)) fail("Directeur de pôle invalide.");
      if (directorAgentId) {
        const eligibleDirector = await tx.unsafe("SELECT id FROM agents WHERE id=$1 AND unit_id=$2 AND status='active' LIMIT 1",[directorAgentId,poleMatch[1]]);
        if (!eligibleDirector[0]) fail("Le directeur doit être un agent actif de ce pôle.",409);
      }
      if (directorAgentId && !UUID.test(directorAgentId)) fail("Directeur de pôle invalide.");
      if (directorAgentId) {
        const eligibleDirector = await tx.unsafe("SELECT id FROM agents WHERE id=$1 AND unit_id=$2 AND status='active' LIMIT 1",[directorAgentId,poleMatch[1]]);
        if (!eligibleDirector[0]) fail("Le directeur doit être un agent actif de ce pôle.",409);
      }
      const autonomyEnabled = typeof b.autonomy_enabled === "boolean" ? b.autonomy_enabled : current.autonomy_enabled === true;
      const rawCadence = b.cadence_minutes === undefined ? Number(current.cadence_minutes ?? 360) : Number(b.cadence_minutes);
      if (!Number.isFinite(rawCadence)) fail("Cadence du pôle invalide.");
      const cadenceMinutes = Math.max(60,Math.min(10080,Math.trunc(rawCadence)));
      const parseLimit = (value, fallback, label) => {
        if (value === undefined) return Number(fallback ?? 0);
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 0) fail(label);
        return parsed;
      };
      const cycleBudgetLimit = parseLimit(b.cycle_budget_limit,current.cycle_budget_limit,"Plafond par cycle invalide.");
      const monthlyBudgetLimit = parseLimit(b.monthly_budget_limit,current.monthly_budget_limit,"Plafond mensuel invalide.");
      const mandateRows = await tx.unsafe("INSERT INTO pole_mandates(unit_id,mandate,objectives,director_agent_id,autonomy_enabled,cadence_minutes,cycle_budget_limit,monthly_budget_limit) VALUES($1,$2,$3::jsonb,$4,$5,$6,$7,$8) ON CONFLICT(unit_id) DO UPDATE SET mandate=EXCLUDED.mandate,objectives=EXCLUDED.objectives,director_agent_id=EXCLUDED.director_agent_id,autonomy_enabled=EXCLUDED.autonomy_enabled,cadence_minutes=EXCLUDED.cadence_minutes,cycle_budget_limit=EXCLUDED.cycle_budget_limit,monthly_budget_limit=EXCLUDED.monthly_budget_limit,updated_at=now() RETURNING *",[poleMatch[1],mandate,JSON.stringify(objectives),directorAgentId,autonomyEnabled,cadenceMinutes,cycleBudgetLimit,monthlyBudgetLimit]);
      await audit(tx,actor,"pole.updated","organizational_unit",poleMatch[1],{name,status:b.status,parent_id:parentId,mandate,objectives,autonomy_enabled:autonomyEnabled}); return {...rows[0],...mandateRows[0]};
    });
    return { status: 200, payload: { pole } };
  }
  const routeMissionMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})\/route$/i);
  if (method === "POST" && routeMissionMatch) {
    permission(actor);
    const result = await routeApprovedMission({ missionId: routeMissionMatch[1], actor });
    if (!result.routed || !result.staffed) return { status: result.routed ? 200 : 409, payload: result.routed ? result : { ...result, error: result.message } };
    // Execute synchronously; Inngest must not be a prerequisite for mission execution.
    const execution = await processNextMissionRun({
      database: getDatabase(),
      env,
      workerId: "mission-launch:" + randomUUID(),
      missionId: routeMissionMatch[1]
    });
    return { status: 200, payload: { ...result, execution } };
  }
  if (method === "POST" && pathname === "/api/missions") {
    permission(actor); const b = await bodyFor(readBody);
    const title = clean(b.title,2,180,"Titre de mission invalide.");
    const objective = clean(b.objective,3,3000,"Objectif de mission obligatoire.");
    const status = statuses.mission.includes(b.status) ? b.status : "draft";
    const priority = ["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal";
    const providerConnectionId = b.ai_provider_connection_id ?? null;
    const providerId = b.ai_provider_id ?? null;
    const model = b.ai_model ?? null;
    if ((providerConnectionId || providerId || model) && !(providerConnectionId && providerId && model)) fail("Le fournisseur, la connexion et le modèle doivent être sélectionnés ensemble.");
    if (providerConnectionId) {
      if (!UUID.test(providerConnectionId) || typeof providerId !== "string" || !/^[a-zA-Z0-9._:-]{1,100}$/.test(providerId) ||
          typeof model !== "string" || !/^[a-zA-Z0-9._:/-]{1,160}$/.test(model)) fail("Sélection du fournisseur IA invalide.");
      const connections = await sql.unsafe("SELECT c.id,c.provider_id,c.status,c.last_tested_at,c.secret_ref,v.ciphertext,v.iv,v.auth_tag FROM integration_connections c LEFT JOIN integration_secret_vault v ON v.id::text=c.secret_ref WHERE c.id=$1 LIMIT 1",[providerConnectionId]);
      const connection = connections[0];
      if (!connection || connection.provider_id !== providerId || connection.status !== "connected" || !connection.last_tested_at || !connection.secret_ref || !connection.ciphertext) fail("La connexion fournisseur doit être active et testée avant de lancer une mission.",409);
      const { getIntegrationAdapter } = await import("../integrations/adapter-registry.mjs");
      const { decryptSecret } = await import("../integrations/secret-vault.mjs");
      const adapter = getIntegrationAdapter(providerId);
      if (typeof adapter?.listModels !== "function" || typeof adapter?.execute !== "function") fail("Ce fournisseur ne prend pas en charge les missions IA.",501);
      const secret = decryptSecret(connection);
      const models = await adapter.listModels({secret,connection:{id:providerConnectionId,providerId}});
      if (!models.some(item => item.id === model)) fail("Le modèle choisi ne figure plus dans le catalogue fournisseur.",409);
    }
    const id = randomUUID();
    const mission = await sql.begin(async tx => {
      const requiredCapabilities = Array.isArray(b.required_capabilities) ? [...new Set(b.required_capabilities.filter(x=>typeof x==="string").map(x=>x.trim()).filter(Boolean))].slice(0,30) : [];
      const rows = await tx.unsafe("INSERT INTO missions(id,title,objective,instructions,status,priority,unit_id,lead_agent_id,project_id,budget_limit,due_at,progress,required_capabilities,ai_provider_connection_id,ai_provider_id,ai_model) VALUES($1,$2,$3,$4,$5,$6,$7,NULL,$8,$9,$10,0,$11::jsonb,$12,$13,$14) RETURNING *",
        [id,title,objective,clean(b.instructions??"",0,5000,"Instructions trop longues."),status,priority,b.unit_id||null,b.project_id||null,b.budget_limit??null,b.due_at??null,JSON.stringify(requiredCapabilities),providerConnectionId,providerId,model]);
      await audit(tx,actor,"mission.created","mission",id,{title,status,priority,requiredCapabilities,assignedAgents:0,providerId,model}); return rows[0];
    });
    return { status: 201, payload: { mission } };
  }
  const missionActionMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})\/(archive|restore)$/i);
  if (method === "POST" && missionActionMatch) {
    permission(actor);
    const [, id, action] = missionActionMatch;
    const mission = await sql.begin(async tx => {
      const target = await tx.unsafe("SELECT id,status,result FROM missions WHERE id=$1 FOR UPDATE", [id]);
      if (!target[0] || (target[0].status === "deleted" && action !== "restore")) fail("Mission introuvable.", 404);
      if (action === "archive") {
        if (target[0].status === "in_progress") {
          await tx.unsafe("UPDATE orchestration_runs SET status='cancelled',completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE mission_id=$1 AND status='queued'", [id]);
          await tx.unsafe("UPDATE orchestration_work_items SET status='cancelled',updated_at=now() WHERE mission_id=$1 AND status IN ('queued','assigned')", [id]);
        }
        const rows = await tx.unsafe("UPDATE missions SET status='archived',updated_at=now() WHERE id=$1 RETURNING *", [id]);
        await audit(tx,actor,"mission.archived","mission",id,{previousStatus:target[0].status});
        return rows[0];
      }
      const lifecycleEvents = await tx.unsafe("SELECT after_state->>'previousStatus' AS previous_status FROM audit_events WHERE entity_type='mission' AND entity_id=$1 AND action IN ('mission.archived','mission.deleted') ORDER BY occurred_at DESC LIMIT 1", [id]);
      const restoredStatus = restoredMissionStatus({ previousStatus: lifecycleEvents[0]?.previous_status, result: target[0].result });
      const rows = await tx.unsafe("UPDATE missions SET status=$2,updated_at=now() WHERE id=$1 RETURNING *", [id,restoredStatus]);
      await audit(tx,actor,"mission.restored","mission",id,{status:restoredStatus,softRestore:target[0].status === "deleted"});
      return rows[0];
    });
    return {status:200,payload:{mission}};
  }
  const missionDeleteMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})$/i);
  if (method === "DELETE" && missionDeleteMatch) {
    permission(actor);
    const id = missionDeleteMatch[1];
    const mission = await sql.begin(async tx => {
      const target = await tx.unsafe("SELECT id,status FROM missions WHERE id=$1 FOR UPDATE", [id]);
      if (!target[0] || target[0].status === "deleted") fail("Mission introuvable.",404);
      await tx.unsafe("UPDATE orchestration_runs SET status='cancelled',completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE mission_id=$1 AND status IN ('queued','running')", [id]);
      await tx.unsafe("UPDATE orchestration_work_items SET status='cancelled',updated_at=now() WHERE mission_id=$1 AND status IN ('queued','assigned','running')", [id]);
      const rows = await tx.unsafe("UPDATE missions SET status='deleted',updated_at=now() WHERE id=$1 RETURNING id,title,status", [id]);
      await audit(tx,actor,"mission.deleted","mission",id,{previousStatus:target[0].status,softDelete:true});
      return rows[0];
    });
    return {status:200,payload:{deleted:true,mission}};
  }
  const missionMatch = pathname.match(/^\/api\/missions\/([0-9a-f-]{36})$/i);
  if (method === "PUT" && missionMatch) {
    permission(actor); const b = await bodyFor(readBody); const id=missionMatch[1];
    const title=clean(b.title,2,180,"Titre de mission invalide."); const objective=clean(b.objective,3,3000,"Objectif obligatoire.");
    if (!statuses.mission.includes(b.status)) fail("Statut de mission invalide.");
    if (!Number.isInteger(b.progress) || b.progress<0 || b.progress>100) fail("Progression invalide (0 à 100).");
    if (b.unit_id && !UUID.test(b.unit_id)) fail("Pôle invalide.");
    if (b.project_id && !UUID.test(b.project_id)) fail("Projet invalide.");
    const mission=await sql.begin(async tx=>{
      const rows=await tx.unsafe("UPDATE missions SET title=$2,objective=$3,instructions=$4,status=$5,priority=$6,unit_id=$7,project_id=$8,progress=$9,required_capabilities=$10::jsonb,updated_at=now() WHERE id=$1 RETURNING *",
        [id,title,objective,clean(b.instructions??"",0,5000,"Instructions trop longues."),b.status,["low","normal","high","urgent"].includes(b.priority)?b.priority:"normal",b.unit_id||null,b.project_id||null,b.progress,JSON.stringify(Array.isArray(b.required_capabilities)?b.required_capabilities.filter(x=>typeof x==="string").map(x=>x.trim()).filter(Boolean).slice(0,30):[])]);
      if(!rows[0]) fail("Mission introuvable.",404);
      await audit(tx,actor,"mission.updated","mission",id,{title,status:b.status,progress:b.progress,routingManagedByPrimeMinister:true}); return rows[0];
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
