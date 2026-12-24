import { getDatabase } from "../infrastructure/database.mjs";
import { AGENT_PROFILE_IDS, getAgentProfile } from "../domain/agent-registry.mjs";
import { rankAgents } from "../domain/orchestration.mjs";
import { normalizeLeaseSeconds, validateWorkItemWorkerInput, validateWorkItemDispatcherInput, normalizeDirectorDelegations } from "../domain/work-items.mjs";

const readControl = async tx => {
  const rows = await tx.unsafe(
    "SELECT globally_paused,emergency_stopped FROM autonomy_controls WHERE singleton=true FOR UPDATE"
  );
  return rows[0] ?? { globally_paused: true, emergency_stopped: true };
};

export async function claimNextAssignedWorkItem({ workerId, leaseSeconds = 120 } = {}) {
  const input = validateWorkItemDispatcherInput({workerId});
  const lease = normalizeLeaseSeconds(leaseSeconds);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return { claimed:false, reason:control.emergency_stopped ? "emergency_stop" : "globally_paused" };
    }
    await tx.unsafe(
      "UPDATE orchestration_work_items SET status='failed',error_code='lease_exhausted',error_summary='Le bail a expiré après le nombre maximal de tentatives.',completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE status='running' AND lease_expires_at < now() AND attempt_count >= max_attempts"
    );
    await tx.unsafe(
      "UPDATE orchestration_runs r SET status='failed',completed_at=now(),updated_at=now() WHERE r.status IN ('queued','running') AND EXISTS (SELECT 1 FROM orchestration_work_items wi WHERE wi.run_id=r.id AND wi.status IN ('failed','blocked')) AND NOT EXISTS (SELECT 1 FROM orchestration_work_items wi WHERE wi.run_id=r.id AND wi.status IN ('queued','assigned','running','review'))"
    );
    const rows = await tx.unsafe(
      "WITH candidate AS (SELECT wi0.id FROM orchestration_work_items wi0 JOIN agents a ON a.id=wi0.assigned_agent_id JOIN orchestration_runs r ON r.id=wi0.run_id JOIN organizational_units u ON u.id=wi0.pole_id WHERE a.status='active' AND a.profile_id=ANY($3::text[]) AND a.unit_id=wi0.pole_id AND u.status='active' AND r.status IN ('queued','running') AND NOT EXISTS (SELECT 1 FROM orchestration_work_items active_item WHERE active_item.assigned_agent_id=wi0.assigned_agent_id AND active_item.status='running' AND active_item.lease_expires_at > now()) AND (wi0.status='assigned' OR (wi0.status='running' AND wi0.lease_expires_at < now() AND wi0.attempt_count < wi0.max_attempts)) ORDER BY CASE wi0.priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,wi0.created_at,wi0.id LIMIT 1 FOR UPDATE OF wi0,a SKIP LOCKED) UPDATE orchestration_work_items wi SET status='running',lease_owner=$1,lease_expires_at=now()+($2 * interval '1 second'),heartbeat_at=now(),started_at=COALESCE(wi.started_at,now()),attempt_count=wi.attempt_count+1,updated_at=now() FROM candidate WHERE wi.id=candidate.id RETURNING wi.id,wi.run_id,wi.parent_work_item_id,wi.mission_id,wi.pole_id,wi.assigned_agent_id,wi.title,wi.objective,wi.priority,wi.required_capabilities,wi.assignment_rationale,wi.attempt_count,wi.max_attempts,wi.lease_expires_at",
      [input.workerId,lease,AGENT_PROFILE_IDS]
    );
    if (!rows[0]) return {claimed:false,reason:"queue_empty"};
    await tx.unsafe(
      "UPDATE orchestration_runs SET status='running',started_at=COALESCE(started_at,now()),updated_at=now() WHERE id=$1 AND status='queued'",
      [rows[0].run_id]
    );
    const agentRows = await tx.unsafe(
      "SELECT id,name,role,capabilities,permissions,profile_id FROM agents WHERE id=$1 AND status='active' LIMIT 1",
      [rows[0].assigned_agent_id]
    );
    if (!agentRows[0]) return {claimed:false,reason:"assigned_agent_unavailable"};
    const childResults = await tx.unsafe(
      "SELECT id,assigned_agent_id,title,objective,status,result,error_code,error_summary,completed_at FROM orchestration_work_items WHERE parent_work_item_id=$1 ORDER BY created_at,id",
      [rows[0].id]
    );
    return {claimed:true,agent:{...agentRows[0],profile:getAgentProfile(agentRows[0].profile_id)},workItem:rows[0],childResults};
  });
}

