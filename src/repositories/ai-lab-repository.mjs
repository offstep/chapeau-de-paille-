import { calculateAttributedFinancials } from "../ai/lab-service.mjs";

function optionalFilter(value) { return typeof value === "string" && value.trim() ? value.trim() : null; }

export async function listAiProviderConfiguration({ database, env = process.env }) {
  const [providers, models] = await Promise.all([
    database.unsafe("SELECT provider,enabled,budget_enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,period_start,updated_by,updated_at FROM ai_provider_configs ORDER BY provider"),
    database.unsafe("SELECT provider,model,enabled,budget_enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,input_rate_micro_usd_per_million,output_rate_micro_usd_per_million,pricing_version,updated_by,updated_at FROM ai_model_catalog ORDER BY provider,model")
  ]);
  return {
    providers: providers.map(row => ({
      ...row,
      secretConfigured: Boolean(env[({openai:"OPENAI_API_KEY",anthropic:"ANTHROPIC_API_KEY",xai:"XAI_API_KEY"})[row.provider]])
    })),
    models
  };
}

export async function setAiProviderEnabled({ database, provider, enabled, budgetEnabled, monthlyLimitMicroUsd, actorId }) {
  const rows = await database.unsafe(
    "UPDATE ai_provider_configs SET enabled=$2,budget_enabled=$3,monthly_limit_micro_usd=$4,updated_by=$5,updated_at=now() WHERE provider=$1 RETURNING provider,enabled,budget_enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,updated_by,updated_at",
    [provider,enabled,budgetEnabled,monthlyLimitMicroUsd,actorId]
  );
  if (!rows[0]) throw Object.assign(new Error("Fournisseur IA introuvable."), { statusCode: 404 });
  return rows[0];
}

export async function upsertAiModel({ database, provider, model, enabled, budgetEnabled, monthlyLimitMicroUsd, inputRateMicroUsdPerMillion, outputRateMicroUsdPerMillion, pricingVersion, actorId }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_model_catalog(provider,model,enabled,budget_enabled,monthly_limit_micro_usd,input_rate_micro_usd_per_million,output_rate_micro_usd_per_million,pricing_version,updated_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT(provider,model) DO UPDATE SET enabled=EXCLUDED.enabled,
      budget_enabled=EXCLUDED.budget_enabled,monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd,
      input_rate_micro_usd_per_million=EXCLUDED.input_rate_micro_usd_per_million,
      output_rate_micro_usd_per_million=EXCLUDED.output_rate_micro_usd_per_million,
      pricing_version=EXCLUDED.pricing_version,updated_by=EXCLUDED.updated_by,updated_at=now()
    RETURNING provider,model,enabled,budget_enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,input_rate_micro_usd_per_million,output_rate_micro_usd_per_million,pricing_version,updated_by,updated_at
  `, [provider,model,enabled,budgetEnabled,monthlyLimitMicroUsd,inputRateMicroUsdPerMillion,outputRateMicroUsdPerMillion,pricingVersion,actorId]);
  return rows[0];
}

export async function setAiAgentModelBudget({ database, agentId, provider, model, enabled, monthlyLimitMicroUsd, actorId }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_usage_agent_model_budgets(agent_id,provider,model,enabled,monthly_limit_micro_usd,updated_by)
    VALUES($1,$2,$3,$4,$5,$6)
    ON CONFLICT(agent_id,provider,model) DO UPDATE SET enabled=EXCLUDED.enabled,
      monthly_limit_micro_usd=EXCLUDED.monthly_limit_micro_usd,updated_by=EXCLUDED.updated_by,updated_at=now()
    RETURNING agent_id,provider,model,enabled,monthly_limit_micro_usd,monthly_spent_micro_usd,monthly_reserved_micro_usd,period_start
  `,[agentId,provider,model,enabled,monthlyLimitMicroUsd,actorId]);
  return rows[0];
}

export async function listAiRoutingPolicies({ database }) {
  return database.unsafe("SELECT mission_category,strategy,primary_provider,primary_model,fallback_provider,fallback_model,failover_enabled,min_evaluation_samples,enabled,updated_by,updated_at FROM ai_routing_policies ORDER BY mission_category");
}

