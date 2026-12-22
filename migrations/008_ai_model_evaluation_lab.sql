-- Phase 3: multi-provider AI gateway and evidence-based model evaluation.
-- All providers/models remain disabled until explicitly configured by the President.
-- Secrets are never stored in these tables.

CREATE TABLE IF NOT EXISTS ai_provider_configs (
  provider text PRIMARY KEY CHECK (provider IN ('openai','anthropic','xai')),
  enabled boolean NOT NULL DEFAULT false,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO ai_provider_configs(provider,enabled)
VALUES ('openai',false),('anthropic',false),('xai',false)
ON CONFLICT (provider) DO NOTHING;

CREATE TABLE IF NOT EXISTS ai_model_catalog (
  provider text NOT NULL REFERENCES ai_provider_configs(provider),
  model text NOT NULL CHECK (length(trim(model)) BETWEEN 1 AND 160),
  enabled boolean NOT NULL DEFAULT false,
  input_rate_micro_usd_per_million bigint NOT NULL CHECK (input_rate_micro_usd_per_million >= 0),
  output_rate_micro_usd_per_million bigint NOT NULL CHECK (output_rate_micro_usd_per_million >= 0),
  pricing_version text NOT NULL DEFAULT '1',
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider,model)
);

ALTER TABLE ai_usage_reservations
  ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'openai'
    CHECK (provider IN ('openai','anthropic','xai'));
ALTER TABLE ai_usage_reservations
  ADD COLUMN IF NOT EXISTS pricing_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE ai_usage_events
  ADD COLUMN IF NOT EXISTS latency_ms integer CHECK (latency_ms IS NULL OR latency_ms >= 0);
ALTER TABLE ai_usage_events
  ADD COLUMN IF NOT EXISTS request_category text;
