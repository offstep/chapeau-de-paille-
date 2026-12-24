-- Central OpenAI usage budgets for the existing shared API account.
-- Reuses ai_usage_events from 003_finance_analytics.sql.
-- Monetary values are integer micro-USD (1 USD = 1,000,000 micro-USD).
-- Outstanding reservations are carried across month boundaries until settled/released.
CREATE TABLE IF NOT EXISTS agent_runtime_identities (
  auth_user_id text PRIMARY KEY,
  agent_id uuid NOT NULL UNIQUE REFERENCES agents(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  assigned_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage_global_budget (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  period_start date NOT NULL DEFAULT date_trunc('month', current_date)::date,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage_agent_budgets (
  agent_id uuid PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  period_start date NOT NULL DEFAULT date_trunc('month', current_date)::date,
  allowed_models text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id),
  mission_id uuid REFERENCES missions(id),
  model text NOT NULL,
  estimated_cost_micro_usd bigint NOT NULL CHECK (estimated_cost_micro_usd >= 0),
  actual_cost_micro_usd bigint CHECK (actual_cost_micro_usd >= 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','settled','released','failed')),
  provider_request_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_agent_created ON ai_usage_reservations(agent_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.reserve_ai_usage(
  p_agent_id uuid, p_model text, p_estimated_cost_micro_usd bigint, p_mission_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  g ai_usage_global_budget%ROWTYPE;
  a ai_usage_agent_budgets%ROWTYPE;
  rid uuid;
  current_period date := date_trunc('month', current_date)::date;
BEGIN
  IF p_estimated_cost_micro_usd < 0 OR p_model IS NULL OR length(trim(p_model)) = 0 THEN
    RAISE EXCEPTION 'Invalid AI usage reservation';
  END IF;
  SELECT * INTO g FROM ai_usage_global_budget WHERE singleton = true FOR UPDATE;
  IF NOT FOUND OR NOT g.enabled THEN RAISE EXCEPTION 'Global AI usage budget is disabled'; END IF;
  SELECT * INTO a FROM ai_usage_agent_budgets WHERE agent_id = p_agent_id FOR UPDATE;
  IF NOT FOUND OR NOT a.enabled THEN RAISE EXCEPTION 'AI usage is disabled for this agent'; END IF;
  IF NOT (p_model = ANY(a.allowed_models)) THEN RAISE EXCEPTION 'Model is not allowed for this agent'; END IF;

  -- Reset only spent totals. Keep outstanding reservations so late settlements
  -- cannot subtract from a zeroed counter and corrupt the next month's ledger.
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
  IF g.monthly_spent_micro_usd + g.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > g.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Global AI usage budget exceeded';
  END IF;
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

CREATE OR REPLACE FUNCTION public.settle_ai_usage_reservation(
  p_reservation_id uuid, p_input_tokens bigint, p_output_tokens bigint,
  p_input_cost_micro_usd bigint, p_output_cost_micro_usd bigint,
  p_provider_request_id text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  r ai_usage_reservations%ROWTYPE;
  total_cost bigint;
  request_ref text;
  current_period date := date_trunc('month', current_date)::date;
BEGIN
  IF LEAST(p_input_tokens,p_output_tokens,p_input_cost_micro_usd,p_output_cost_micro_usd) < 0 THEN
    RAISE EXCEPTION 'Invalid actual AI usage values';
  END IF;
  SELECT * INTO r FROM ai_usage_reservations WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  total_cost := p_input_cost_micro_usd + p_output_cost_micro_usd;
  request_ref := COALESCE(NULLIF(p_provider_request_id,''), r.id::text);

  UPDATE ai_usage_global_budget
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period, updated_at=now()
    WHERE singleton=true;
  UPDATE ai_usage_agent_budgets
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period, updated_at=now()
    WHERE agent_id=r.agent_id;

  INSERT INTO ai_usage_events(provider,model,agent_id,mission_id,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata)
    VALUES('openai',r.model,r.agent_id::text,r.mission_id::text,p_input_tokens,p_output_tokens,
      total_cost::numeric/1000000,'USD',request_ref,jsonb_build_object('reservation_id',r.id,'cost_unit','micro_usd'));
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
  UPDATE ai_usage_reservations SET status='released',settled_at=now() WHERE id=p_reservation_id;
END;
$$;

-- Functions run only through the trusted backend database connection.
REVOKE EXECUTE ON FUNCTION public.reserve_ai_usage(uuid,text,bigint,uuid) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.settle_ai_usage_reservation(uuid,bigint,bigint,bigint,bigint,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.release_ai_usage_reservation(uuid) FROM PUBLIC;