export async function upsertAiRoutingPolicy({ database, policy }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_routing_policies(
      mission_category,strategy,primary_provider,primary_model,fallback_provider,fallback_model,
      failover_enabled,min_evaluation_samples,enabled,updated_by
    ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    ON CONFLICT(mission_category) DO UPDATE SET strategy=EXCLUDED.strategy,
      primary_provider=EXCLUDED.primary_provider,primary_model=EXCLUDED.primary_model,
      fallback_provider=EXCLUDED.fallback_provider,fallback_model=EXCLUDED.fallback_model,
      failover_enabled=EXCLUDED.failover_enabled,min_evaluation_samples=EXCLUDED.min_evaluation_samples,
      enabled=EXCLUDED.enabled,updated_by=EXCLUDED.updated_by,updated_at=now()
    RETURNING *
  `,[policy.missionCategory,policy.strategy,policy.primaryProvider,policy.primaryModel,
    policy.fallbackProvider,policy.fallbackModel,policy.failoverEnabled,policy.minEvaluationSamples,
    policy.enabled,policy.updatedBy]);
  return rows[0];
}

export async function saveAiEvaluation({ database, evaluation }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_model_evaluations(
      mission_id,agent_id,provider,model,mission_category,mission_complexity,quality_score,
      completion_status,reliability_score,human_intervention_count,autonomy_score,
      evaluator_id,evaluation_method,evidence_reference,notes
    ) VALUES($1,COALESCE($2,(SELECT lead_agent_id FROM missions WHERE id=$1)),$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
    ON CONFLICT(mission_id,provider,model,evaluator_id) DO UPDATE SET
      agent_id=EXCLUDED.agent_id,mission_category=EXCLUDED.mission_category,
      mission_complexity=EXCLUDED.mission_complexity,quality_score=EXCLUDED.quality_score,
      completion_status=EXCLUDED.completion_status,reliability_score=EXCLUDED.reliability_score,
      human_intervention_count=EXCLUDED.human_intervention_count,autonomy_score=EXCLUDED.autonomy_score,
      evaluation_method=EXCLUDED.evaluation_method,evidence_reference=EXCLUDED.evidence_reference,
      notes=EXCLUDED.notes,evaluated_at=now()
    RETURNING *
  `, [evaluation.missionId,evaluation.agentId,evaluation.provider,evaluation.model,evaluation.missionCategory,
    evaluation.missionComplexity,evaluation.qualityScore,evaluation.completionStatus,evaluation.reliabilityScore,
    evaluation.humanInterventionCount,evaluation.autonomyScore,evaluation.evaluatorId,evaluation.evaluationMethod,
    evaluation.evidenceReference,evaluation.notes]);
  return rows[0];
}

