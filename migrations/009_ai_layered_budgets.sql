-- Phase 4: layered provider, model and per-agent/model budgets.
-- All new budget switches default to false. No provider is enabled by this migration.

ALTER TABLE ai_provider_configs
  ADD COLUMN IF NOT EXISTS budget_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS period_start date NOT NULL DEFAULT date_trunc('month',current_date)::date;

ALTER TABLE ai_model_catalog
  ADD COLUMN IF NOT EXISTS budget_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  ADD COLUMN IF NOT EXISTS period_start date NOT NULL DEFAULT date_trunc('month',current_date)::date;

CREATE TABLE IF NOT EXISTS ai_usage_agent_model_budgets (
  agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  provider text NOT NULL,
  model text NOT NULL,
  enabled boolean NOT NULL DEFAULT false,
  monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  period_start date NOT NULL DEFAULT date_trunc('month',current_date)::date,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(agent_id,provider,model),
  FOREIGN KEY(provider,model) REFERENCES ai_model_catalog(provider,model) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ai_agent_model_budget_period
  ON ai_usage_agent_model_budgets(provider,model,period_start);

-- Record whether this reservation incremented the optional agent×model ledger.
-- A President may create that optional budget while a request is already in flight.
ALTER TABLE ai_usage_reservations
  ADD COLUMN IF NOT EXISTS agent_model_budget_applied boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.reserve_ai_usage_for_provider(
  p_agent_id uuid,
  p_provider text,
  p_model text,
  p_estimated_cost_micro_usd bigint,
  p_mission_id uuid DEFAULT NULL,
  p_pricing_snapshot jsonb DEFAULT '{}'::jsonb
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  g ai_usage_global_budget%ROWTYPE;
  a ai_usage_agent_budgets%ROWTYPE;
  p ai_provider_configs%ROWTYPE;
  m ai_model_catalog%ROWTYPE;
  am ai_usage_agent_model_budgets%ROWTYPE;
  has_agent_model_budget boolean := false;
  rid uuid;
  current_period date := date_trunc('month',current_date)::date;
  model_key text;
BEGIN
  IF p_provider NOT IN ('openai','anthropic','xai') OR p_estimated_cost_micro_usd < 0
     OR p_model IS NULL OR length(trim(p_model))=0 THEN
    RAISE EXCEPTION 'Invalid AI usage reservation';
  END IF;
  model_key := p_provider || '/' || p_model;
  SELECT * INTO g FROM ai_usage_global_budget WHERE singleton=true FOR UPDATE;
  IF NOT FOUND OR NOT g.enabled THEN RAISE EXCEPTION 'Global AI usage budget is disabled'; END IF;
  SELECT * INTO a FROM ai_usage_agent_budgets WHERE agent_id=p_agent_id FOR UPDATE;
  IF NOT FOUND OR NOT a.enabled THEN RAISE EXCEPTION 'AI usage is disabled for this agent'; END IF;
  IF NOT (model_key = ANY(a.allowed_models)) AND NOT (p_provider='openai' AND p_model=ANY(a.allowed_models)) THEN
    RAISE EXCEPTION 'Model is not allowed for this agent';
  END IF;
  SELECT * INTO p FROM ai_provider_configs WHERE provider=p_provider FOR UPDATE;
  IF NOT FOUND OR NOT p.enabled OR NOT p.budget_enabled THEN RAISE EXCEPTION 'Provider or provider budget is disabled'; END IF;
  SELECT * INTO m FROM ai_model_catalog WHERE provider=p_provider AND model=p_model FOR UPDATE;
  IF NOT FOUND OR NOT m.enabled OR NOT m.budget_enabled THEN RAISE EXCEPTION 'Model or model budget is disabled'; END IF;
  SELECT * INTO am FROM ai_usage_agent_model_budgets
    WHERE agent_id=p_agent_id AND provider=p_provider AND model=p_model FOR UPDATE;
  has_agent_model_budget := FOUND;
  IF has_agent_model_budget AND NOT am.enabled THEN RAISE EXCEPTION 'Agent model budget is disabled'; END IF;

  IF g.period_start <> current_period THEN
    UPDATE ai_usage_global_budget SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE singleton=true;
    g.monthly_spent_micro_usd := 0;
  END IF;
  IF a.period_start <> current_period THEN
    UPDATE ai_usage_agent_budgets SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE agent_id=p_agent_id;
    a.monthly_spent_micro_usd := 0;
  END IF;
  IF p.period_start <> current_period THEN
    UPDATE ai_provider_configs SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE provider=p_provider;
    p.monthly_spent_micro_usd := 0;
  END IF;
  IF m.period_start <> current_period THEN
    UPDATE ai_model_catalog SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE provider=p_provider AND model=p_model;
    m.monthly_spent_micro_usd := 0;
  END IF;
  IF has_agent_model_budget AND am.period_start <> current_period THEN
    UPDATE ai_usage_agent_model_budgets SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now()
      WHERE agent_id=p_agent_id AND provider=p_provider AND model=p_model;
    am.monthly_spent_micro_usd := 0;
  END IF;

  IF g.monthly_spent_micro_usd + g.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > g.monthly_limit_micro_usd THEN RAISE EXCEPTION 'Global AI usage budget exceeded'; END IF;
  IF a.monthly_spent_micro_usd + a.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > a.monthly_limit_micro_usd THEN RAISE EXCEPTION 'Agent AI usage budget exceeded'; END IF;
  IF p.monthly_spent_micro_usd + p.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > p.monthly_limit_micro_usd THEN RAISE EXCEPTION 'Provider AI usage budget exceeded'; END IF;
  IF m.monthly_spent_micro_usd + m.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > m.monthly_limit_micro_usd THEN RAISE EXCEPTION 'Model AI usage budget exceeded'; END IF;
  IF has_agent_model_budget AND am.monthly_spent_micro_usd + am.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > am.monthly_limit_micro_usd THEN RAISE EXCEPTION 'Agent model AI usage budget exceeded'; END IF;

  UPDATE ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE singleton=true;
  UPDATE ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE agent_id=p_agent_id;
  UPDATE ai_provider_configs SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE provider=p_provider;
  UPDATE ai_model_catalog SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE provider=p_provider AND model=p_model;
  IF has_agent_model_budget THEN
    UPDATE ai_usage_agent_model_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now()
      WHERE agent_id=p_agent_id AND provider=p_provider AND model=p_model;
  END IF;

  INSERT INTO ai_usage_reservations(agent_id,mission_id,provider,model,estimated_cost_micro_usd,pricing_snapshot,agent_model_budget_applied)
    VALUES(p_agent_id,p_mission_id,p_provider,p_model,p_estimated_cost_micro_usd,COALESCE(p_pricing_snapshot,'{}'::jsonb),has_agent_model_budget)
    RETURNING id INTO rid;
  RETURN rid;
END;
$$;

CREATE OR REPLACE FUNCTION public.settle_ai_usage_for_provider(
  p_reservation_id uuid,
  p_input_tokens bigint,
  p_output_tokens bigint,
  p_input_cost_micro_usd bigint,
  p_output_cost_micro_usd bigint,
  p_provider_request_id text DEFAULT NULL,
  p_latency_ms integer DEFAULT NULL,
  p_request_category text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r ai_usage_reservations%ROWTYPE;
  total_cost bigint;
  request_ref text;
  current_period date := date_trunc('month',current_date)::date;
BEGIN
  IF LEAST(p_input_tokens,p_output_tokens,p_input_cost_micro_usd,p_output_cost_micro_usd) < 0
     OR (p_latency_ms IS NOT NULL AND p_latency_ms < 0) THEN RAISE EXCEPTION 'Invalid actual AI usage values'; END IF;
  SELECT * INTO r FROM ai_usage_reservations WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  total_cost := p_input_cost_micro_usd + p_output_cost_micro_usd;
  request_ref := r.provider || ':' || COALESCE(NULLIF(p_provider_request_id,''),r.id::text);

  UPDATE ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
    monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
    period_start=current_period,updated_at=now() WHERE singleton=true;
  UPDATE ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
    monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
    period_start=current_period,updated_at=now() WHERE agent_id=r.agent_id;
  UPDATE ai_provider_configs SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
    monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
    period_start=current_period,updated_at=now() WHERE provider=r.provider;
  UPDATE ai_model_catalog SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
    monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
    period_start=current_period,updated_at=now() WHERE provider=r.provider AND model=r.model;
  IF r.agent_model_budget_applied THEN
    UPDATE ai_usage_agent_model_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
      monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
      period_start=current_period,updated_at=now()
      WHERE agent_id=r.agent_id AND provider=r.provider AND model=r.model;
  END IF;

  INSERT INTO ai_usage_events(provider,model,agent_id,mission_id,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata,latency_ms,request_category,pricing_snapshot)
    VALUES(r.provider,r.model,r.agent_id::text,r.mission_id::text,p_input_tokens,p_output_tokens,
      total_cost::numeric/1000000,'USD',request_ref,
      jsonb_build_object('reservation_id',r.id,'cost_unit','micro_usd','provider_request_id',p_provider_request_id,'budget_overrun',total_cost>r.estimated_cost_micro_usd),
      p_latency_ms,p_request_category,r.pricing_snapshot);
  UPDATE ai_usage_reservations SET actual_cost_micro_usd=total_cost,status='settled',
    provider_request_id=p_provider_request_id,settled_at=now() WHERE id=p_reservation_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_ai_usage_reservation(p_reservation_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE r ai_usage_reservations%ROWTYPE;
BEGIN
  SELECT * INTO r FROM ai_usage_reservations WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  UPDATE ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,updated_at=now() WHERE singleton=true;
  UPDATE ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,updated_at=now() WHERE agent_id=r.agent_id;
  UPDATE ai_provider_configs SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,updated_at=now() WHERE provider=r.provider;
  UPDATE ai_model_catalog SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,updated_at=now() WHERE provider=r.provider AND model=r.model;
  IF r.agent_model_budget_applied THEN
    UPDATE ai_usage_agent_model_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,updated_at=now()
      WHERE agent_id=r.agent_id AND provider=r.provider AND model=r.model;
  END IF;
  UPDATE ai_usage_reservations SET status='released',settled_at=now() WHERE id=p_reservation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reserve_ai_usage_for_provider(uuid,text,text,bigint,uuid,jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.settle_ai_usage_for_provider(uuid,bigint,bigint,bigint,bigint,text,integer,text) FROM PUBLIC;
