import { getDatabase } from "../infrastructure/database.mjs";

export async function getPrimeMinisterSnapshot() {
  const sql = getDatabase();

  const opportunities = await sql`
    SELECT id, title, description, score, status, risk_level, recurring_revenue
    FROM opportunities
    WHERE status IN ('identified', 'evaluating', 'recommended', 'pilot', 'active')
    ORDER BY score DESC NULLS LAST, created_at DESC
    LIMIT 5
  `;

  const activeMissions = await sql`
    SELECT id, title, objective, status, priority, due_at
    FROM missions
    WHERE status IN ('approved', 'in_progress', 'blocked')
    ORDER BY
      CASE priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END,
      created_at ASC
    LIMIT 50
  `;

  const incidents = await sql`
    SELECT id, action, entity_type, entity_id, metadata, occurred_at
    FROM audit_events
    WHERE action LIKE 'incident.%'
    ORDER BY occurred_at DESC
    LIMIT 20
  `;

  const financialByCurrency = await sql`
    SELECT
      currency,
      COALESCE(SUM(amount) FILTER (WHERE entry_type = 'revenue' AND status = 'recorded'), 0) AS recorded_revenue,
      COALESCE(SUM(amount) FILTER (WHERE entry_type = 'expense' AND status = 'recorded'), 0) AS recorded_expenses,
      COALESCE(SUM(amount) FILTER (WHERE entry_type = 'allocation' AND status = 'recorded'), 0) AS allocated_budget
    FROM budget_ledger
    GROUP BY currency
    ORDER BY currency
  `;

  return {
    opportunities,
    activeMissions,
    incidents,
    financialSummary: {
      byCurrency: financialByCurrency.map(row => ({
        currency: row.currency,
        recordedRevenue: Number(row.recorded_revenue),
        recordedExpenses: Number(row.recorded_expenses),
        allocatedBudget: Number(row.allocated_budget)
      }))
    }
  };
}