export async function createAiDecisionTrace({ database, decision }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_decision_traces(
      mission_id,linked_decision_id,proposed_provider,proposed_model,proposed_by_agent_id,
      executed_by_agent_id,decision_type,title,rationale,evidence,risk_level,approval_required,
      approval_status,execution_status,created_by,idempotency_key
    ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12,$13,$14,$15,$16)
    ON CONFLICT(idempotency_key) DO NOTHING
    RETURNING *
  `, [decision.missionId,decision.linkedDecisionId,decision.provider,decision.model,decision.proposedByAgentId,
    decision.executedByAgentId,decision.decisionType,decision.title,decision.rationale,JSON.stringify(decision.evidence),
    decision.riskLevel,decision.approvalRequired,decision.approvalStatus,decision.executionStatus,decision.createdBy,decision.idempotencyKey]);
  if (!rows[0]) throw Object.assign(new Error("Cette décision ou sa clé d'idempotence existe déjà."), { statusCode: 409 });
  return rows[0];
}

export async function updateAiDecisionOutcome({ database, id, update }) {
  return database.begin(async tx => {
    const currentRows = await tx.unsafe("SELECT * FROM ai_decision_traces WHERE id=$1 FOR UPDATE", [id]);
    const current = currentRows[0];
    if (!current) throw Object.assign(new Error("Décision IA introuvable."), { statusCode: 404 });
    const rows = await tx.unsafe(`
      UPDATE ai_decision_traces SET approval_status=$2,execution_status=$3,outcome_status=$4,
        outcome_summary=$5,outcome_metrics=$6::jsonb,approved_by=$7,approved_at=$8,executed_at=$9,updated_at=now()
      WHERE id=$1 RETURNING *
    `, [id,update.approvalStatus,update.executionStatus,update.outcomeStatus,update.outcomeSummary,
      JSON.stringify(update.outcomeMetrics),update.approvedBy,update.approvedAt,update.executedAt]);
    await tx.unsafe(
      "INSERT INTO audit_events(actor_type,actor_id,action,entity_type,entity_id,before_state,after_state) VALUES('president',$1,'ai_model_decision.outcome_updated','ai_decision_trace',$2,$3::jsonb,$4::jsonb)",
      [update.updatedBy,id,
        JSON.stringify({approvalStatus:current.approval_status,executionStatus:current.execution_status,outcomeStatus:current.outcome_status}),
        JSON.stringify({approvalStatus:rows[0].approval_status,executionStatus:rows[0].execution_status,outcomeStatus:rows[0].outcome_status})]
    );
    return rows[0];
  });
}

export async function saveAiAttribution({ database, attribution }) {
  const rows = await database.unsafe(`
    INSERT INTO ai_model_mission_attributions(
      mission_id,provider,model,attribution_type,allocation_share,status,evidence_reference,
      rationale,created_by,approved_by,approved_at
    ) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT(mission_id,provider,model) DO UPDATE SET
      attribution_type=EXCLUDED.attribution_type,allocation_share=EXCLUDED.allocation_share,
      status=EXCLUDED.status,evidence_reference=EXCLUDED.evidence_reference,rationale=EXCLUDED.rationale,
      created_by=EXCLUDED.created_by,approved_by=EXCLUDED.approved_by,approved_at=EXCLUDED.approved_at,updated_at=now()
    RETURNING *
  `, [attribution.missionId,attribution.provider,attribution.model,attribution.attributionType,
    attribution.allocationShare,attribution.status,attribution.evidenceReference,attribution.rationale,
    attribution.createdBy,attribution.approvedBy,attribution.approvedAt]);
  return rows[0];
}

export async function getAiLabOverview({ database, range, filters = {} }) {
  const provider = optionalFilter(filters.provider);
  const model = optionalFilter(filters.model);
  const agentId = optionalFilter(filters.agentId);
  const category = optionalFilter(filters.category)?.toLowerCase() ?? null;
  const complexity = optionalFilter(filters.complexity);
  const currency = optionalFilter(filters.currency);
  const [usage, evaluations, decisions, decisionRows, attributionRows, attributions, trend] = await Promise.all([
    database.unsafe(`
      WITH calls AS (
        SELECT provider,model,COUNT(*)::int AS successful_calls,
          SUM(input_tokens)::bigint AS input_tokens,SUM(output_tokens)::bigint AS output_tokens,
          SUM(cost_amount)::numeric(18,6) AS cost_usd,AVG(latency_ms)::numeric(12,2) AS avg_latency_ms,
          COUNT(*) FILTER (WHERE metadata->>'budget_overrun'='true')::int AS budget_overruns
        FROM ai_usage_events
        WHERE occurred_at >= $1 AND occurred_at < $2
          AND ($3::text IS NULL OR provider=$3) AND ($4::text IS NULL OR model=$4)
          AND ($5::uuid IS NULL OR agent_id=$5::text)
          AND ($6::text IS NULL OR request_category=$6)
        GROUP BY provider,model
      ), attempts AS (
        SELECT provider,model,COUNT(*)::int AS attempts,
          COUNT(*) FILTER (WHERE status='succeeded')::int AS succeeded,
          COUNT(*) FILTER (WHERE status='failed')::int AS failed,
          COUNT(*) FILTER (WHERE status='reconciliation_required')::int AS reconciliation_required
        FROM ai_provider_attempts
        WHERE occurred_at >= $1 AND occurred_at < $2
          AND ($3::text IS NULL OR provider=$3) AND ($4::text IS NULL OR model=$4)
          AND ($5::uuid IS NULL OR agent_id=$5)
        GROUP BY provider,model
      )
      SELECT COALESCE(c.provider,a.provider) AS provider,COALESCE(c.model,a.model) AS model,
        COALESCE(c.successful_calls,0) AS successful_calls,COALESCE(c.input_tokens,0) AS input_tokens,
        COALESCE(c.output_tokens,0) AS output_tokens,COALESCE(c.cost_usd,0)::numeric(18,6) AS cost_usd,
        c.avg_latency_ms,COALESCE(c.budget_overruns,0) AS budget_overruns,COALESCE(a.attempts,c.successful_calls,0) AS attempts,
        COALESCE(a.failed,0) AS failed,COALESCE(a.reconciliation_required,0) AS reconciliation_required,
        CASE WHEN COALESCE(a.attempts,c.successful_calls,0)>0
          THEN ROUND((COALESCE(a.succeeded,c.successful_calls,0)::numeric / COALESCE(a.attempts,c.successful_calls,0))*100,2)
          ELSE NULL END AS reliability_rate
      FROM calls c FULL OUTER JOIN attempts a USING(provider,model)
      ORDER BY provider,model
    `, [range.from,range.to,provider,model,agentId,category]),
    database.unsafe(`
      SELECT provider,model,mission_category,mission_complexity,COUNT(*)::int AS sample_size,
        AVG(quality_score)::numeric(5,2) AS avg_quality,
        AVG(reliability_score)::numeric(5,2) AS avg_reliability,
        AVG(autonomy_score)::numeric(5,2) AS avg_autonomy,
        AVG(human_intervention_count)::numeric(8,2) AS avg_human_interventions,
        COUNT(*) FILTER (WHERE completion_status='completed')::int AS completed,
        COUNT(*) FILTER (WHERE completion_status='partial')::int AS partial,
        COUNT(*) FILTER (WHERE completion_status='failed')::int AS failed,
        COUNT(*) FILTER (WHERE completion_status='unknown')::int AS unknown
      FROM ai_model_evaluations
      WHERE evaluated_at >= $1 AND evaluated_at < $2
        AND ($3::text IS NULL OR provider=$3) AND ($4::text IS NULL OR model=$4)
        AND ($5::uuid IS NULL OR agent_id=$5) AND ($6::text IS NULL OR mission_category=$6)
        AND ($7::text IS NULL OR mission_complexity=$7)
      GROUP BY provider,model,mission_category,mission_complexity
      ORDER BY provider,model,mission_category,mission_complexity
    `, [range.from,range.to,provider,model,agentId,category,complexity]),
    database.unsafe(`
      SELECT proposed_provider AS provider,proposed_model AS model,
        COUNT(*)::int AS decisions,
        COUNT(*) FILTER (WHERE approval_status='approved')::int AS approved,
        COUNT(*) FILTER (WHERE approval_status='rejected')::int AS rejected,
        COUNT(*) FILTER (WHERE execution_status='executed')::int AS executed,
        COUNT(*) FILTER (WHERE outcome_status='success')::int AS successful_outcomes,
        COUNT(*) FILTER (WHERE outcome_status='partial')::int AS partial_outcomes,
        COUNT(*) FILTER (WHERE outcome_status='failure')::int AS failed_outcomes
      FROM ai_decision_traces
      WHERE created_at >= $1 AND created_at < $2
        AND ($3::text IS NULL OR proposed_provider=$3) AND ($4::text IS NULL OR proposed_model=$4)
        AND ($5::uuid IS NULL OR proposed_by_agent_id=$5 OR executed_by_agent_id=$5)
      GROUP BY proposed_provider,proposed_model ORDER BY proposed_provider,proposed_model
    `, [range.from,range.to,provider,model,agentId]),
    database.unsafe(`
      SELECT id,title,rationale,evidence,mission_id,proposed_provider,proposed_model,risk_level,approval_required,
        approval_status,execution_status,outcome_status,outcome_summary,created_at
      FROM ai_decision_traces
      WHERE created_at >= $1 AND created_at < $2
        AND ($3::text IS NULL OR proposed_provider=$3) AND ($4::text IS NULL OR proposed_model=$4)
        AND ($5::uuid IS NULL OR proposed_by_agent_id=$5 OR executed_by_agent_id=$5)
      ORDER BY created_at DESC LIMIT 100
    `, [range.from,range.to,provider,model,agentId]),
    database.unsafe(`
      SELECT a.id,a.mission_id,a.provider,a.model,a.attribution_type,a.allocation_share,a.status,a.evidence_reference,a.created_at,a.approved_by,a.approved_at
      FROM ai_model_mission_attributions a
      WHERE a.created_at >= $1 AND a.created_at < $2
        AND ($3::text IS NULL OR a.provider=$3) AND ($4::text IS NULL OR a.model=$4)
        AND ($5::uuid IS NULL OR EXISTS(SELECT 1 FROM missions m WHERE m.id=a.mission_id AND m.lead_agent_id=$5::uuid))
      ORDER BY a.created_at DESC LIMIT 100
    `,[range.from,range.to,provider,model,agentId]),
    database.unsafe(`
      WITH revenue AS (
        SELECT mission_id,currency,SUM(amount)::numeric(18,2) AS amount
        FROM revenue_entries WHERE status='received' AND received_at >= $1 AND received_at < $2
        GROUP BY mission_id,currency
      ), expenses AS (
        SELECT t.mission_id::text AS mission_id,w.currency,SUM(t.amount)::numeric(18,2) AS amount
        FROM wallet_transactions t
        JOIN wallet_accounts w ON w.id=t.wallet_account_id
        WHERE t.mission_id IS NOT NULL AND t.transaction_type IN ('expense','payment')
          AND t.direction='debit' AND t.status='posted' AND t.category <> 'ai_usage'
          AND t.occurred_at >= $1 AND t.occurred_at < $2
        GROUP BY t.mission_id,w.currency
      ), ai_costs AS (
        SELECT mission_id,provider,model,SUM(cost_amount)::numeric(18,6) AS amount
        FROM ai_usage_events WHERE occurred_at >= $1 AND occurred_at < $2
        GROUP BY mission_id,provider,model
      )
      SELECT a.mission_id,a.provider,a.model,a.attribution_type,a.allocation_share,SUM(a.allocation_share) OVER(PARTITION BY a.mission_id) AS mission_allocated_share,a.evidence_reference,a.approved_at,
        COALESCE(ru.amount,0)::numeric(18,2) AS revenue_usd,
        COALESCE(eu.amount,0)::numeric(18,2) AS expenses_usd,
        COALESCE(re.amount,0)::numeric(18,2) AS revenue_eur,
        COALESCE(ee.amount,0)::numeric(18,2) AS expenses_eur,
        COALESCE(rx.amount,0)::numeric(18,2) AS revenue_xof,
        COALESCE(ex.amount,0)::numeric(18,2) AS expenses_xof,
        COALESCE(ac.amount,0)::numeric(18,6) AS ai_cost_usd
      FROM ai_model_mission_attributions a
      LEFT JOIN revenue ru ON ru.mission_id=a.mission_id::text AND ru.currency='USD'
      LEFT JOIN expenses eu ON eu.mission_id=a.mission_id::text AND eu.currency='USD'
      LEFT JOIN revenue re ON re.mission_id=a.mission_id::text AND re.currency='EUR'
      LEFT JOIN expenses ee ON ee.mission_id=a.mission_id::text AND ee.currency='EUR'
      LEFT JOIN revenue rx ON rx.mission_id=a.mission_id::text AND rx.currency='XOF'
      LEFT JOIN expenses ex ON ex.mission_id=a.mission_id::text AND ex.currency='XOF'
      LEFT JOIN ai_costs ac ON ac.mission_id=a.mission_id::text AND ac.provider=a.provider AND ac.model=a.model
      WHERE a.status='verified'
        AND a.approved_at < $2
        AND ($3::text IS NULL OR a.provider=$3) AND ($4::text IS NULL OR a.model=$4)
        AND ($5::text IS NULL OR EXISTS(SELECT 1 FROM missions m WHERE m.id=a.mission_id AND m.lead_agent_id=$5::uuid))
      ORDER BY a.approved_at DESC
    `, [range.from,range.to,provider,model,agentId]),
    database.unsafe(`
      SELECT date_trunc('day',occurred_at)::date AS day,provider,model,
        SUM(cost_amount)::numeric(18,6) AS cost_usd,COUNT(*)::int AS calls
      FROM ai_usage_events
      WHERE occurred_at >= $1 AND occurred_at < $2
        AND ($3::text IS NULL OR provider=$3) AND ($4::text IS NULL OR model=$4)
        AND ($5::uuid IS NULL OR agent_id=$5::text)
      GROUP BY date_trunc('day',occurred_at)::date,provider,model
      ORDER BY day,provider,model
    `, [range.from,range.to,provider,model,agentId])
  ]);

  const financialRows = currency ? attributions.filter(row => {
    const suffix = currency.toLowerCase();
    return Number(row[`revenue_${suffix}`] || 0) > 0 || Number(row[`expenses_${suffix}`] || 0) > 0 || (currency === 'USD' && Number(row.ai_cost_usd || 0) > 0);
  }) : attributions;
  const financials = financialRows.map(row => {
    const share = Number(row.allocation_share);
    const nonUsd = Number(row.revenue_eur) > 0 || Number(row.expenses_eur) > 0 || Number(row.revenue_xof) > 0 || Number(row.expenses_xof) > 0;
    const calc = calculateAttributedFinancials({
      revenue: Number(row.revenue_usd), directExpenses: Number(row.expenses_usd),
      aiCostUsd: Number(row.ai_cost_usd), allocationShare: share,
      attributionType: row.attribution_type, currency: nonUsd ? "MIXED" : "USD"
    });
    return { ...row, ...calc, allocationShare: share, unallocatedShare: Math.max(0,1-Number(row.mission_allocated_share||0)) };
  });

  return { range, filters: { provider,model,agentId,category,complexity,currency }, usage, evaluations, decisions, decisionRows, attributionRows, financials, trend };
}
