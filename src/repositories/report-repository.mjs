import { getDatabase } from "../infrastructure/database.mjs";

export async function saveReport(briefing, authorAgentId = null) {
  const sql = getDatabase();
  const [saved] = await sql`
    INSERT INTO reports (
      report_type, title, period_start, period_end, executive_summary,
      metrics, risks, recommendations, author_agent_id
    )
    VALUES (
      'daily',
      ${briefing.title},
      ${briefing.periodStart ?? null},
      ${briefing.periodEnd ?? null},
      ${briefing.executiveSummary},
      ${sql.json(briefing.metrics ?? {})},
      ${sql.json(briefing.risks ?? [])},
      ${sql.json(briefing.recommendations ?? [])},
      ${authorAgentId}
    )
    RETURNING *
  `;
  return saved;
}
