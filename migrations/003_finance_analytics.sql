-- Phase 2: auditable AI usage and confirmed revenue analytics.
-- This migration records operational facts; it does not initiate payments.

ALTER TABLE wallet_transactions
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general';

CREATE INDEX IF NOT EXISTS idx_wallet_transactions_category_time
  ON wallet_transactions(category, occurred_at DESC);

CREATE TABLE IF NOT EXISTS ai_usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (length(trim(provider)) BETWEEN 1 AND 100),
  model text NOT NULL CHECK (length(trim(model)) BETWEEN 1 AND 160),
  agent_id text,
  mission_id text,
  input_tokens bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  cost_amount numeric(18,6) NOT NULL CHECK (cost_amount >= 0),
  currency char(3) NOT NULL CHECK (currency IN ('EUR','USD','XOF')),
  request_reference text NOT NULL UNIQUE,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_events_time ON ai_usage_events(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_events_agent_time ON ai_usage_events(agent_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_events_model_time ON ai_usage_events(model, occurred_at DESC);

CREATE TABLE IF NOT EXISTS revenue_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (length(trim(source)) BETWEEN 1 AND 120),
  customer text,
  mission_id text,
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 8 AND 1000),
  amount numeric(18,2) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL CHECK (currency IN ('EUR','USD','XOF')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','received','voided')),
  external_reference text UNIQUE,
  recorded_by text NOT NULL,
  confirmed_by text,
  received_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status <> 'received') OR (external_reference IS NOT NULL AND received_at IS NOT NULL AND confirmed_by IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_revenue_entries_status_time ON revenue_entries(status, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_revenue_entries_mission ON revenue_entries(mission_id);