export async function heartbeatAssignedWorkItem({ workItemId, agentId, workerId, leaseSeconds = 120 } = {}) {
  const input = validateWorkItemWorkerInput({agentId,workerId});
  const lease = normalizeLeaseSeconds(leaseSeconds);
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return {renewed:false,stopRequested:true,reason:control.emergency_stopped ? "emergency_stop" : "globally_paused"};
    }
    const rows = await tx.unsafe(
      "UPDATE orchestration_work_items wi SET heartbeat_at=now(),lease_expires_at=now()+($4 * interval '1 second'),updated_at=now() WHERE wi.id=$1 AND wi.assigned_agent_id=$2 AND wi.lease_owner=$3 AND wi.status='running' AND wi.lease_expires_at > now() AND EXISTS (SELECT 1 FROM agents a JOIN organizational_units u ON u.id=a.unit_id WHERE a.id=wi.assigned_agent_id AND a.status='active' AND a.unit_id=wi.pole_id AND u.id=wi.pole_id AND u.status='active') AND EXISTS (SELECT 1 FROM orchestration_runs r WHERE r.id=wi.run_id AND r.status='running') RETURNING wi.id,wi.lease_expires_at",
      [workItemId,input.agentId,input.workerId,lease]
    );
    return rows[0] ? {renewed:true,workItem:rows[0]} : {renewed:false,stopRequested:true,reason:"lease_not_owned_or_agent_unavailable"};
  });
}

export async function finishAssignedWorkItem({ workItemId, agentId, workerId, result = {}, error = null } = {}) {
  const input = validateWorkItemWorkerInput({agentId,workerId});
  const safeResult = result && typeof result === "object" && !Array.isArray(result) ? result : {};
  const status = error ? "failed" : "succeeded";
  const errorCode = error && typeof error.code === "string" ? error.code.slice(0,80) : null;
  const errorSummary = error && typeof error.message === "string" ? error.message.slice(0,500) : null;
  const sql = getDatabase();
  return sql.begin(async tx => {
    const rows = await tx.unsafe(
      "UPDATE orchestration_work_items SET status=$4,result=$5::jsonb,error_code=$6,error_summary=$7,completed_at=now(),lease_owner=NULL,lease_expires_at=NULL,updated_at=now() WHERE id=$1 AND assigned_agent_id=$2 AND lease_owner=$3 AND status='running' AND lease_expires_at > now() RETURNING id,run_id,parent_work_item_id,status",
      [workItemId,input.agentId,input.workerId,status,JSON.stringify(safeResult),errorCode,errorSummary]
    );
    if (!rows[0]) return {finished:false,reason:"lease_not_owned"};
    const item = rows[0];
    let parentWoken = false;
    if (item.parent_work_item_id) {
      const siblings = await tx.unsafe(
        "SELECT COUNT(*)::int AS count FROM orchestration_work_items WHERE parent_work_item_id=$1 AND status IN ('queued','assigned','running','review')",
        [item.parent_work_item_id]
      );
      if (Number(siblings[0]?.count ?? 0) === 0) {
        const parent = await tx.unsafe(
          "UPDATE orchestration_work_items SET status='assigned',lease_owner=NULL,lease_expires_at=NULL,heartbeat_at=NULL,assignment_rationale=assignment_rationale || '{\"wakeReason\":\"delegated_work_completed\"}'::jsonb,updated_at=now() WHERE id=$1 AND status='review' RETURNING id,assigned_agent_id",
          [item.parent_work_item_id]
        );
        parentWoken = Boolean(parent[0]);
        if (parent[0]) {
          await tx.unsafe(
            "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('system',NULL,'director.reactivated','orchestration_work_item',$1,$2::jsonb)",
            [parent[0].id,JSON.stringify({trigger_work_item_id:item.id,director_agent_id:parent[0].assigned_agent_id})]
          );
        }
      }
    }
    const remaining = await tx.unsafe(
      "SELECT COUNT(*)::int AS count FROM orchestration_work_items WHERE run_id=$1 AND status IN ('queued','assigned','running','review')",
      [item.run_id]
    );
    if (remaining[0]?.count === 0) {
      const failures = await tx.unsafe(
        "SELECT COUNT(*)::int AS count FROM orchestration_work_items WHERE run_id=$1 AND status IN ('failed','blocked')",
        [item.run_id]
      );
      await tx.unsafe(
        "UPDATE orchestration_runs SET status=$2,completed_at=now(),updated_at=now() WHERE id=$1 AND status IN ('queued','running')",
        [item.run_id,Number(failures[0]?.count ?? 0)>0 ? "failed" : "succeeded"]
      );
    }
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('agent',$1,$2,'orchestration_work_item',$3,$4::jsonb)",
      [input.agentId,status==="succeeded"?"work_item.completed":"work_item.failed",workItemId,JSON.stringify({run_id:item.run_id,parent_work_item_id:item.parent_work_item_id,error_code:errorCode})]
    );
    return {finished:true,workItem:item,parentWoken};
  });
}


