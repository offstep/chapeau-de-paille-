import { getDatabase } from "../infrastructure/database.mjs";

export async function getFinanceOverview() {
  const sql = getDatabase();
  const [wallet, aiTotals, aiByAgent, aiByModel, revenues, operatingExpenses, netProfit, recentRevenue, recentAiUsage] = await Promise.all([
    sql.unsafe("SELECT wallet_account_id, currency, label, status, balance FROM wallet_balances ORDER BY currency"),
    sql.unsafe("SELECT currency, COALESCE(SUM(cost_amount),0)::numeric(18,6) AS total_cost, COALESCE(SUM(cost_amount) FILTER (WHERE occurred_at >= date_trunc('day', now())),0)::numeric(18,6) AS today_cost, COALESCE(SUM(cost_amount) FILTER (WHERE occurred_at >= date_trunc('month', now())),0)::numeric(18,6) AS month_cost, COALESCE(SUM(input_tokens),0)::bigint AS input_tokens, COALESCE(SUM(output_tokens),0)::bigint AS output_tokens FROM ai_usage_events GROUP BY currency ORDER BY currency"),
    sql.unsafe("SELECT COALESCE(agent_id,'Non attribué') AS agent_id, currency, SUM(cost_amount)::numeric(18,6) AS cost, SUM(input_tokens + output_tokens)::bigint AS tokens FROM ai_usage_events WHERE occurred_at >= date_trunc('month', now()) GROUP BY agent_id, currency ORDER BY cost DESC LIMIT 20"),
    sql.unsafe("SELECT provider, model, currency, SUM(cost_amount)::numeric(18,6) AS cost, SUM(input_tokens + output_tokens)::bigint AS tokens FROM ai_usage_events WHERE occurred_at >= date_trunc('month', now()) GROUP BY provider, model, currency ORDER BY cost DESC LIMIT 20"),
    sql.unsafe("SELECT currency, COALESCE(SUM(amount),0)::numeric(18,2) AS received FROM revenue_entries WHERE status='received' GROUP BY currency ORDER BY currency"),
    sql.unsafe("SELECT a.currency, COALESCE(SUM(t.amount),0)::numeric(18,2) AS expenses FROM wallet_transactions t JOIN wallet_accounts a ON a.id=t.wallet_account_id WHERE t.status='posted' AND t.direction='debit' AND t.category <> 'ai_usage' GROUP BY a.currency ORDER BY a.currency"),
    sql.unsafe("WITH currencies AS (SELECT currency FROM wallet_accounts UNION SELECT currency FROM revenue_entries UNION SELECT currency FROM ai_usage_events), r AS (SELECT currency, SUM(amount) AS amount FROM revenue_entries WHERE status='received' GROUP BY currency), e AS (SELECT a.currency, SUM(t.amount) AS amount FROM wallet_transactions t JOIN wallet_accounts a ON a.id=t.wallet_account_id WHERE t.status='posted' AND t.direction='debit' AND t.category <> 'ai_usage' GROUP BY a.currency), ai AS (SELECT currency, SUM(cost_amount) AS amount FROM ai_usage_events GROUP BY currency) SELECT c.currency, COALESCE(r.amount,0)::numeric(18,6) AS revenue, COALESCE(e.amount,0)::numeric(18,6) AS operating_expenses, COALESCE(ai.amount,0)::numeric(18,6) AS ai_costs, (COALESCE(r.amount,0)-COALESCE(e.amount,0)-COALESCE(ai.amount,0))::numeric(18,6) AS net_profit FROM currencies c LEFT JOIN r USING(currency) LEFT JOIN e USING(currency) LEFT JOIN ai USING(currency) ORDER BY c.currency"),
    sql.unsafe("SELECT id, source, customer, mission_id, description, amount, currency, status, external_reference, received_at, created_at FROM revenue_entries ORDER BY created_at DESC LIMIT 50"),
    sql.unsafe("SELECT id, provider, model, agent_id, mission_id, input_tokens, output_tokens, cost_amount, currency, occurred_at FROM ai_usage_events ORDER BY occurred_at DESC LIMIT 50")
  ]);
  return { wallet, ai: { totals: aiTotals, byAgent: aiByAgent, byModel: aiByModel, recent: recentAiUsage }, revenue: { totals: revenues, recent: recentRevenue }, operatingExpenses, netProfit };
}

export async function recordAiUsage({ actorId, usage }) {
  const sql = getDatabase();
  const rows = await sql.unsafe(
    "INSERT INTO ai_usage_events (provider, model, agent_id, mission_id, input_tokens, output_tokens, cost_amount, currency, request_reference, metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) ON CONFLICT (request_reference) DO NOTHING RETURNING *",
    [usage.provider, usage.model, actorId ?? null, usage.missionId ?? null, usage.inputTokens, usage.outputTokens, usage.costAmount, usage.currency, usage.requestReference, JSON.stringify(usage.metadata ?? {})]
  );
  if (!rows[0]) throw Object.assign(new Error("Cette référence de consommation IA existe déjà."), { statusCode: 409 });
  return rows[0];
}

export async function createRevenueEntry({ actorId, revenue }) {
  const sql = getDatabase();
  return sql.begin(async tx => {
    const rows = await tx.unsafe(
      "INSERT INTO revenue_entries (source, customer, mission_id, description, amount, currency, recorded_by, metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb) RETURNING *",
      [revenue.source, revenue.customer ?? null, revenue.missionId ?? null, revenue.description, revenue.amount, revenue.currency, actorId, JSON.stringify(revenue.metadata ?? {})]
    );
    const entry = rows[0];
    await tx.unsafe(
      "INSERT INTO audit_events (actor_type, actor_id, action, entity_type, entity_id, after_state, metadata) VALUES ('agent',$1,'revenue.recorded','revenue_entry',$2,$3::jsonb,$4::jsonb)",
      [actorId, entry.id, JSON.stringify({status:entry.status,amount:entry.amount,currency:entry.currency}), JSON.stringify({source:entry.source,missionId:entry.mission_id})]
    );
    return entry;
  });
}

export async function confirmRevenueEntry({ entryId, presidentId, externalReference }) {
  const sql = getDatabase();
  return sql.begin(async tx => {
    const rows = await tx.unsafe("SELECT * FROM revenue_entries WHERE id=$1 FOR UPDATE", [entryId]);
    const current = rows[0];
    if (!current || current.status !== "pending") throw Object.assign(new Error("Revenu introuvable ou déjà confirmé."), { statusCode: 409 });
    const updatedRows = await tx.unsafe("UPDATE revenue_entries SET status='received', external_reference=$2, confirmed_by=$3, received_at=now(), updated_at=now() WHERE id=$1 RETURNING *", [entryId, externalReference, presidentId]);
    const updated = updatedRows[0];
    await tx.unsafe(
      "INSERT INTO audit_events (actor_type, actor_id, action, entity_type, entity_id, before_state, after_state, metadata) VALUES ('president',$1,'revenue.confirmed','revenue_entry',$2,$3::jsonb,$4::jsonb,$5::jsonb)",
      [presidentId, entryId, JSON.stringify({status:current.status}), JSON.stringify({status:updated.status,amount:updated.amount,currency:updated.currency}), JSON.stringify({externalReference})]
    );
    return updated;
  });
}
