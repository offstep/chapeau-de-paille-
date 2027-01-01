-- 021: remove the global USD spending ceiling.
-- A zero global limit means unlimited; usage is still fully recorded.
-- Per-agent monthly budgets, model allow-lists and the global enable/disable
-- switch remain enforced.
UPDATE ai_usage_global_budget
SET monthly_limit_micro_usd = 0, updated_at = now()
WHERE singleton = true;

CREATE OR REPLACE FUNCTION public.reserve_ai_usage(
  p_agent_id uuid, p_model text, p_estimated_cost_micro_usd bigint, p_mission_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  g ai_usage_global_budget%ROWTYPE;
  a ai_usage_agent_budgets%ROWTYPE;
  rid uuid;
  current_period date := date_trunc('month', current_date)::date;
  mission_budget numeric(14,2);
  mission_usage_micro_usd bigint;
BEGIN
  IF p_estimated_cost_micro_usd < 0 OR p_model IS NULL OR length(trim(p_model)) = 0 THEN
    RAISE EXCEPTION 'Invalid AI usage reservation';
  END IF;
  SELECT * INTO g FROM ai_usage_global_budget WHERE singleton = true FOR UPDATE;
  IF NOT FOUND OR NOT g.enabled THEN RAISE EXCEPTION 'Global AI usage budget is disabled'; END IF;
  PERFORM 1 FROM agents WHERE id=p_agent_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Agent is not active'; END IF;
  PERFORM 1 FROM agent_runtime_identities WHERE agent_id=p_agent_id AND status='active' FOR UPDATE;
  IF NOT FOUND THEN
    PERFORM 1 FROM agent_service_credentials
    WHERE agent_id=p_agent_id AND revoked_at IS NULL AND expires_at>now()
    ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Agent runtime identity is not active'; END IF;
  END IF;
  SELECT * INTO a FROM ai_usage_agent_budgets WHERE agent_id = p_agent_id FOR UPDATE;
  IF NOT FOUND OR NOT a.enabled THEN RAISE EXCEPTION 'AI usage is disabled for this agent'; END IF;
  IF NOT (p_model = ANY(a.allowed_models)) THEN RAISE EXCEPTION 'Model is not allowed for this agent'; END IF;

  -- Reset only spent totals. Keep outstanding reservations across month changes.
  IF g.period_start <> current_period THEN
    UPDATE ai_usage_global_budget SET monthly_spent_micro_usd=0, period_start=current_period, updated_at=now() WHERE singleton=true;
    g.monthly_spent_micro_usd := 0;
    g.period_start := current_period;
  END IF;
  IF a.period_start <> current_period THEN
    UPDATE ai_usage_agent_budgets SET monthly_spent_micro_usd=0, period_start=current_period, updated_at=now() WHERE agent_id=p_agent_id;
    a.monthly_spent_micro_usd := 0;
    a.period_start := current_period;
  END IF;

  IF p_mission_id IS NOT NULL THEN
    SELECT budget_limit INTO mission_budget
    FROM missions WHERE id=p_mission_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Mission not found'; END IF;
    IF mission_budget IS NOT NULL AND mission_budget > 0 THEN
      SELECT COALESCE(SUM(COALESCE(actual_cost_micro_usd,estimated_cost_micro_usd)),0)
      INTO mission_usage_micro_usd
      FROM ai_usage_reservations
      WHERE mission_id=p_mission_id AND status IN ('reserved','settled');
      IF mission_usage_micro_usd + p_estimated_cost_micro_usd > ROUND(mission_budget * 1000000)::bigint THEN
        RAISE EXCEPTION 'Mission AI usage budget exceeded';
      END IF;
    END IF;
  END IF;

  -- No global spend ceiling: keep the global ledger/reservations for analytics.
  -- The per-agent ceiling remains the actual spend guard.
  IF a.monthly_spent_micro_usd + a.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > a.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Agent AI usage budget exceeded';
  END IF;

  UPDATE ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd, updated_at=now() WHERE singleton=true;
  UPDATE ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd, updated_at=now() WHERE agent_id=p_agent_id;
  INSERT INTO ai_usage_reservations(agent_id,mission_id,model,estimated_cost_micro_usd)
    VALUES(p_agent_id,p_mission_id,p_model,p_estimated_cost_micro_usd) RETURNING id INTO rid;
  RETURN rid;
END;
$$;