export async function delegateAssignedWorkItems({ workItemId, agentId, workerId, delegations } = {}) {
  const input = validateWorkItemWorkerInput({agentId,workerId});
  const tasks = normalizeDirectorDelegations({delegations,directorAgentId:input.agentId});
  const sql = getDatabase();
  return sql.begin(async tx => {
    const control = await readControl(tx);
    if (control.globally_paused || control.emergency_stopped) {
      return {delegated:false,reason:control.emergency_stopped ? "emergency_stop" : "globally_paused"};
    }
    const parentRows = await tx.unsafe(
      "SELECT wi.id,wi.run_id,wi.mission_id,wi.pole_id,wi.assigned_agent_id FROM orchestration_work_items wi JOIN agents a ON a.id=wi.assigned_agent_id JOIN pole_mandates pm ON pm.unit_id=wi.pole_id JOIN organizational_units u ON u.id=wi.pole_id JOIN orchestration_runs r ON r.id=wi.run_id WHERE wi.id=$1 AND wi.assigned_agent_id=$2 AND wi.lease_owner=$3 AND wi.status='running' AND wi.lease_expires_at > now() AND a.status='active' AND a.unit_id=wi.pole_id AND pm.director_agent_id=a.id AND u.status='active' AND r.status='running' FOR UPDATE OF wi",
      [workItemId,input.agentId,input.workerId]
    );
    const parent = parentRows[0];
    if (!parent) return {delegated:false,reason:"director_lease_not_owned"};
    const recipientIds = tasks.map(task=>task.assignedAgentId);
    const recipientRows = await tx.unsafe(
      "SELECT id,name,capabilities,profile_id FROM agents WHERE id=ANY($1::uuid[]) AND unit_id=$2 AND status='active' AND profile_id=ANY($3::text[])",
      [recipientIds,parent.pole_id,AGENT_PROFILE_IDS]
    );
    if (recipientRows.length !== recipientIds.length) {
      return {delegated:false,reason:"recipient_not_active_in_pole"};
    }
    const recipients = new Map(recipientRows.map(agent=>[agent.id,agent]));
    const incapable = tasks.filter(task => task.requiredCapabilities.length > 0 && !rankAgents({
      requiredCapabilities:task.requiredCapabilities,
      agents:[recipients.get(task.assignedAgentId)]
    }).length);
    if (incapable.length) {
      return {delegated:false,reason:"recipient_lacks_required_capabilities",agentIds:incapable.map(task=>task.assignedAgentId)};
    }
    const created = [];
    for (const task of tasks) {
      const recipient = recipients.get(task.assignedAgentId);
      const rows = await tx.unsafe(
        "INSERT INTO orchestration_work_items(run_id,parent_work_item_id,mission_id,pole_id,assigned_agent_id,title,objective,priority,required_capabilities,assignment_rationale,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,'assigned') RETURNING id,assigned_agent_id,title,objective,priority,status",
        [parent.run_id,parent.id,parent.mission_id,parent.pole_id,task.assignedAgentId,task.title,task.objective,task.priority,JSON.stringify(task.requiredCapabilities),JSON.stringify({assignedByDirector:input.agentId,recipientName:recipient.name,requiredCapabilities:task.requiredCapabilities})]
      );
      created.push(rows[0]);
      if (parent.mission_id) {
        await tx.unsafe(
          "INSERT INTO mission_agents(mission_id,agent_id,assignment_role) VALUES($1,$2,'contributor') ON CONFLICT(mission_id,agent_id) DO UPDATE SET assignment_role='contributor'",
          [parent.mission_id,task.assignedAgentId]
        );
      }
    }
    await tx.unsafe(
      "UPDATE orchestration_work_items SET status='review',lease_owner=NULL,lease_expires_at=NULL,heartbeat_at=NULL,assignment_rationale=assignment_rationale || $2::jsonb,updated_at=now() WHERE id=$1",
      [parent.id,JSON.stringify({delegatedCount:created.length})]
    );
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,after_state) VALUES('agent',$1,'director.work_delegated','orchestration_work_item',$2,$3::jsonb)",
      [input.agentId,parent.id,JSON.stringify({delegated_work_item_ids:created.map(item=>item.id),recipient_agent_ids:recipientIds})]
    );
    return {delegated:true,parentWorkItemId:parent.id,workItems:created};
  });
}
