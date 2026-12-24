-- 009: token and cost attribution for on-demand skill-library usage.
-- Search/load operations can be recorded with token_count_source='not_applicable':
-- local database and file retrieval do not consume LLM tokens by themselves.
CREATE TABLE IF NOT EXISTS skill_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id),
  mission_id uuid REFERENCES missions(id) ON DELETE SET NULL,
  skill_id text,
  skill_version text,
  phase text NOT NULL CHECK (phase IN ('discovery','loading','execution')),
  provider text,
  model text,
  input_tokens bigint CHECK (input_tokens IS NULL OR input_tokens >= 0),
  output_tokens bigint CHECK (output_tokens IS NULL OR output_tokens >= 0),
  token_count_source text NOT NULL DEFAULT 'not_applicable'
    CHECK (token_count_source IN ('provider','estimated','not_applicable','unknown')),
  cost_amount numeric(18,8) CHECK (cost_amount IS NULL OR cost_amount >= 0),
  currency char(3),
  request_reference text NOT NULL UNIQUE,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((cost_amount IS NULL AND currency IS NULL) OR (cost_amount IS NOT NULL AND currency IN ('EUR','USD','XOF')))
);
CREATE INDEX IF NOT EXISTS idx_skill_usage_agent_time ON skill_usage_events(agent_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_skill_usage_skill_time ON skill_usage_events(skill_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_skill_usage_phase_time ON skill_usage_events(phase, occurred_at DESC);