ALTER TABLE ai_usage_events
  ADD COLUMN IF NOT EXISTS pricing_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_ai_usage_provider_model_time
  ON ai_usage_events(provider,model,occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_mission_provider_model
  ON ai_usage_events(mission_id,provider,model);

CREATE TABLE IF NOT EXISTS ai_provider_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid REFERENCES agents(id),
  mission_id uuid REFERENCES missions(id),
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','xai')),
  model text NOT NULL,
  request_reference text NOT NULL UNIQUE,
  status text NOT NULL CHECK (status IN ('succeeded','failed','reconciliation_required')),
  http_status integer,
  provider_error_code text,
  latency_ms integer CHECK (latency_ms IS NULL OR latency_ms >= 0),
  error_summary text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_provider_attempts_time
  ON ai_provider_attempts(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_provider_attempts_model_time
  ON ai_provider_attempts(provider,model,occurred_at DESC);

CREATE TABLE IF NOT EXISTS ai_model_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid NOT NULL REFERENCES missions(id),
  agent_id uuid REFERENCES agents(id),
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','xai')),
  model text NOT NULL,
  mission_category text,
  mission_complexity text CHECK (mission_complexity IS NULL OR mission_complexity IN ('low','medium','high','critical')),
  quality_score numeric(5,2) CHECK (quality_score IS NULL OR quality_score BETWEEN 0 AND 100),
  completion_status text NOT NULL CHECK (completion_status IN ('completed','partial','failed','unknown')),
  reliability_score numeric(5,2) CHECK (reliability_score IS NULL OR reliability_score BETWEEN 0 AND 100),
  human_intervention_count integer CHECK (human_intervention_count IS NULL OR human_intervention_count >= 0),
  autonomy_score numeric(5,2) CHECK (autonomy_score IS NULL OR autonomy_score BETWEEN 0 AND 100),
  evaluator_id text NOT NULL,
  evaluation_method text NOT NULL CHECK (evaluation_method IN ('human_review','automated_rule','independent_model','customer_feedback')),
  evidence_reference text,
  notes text,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(mission_id,provider,model,evaluator_id)
);
CREATE INDEX IF NOT EXISTS idx_ai_model_evaluations_period
  ON ai_model_evaluations(evaluated_at DESC,provider,model);
CREATE INDEX IF NOT EXISTS idx_ai_model_evaluations_mission
  ON ai_model_evaluations(mission_id);

CREATE TABLE IF NOT EXISTS ai_decision_traces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid REFERENCES missions(id),
  linked_decision_id uuid REFERENCES decisions(id),
  proposed_provider text NOT NULL CHECK (proposed_provider IN ('openai','anthropic','xai')),
  proposed_model text NOT NULL,
  proposed_by_agent_id uuid REFERENCES agents(id),
  executed_by_agent_id uuid REFERENCES agents(id),
  decision_type text NOT NULL CHECK (length(trim(decision_type)) BETWEEN 1 AND 120),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 240),
  rationale text NOT NULL CHECK (length(trim(rationale)) BETWEEN 8 AND 5000),
  evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  risk_level text NOT NULL CHECK (risk_level IN ('low','medium','high','critical')),
  approval_required boolean NOT NULL DEFAULT true,
  approval_status text NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected','not_required')),
  approved_by text,
  approved_at timestamptz,
  execution_status text NOT NULL DEFAULT 'proposed' CHECK (execution_status IN ('proposed','approved','rejected','executed','failed','not_executed')),
  executed_at timestamptz,
  outcome_status text NOT NULL DEFAULT 'unknown' CHECK (outcome_status IN ('unknown','success','partial','failure')),
  outcome_summary text,
  outcome_metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  idempotency_key text UNIQUE,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((approval_status <> 'approved') OR (approved_by IS NOT NULL AND approved_at IS NOT NULL)),
  CHECK ((execution_status <> 'executed') OR executed_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_ai_decision_traces_period
  ON ai_decision_traces(created_at DESC,proposed_provider,proposed_model);
CREATE INDEX IF NOT EXISTS idx_ai_decision_traces_mission
  ON ai_decision_traces(mission_id);

CREATE TABLE IF NOT EXISTS ai_model_mission_attributions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid NOT NULL REFERENCES missions(id),
  provider text NOT NULL CHECK (provider IN ('openai','anthropic','xai')),
  model text NOT NULL,
  attribution_type text NOT NULL CHECK (attribution_type IN ('direct','influenced')),
  allocation_share numeric(7,6) NOT NULL DEFAULT 0 CHECK (allocation_share BETWEEN 0 AND 1),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','verified','rejected')),
  evidence_reference text NOT NULL CHECK (length(trim(evidence_reference)) BETWEEN 4 AND 1000),
  rationale text NOT NULL CHECK (length(trim(rationale)) BETWEEN 8 AND 2000),
  created_by text NOT NULL,
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(mission_id,provider,model),
  CHECK ((attribution_type = 'influenced' AND allocation_share = 0) OR (attribution_type = 'direct' AND allocation_share > 0)),
  CHECK ((status <> 'verified') OR (approved_by IS NOT NULL AND approved_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_ai_model_attributions_mission
  ON ai_model_mission_attributions(mission_id,status);
CREATE INDEX IF NOT EXISTS idx_ai_model_attributions_model
  ON ai_model_mission_attributions(provider,model,status);

-- Prevent concurrent approvals from allocating more than 100% of one mission.
CREATE OR REPLACE FUNCTION public.enforce_ai_model_attribution_share()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  allocated numeric(12,6);
BEGIN
  IF NEW.status <> 'verified' OR NEW.attribution_type <> 'direct' THEN
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.mission_id::text,0));
  SELECT COALESCE(SUM(allocation_share),0) INTO allocated
    FROM ai_model_mission_attributions
    WHERE mission_id=NEW.mission_id AND status='verified' AND attribution_type='direct'
      AND id IS DISTINCT FROM NEW.id;
  IF allocated + NEW.allocation_share > 1.000000 THEN
    RAISE EXCEPTION 'Verified direct attribution exceeds 100 percent for mission %', NEW.mission_id;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_ai_model_attribution_share ON ai_model_mission_attributions;
CREATE TRIGGER trg_ai_model_attribution_share
  BEFORE INSERT OR UPDATE OF status,attribution_type,allocation_share,mission_id
  ON ai_model_mission_attributions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_ai_model_attribution_share();

-- Provider-aware reservations share the same global and per-agent limits.
-- Allowlist entries are namespaced as provider/model; old OpenAI model-only
-- entries remain valid for backward compatibility.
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
  rid uuid;
  current_period date := date_trunc('month', current_date)::date;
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
  IF g.period_start <> current_period THEN
    UPDATE ai_usage_global_budget SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE singleton=true;
    g.monthly_spent_micro_usd := 0;
  END IF;
  IF a.period_start <> current_period THEN
    UPDATE ai_usage_agent_budgets SET monthly_spent_micro_usd=0,period_start=current_period,updated_at=now() WHERE agent_id=p_agent_id;
    a.monthly_spent_micro_usd := 0;
  END IF;
  IF g.monthly_spent_micro_usd + g.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > g.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Global AI usage budget exceeded';
  END IF;
  IF a.monthly_spent_micro_usd + a.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > a.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Agent AI usage budget exceeded';
  END IF;
  UPDATE ai_usage_global_budget SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE singleton=true;
  UPDATE ai_usage_agent_budgets SET monthly_reserved_micro_usd=monthly_reserved_micro_usd+p_estimated_cost_micro_usd,updated_at=now() WHERE agent_id=p_agent_id;
  INSERT INTO ai_usage_reservations(agent_id,mission_id,provider,model,estimated_cost_micro_usd,pricing_snapshot)
    VALUES(p_agent_id,p_mission_id,p_provider,p_model,p_estimated_cost_micro_usd,COALESCE(p_pricing_snapshot,'{}'::jsonb))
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
     OR (p_latency_ms IS NOT NULL AND p_latency_ms < 0) THEN
    RAISE EXCEPTION 'Invalid actual AI usage values';
  END IF;
  SELECT * INTO r FROM ai_usage_reservations WHERE id=p_reservation_id FOR UPDATE;
  IF NOT FOUND OR r.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  total_cost := p_input_cost_micro_usd + p_output_cost_micro_usd;
  request_ref := r.provider || ':' || COALESCE(NULLIF(p_provider_request_id,''),r.id::text);
  UPDATE ai_usage_global_budget
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period,updated_at=now()
    WHERE singleton=true;
  UPDATE ai_usage_agent_budgets
    SET monthly_reserved_micro_usd=monthly_reserved_micro_usd-r.estimated_cost_micro_usd,
        monthly_spent_micro_usd=CASE WHEN period_start<>current_period THEN total_cost ELSE monthly_spent_micro_usd+total_cost END,
        period_start=current_period,updated_at=now()
    WHERE agent_id=r.agent_id;
  INSERT INTO ai_usage_events(provider,model,agent_id,mission_id,input_tokens,output_tokens,cost_amount,currency,request_reference,metadata,latency_ms,request_category,pricing_snapshot)
    VALUES(r.provider,r.model,r.agent_id::text,r.mission_id::text,p_input_tokens,p_output_tokens,
      total_cost::numeric/1000000,'USD',request_ref,
      jsonb_build_object('reservation_id',r.id,'cost_unit','micro_usd','provider_request_id',p_provider_request_id),
      p_latency_ms,p_request_category,r.pricing_snapshot);
  UPDATE ai_usage_reservations SET actual_cost_micro_usd=total_cost,status='settled',
    provider_request_id=p_provider_request_id,settled_at=now() WHERE id=p_reservation_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.reserve_ai_usage_for_provider(uuid,text,text,bigint,uuid,jsonb) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.settle_ai_usage_for_provider(uuid,bigint,bigint,bigint,bigint,text,integer,text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.enforce_ai_model_attribution_share() FROM PUBLIC;
