import { getDatabase } from "../infrastructure/database.mjs";

export async function recordSkillUsage({ usage }) {
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "INSERT INTO skill_usage_events (agent_id,mission_id,skill_id,skill_version,phase,provider,model,input_tokens,output_tokens,token_count_source,cost_amount,currency,request_reference,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb) ON CONFLICT (request_reference) DO NOTHING RETURNING *",
    [usage.agentId,usage.missionId,usage.skillId,usage.skillVersion,usage.phase,usage.provider,usage.model,usage.inputTokens,usage.outputTokens,usage.tokenCountSource,usage.costAmount,usage.currency,usage.requestReference,JSON.stringify(usage.metadata)]
  );
  if (!rows[0]) throw Object.assign(new Error("Cette référence de consommation skill existe déjà."), { statusCode: 409 });
  return rows[0];
}

export async function getSkillUsageOverview() {
  const sql = getDatabase();
  const [totals, byAgent, bySkill, byPhase, recent] = await Promise.all([
    sql.unsafe("SELECT COUNT(*)::bigint AS events, COALESCE(SUM(input_tokens),0)::bigint AS input_tokens, COALESCE(SUM(output_tokens),0)::bigint AS output_tokens, COALESCE(SUM(COALESCE(input_tokens,0)+COALESCE(output_tokens,0)),0)::bigint AS total_tokens, COALESCE(SUM(cost_amount),0)::numeric(18,8) AS known_cost, COUNT(*) FILTER (WHERE token_count_source='unknown')::bigint AS unknown_usage_events FROM skill_usage_events WHERE occurred_at >= date_trunc('month',now())"),
    sql.unsafe("SELECT e.agent_id,a.name AS agent_name,COUNT(*)::bigint AS events,COALESCE(SUM(COALESCE(e.input_tokens,0)+COALESCE(e.output_tokens,0)),0)::bigint AS tokens,COALESCE(SUM(e.cost_amount),0)::numeric(18,8) AS known_cost FROM skill_usage_events e JOIN agents a ON a.id=e.agent_id WHERE e.occurred_at >= date_trunc('month',now()) GROUP BY e.agent_id,a.name ORDER BY tokens DESC,events DESC LIMIT 50"),
    sql.unsafe("SELECT skill_id,skill_version,COUNT(*)::bigint AS events,COALESCE(SUM(COALESCE(input_tokens,0)+COALESCE(output_tokens,0)),0)::bigint AS tokens,COALESCE(SUM(cost_amount),0)::numeric(18,8) AS known_cost FROM skill_usage_events WHERE occurred_at >= date_trunc('month',now()) GROUP BY skill_id,skill_version ORDER BY tokens DESC,events DESC LIMIT 50"),
    sql.unsafe("SELECT phase,COUNT(*)::bigint AS events,COALESCE(SUM(input_tokens),0)::bigint AS input_tokens,COALESCE(SUM(output_tokens),0)::bigint AS output_tokens,COALESCE(SUM(COALESCE(input_tokens,0)+COALESCE(output_tokens,0)),0)::bigint AS tokens,COALESCE(SUM(cost_amount),0)::numeric(18,8) AS known_cost,COUNT(*) FILTER (WHERE token_count_source='not_applicable')::bigint AS no_llm_events FROM skill_usage_events WHERE occurred_at >= date_trunc('month',now()) GROUP BY phase ORDER BY phase"),
    sql.unsafe("SELECT e.id,e.agent_id,a.name AS agent_name,e.mission_id,e.skill_id,e.skill_version,e.phase,e.provider,e.model,e.input_tokens,e.output_tokens,e.token_count_source,e.cost_amount,e.currency,e.occurred_at FROM skill_usage_events e JOIN agents a ON a.id=e.agent_id ORDER BY e.occurred_at DESC LIMIT 100")
  ]);
  return { period: "month_to_date", totals: totals[0] ?? {}, byAgent, bySkill, byPhase, recent };
}
