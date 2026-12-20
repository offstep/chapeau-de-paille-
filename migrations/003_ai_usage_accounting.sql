-- Central OpenAI usage budgets and auditable token-cost ledger.
-- API keys remain in the hosting secret manager. Monetary values use micro-USD.
CREATE TABLE IF NOT EXISTS ai_usage_global_budget (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_usage_agent_budgets (
  agent_id uuid PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  monthly_limit_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_limit_micro_usd >= 0),
  monthly_spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_spent_micro_usd >= 0),
  monthly_reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (monthly_reserved_micro_usd >= 0),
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

CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_agent_created
  ON ai_usage_reservations(agent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id uuid REFERENCES ai_usage_reservations(id),
  agent_id uuid NOT NULL REFERENCES agents(id),
  mission_id uuid REFERENCES missions(id),
  model text NOT NULL,
  input_tokens bigint NOT NULL CHECK (input_tokens >= 0),
  output_tokens bigint NOT NULL CHECK (output_tokens >= 0),
  input_cost_micro_usd bigint NOT NULL CHECK (input_cost_micro_usd >= 0),
  output_cost_micro_usd bigint NOT NULL CHECK (output_cost_micro_usd >= 0),
  total_cost_micro_usd bigint NOT NULL CHECK (total_cost_micro_usd = input_cost_micro_usd + output_cost_micro_usd),
  provider_request_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_events_agent_created
  ON ai_usage_events(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_events_mission_created
  ON ai_usage_events(mission_id, created_at DESC);

-- Reserve estimated spend atomically before the model call. No LLM is involved.
CREATE OR REPLACE FUNCTION reserve_ai_usage(
  p_agent_id uuid,
  p_model text,
  p_estimated_cost_micro_usd bigint,
  p_mission_id uuid DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
  global_budget ai_usage_global_budget%ROWTYPE;
  agent_budget ai_usage_agent_budgets%ROWTYPE;
  reservation_id uuid;
BEGIN
  IF p_estimated_cost_micro_usd < 0 OR p_model IS NULL OR length(trim(p_model)) = 0 THEN
    RAISE EXCEPTION 'Invalid AI usage reservation';
  END IF;

  SELECT * INTO global_budget FROM ai_usage_global_budget WHERE singleton = true FOR UPDATE;
  IF NOT FOUND OR global_budget.enabled IS NOT TRUE THEN
    RAISE EXCEPTION 'Global AI usage budget is disabled';
  END IF;

  SELECT * INTO agent_budget FROM ai_usage_agent_budgets WHERE agent_id = p_agent_id FOR UPDATE;
  IF NOT FOUND OR agent_budget.enabled IS NOT TRUE THEN
    RAISE EXCEPTION 'AI usage is disabled for this agent';
  END IF;
  IF NOT (p_model = ANY(agent_budget.allowed_models)) THEN
    RAISE EXCEPTION 'Model is not allowed for this agent';
  END IF;

  IF global_budget.monthly_spent_micro_usd + global_budget.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > global_budget.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Global AI usage budget exceeded';
  END IF;
  IF agent_budget.monthly_spent_micro_usd + agent_budget.monthly_reserved_micro_usd + p_estimated_cost_micro_usd > agent_budget.monthly_limit_micro_usd THEN
    RAISE EXCEPTION 'Agent AI usage budget exceeded';
  END IF;

  UPDATE ai_usage_global_budget
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd + p_estimated_cost_micro_usd, updated_at = now()
    WHERE singleton = true;
  UPDATE ai_usage_agent_budgets
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd + p_estimated_cost_micro_usd, updated_at = now()
    WHERE agent_id = p_agent_id;

  INSERT INTO ai_usage_reservations(agent_id, mission_id, model, estimated_cost_micro_usd)
    VALUES (p_agent_id, p_mission_id, p_model, p_estimated_cost_micro_usd)
    RETURNING id INTO reservation_id;
  RETURN reservation_id;
END;
$$;

-- Settle a reservation using actual provider usage; call in one DB transaction
-- together with insertion into ai_usage_events.
CREATE OR REPLACE FUNCTION settle_ai_usage_reservation(
  p_reservation_id uuid,
  p_actual_cost_micro_usd bigint,
  p_provider_request_id text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  reservation ai_usage_reservations%ROWTYPE;
  delta bigint;
BEGIN
  IF p_actual_cost_micro_usd < 0 THEN RAISE EXCEPTION 'Invalid actual AI usage cost'; END IF;
  SELECT * INTO reservation FROM ai_usage_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND OR reservation.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  delta := p_actual_cost_micro_usd - reservation.estimated_cost_micro_usd;

  UPDATE ai_usage_global_budget
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd - reservation.estimated_cost_micro_usd,
        monthly_spent_micro_usd = monthly_spent_micro_usd + p_actual_cost_micro_usd,
        updated_at = now()
    WHERE singleton = true;
  UPDATE ai_usage_agent_budgets
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd - reservation.estimated_cost_micro_usd,
        monthly_spent_micro_usd = monthly_spent_micro_usd + p_actual_cost_micro_usd,
        updated_at = now()
    WHERE agent_id = reservation.agent_id;

  UPDATE ai_usage_reservations
    SET actual_cost_micro_usd = p_actual_cost_micro_usd, status = 'settled',
        provider_request_id = p_provider_request_id, settled_at = now()
    WHERE id = p_reservation_id;
END;
$$;

-- Release a reservation when the provider call fails before billable usage.
CREATE OR REPLACE FUNCTION release_ai_usage_reservation(p_reservation_id uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  reservation ai_usage_reservations%ROWTYPE;
BEGIN
  SELECT * INTO reservation FROM ai_usage_reservations WHERE id = p_reservation_id FOR UPDATE;
  IF NOT FOUND OR reservation.status <> 'reserved' THEN RAISE EXCEPTION 'AI usage reservation is not open'; END IF;
  UPDATE ai_usage_global_budget
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd - reservation.estimated_cost_micro_usd, updated_at = now()
    WHERE singleton = true;
  UPDATE ai_usage_agent_budgets
    SET monthly_reserved_micro_usd = monthly_reserved_micro_usd - reservation.estimated_cost_micro_usd, updated_at = now()
    WHERE agent_id = reservation.agent_id;
  UPDATE ai_usage_reservations SET status = 'released', settled_at = now() WHERE id = p_reservation_id;
END;
$$;

-- Restrict execution of budget mutation functions to the trusted backend DB role.
-- Apply explicit GRANT/REVOKE statements to match the deployment's actual DB roles.
