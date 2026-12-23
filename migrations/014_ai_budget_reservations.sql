-- 014: explicit model pricing and atomic AI budget reservations.
-- Pricing must be entered from verified provider pricing; no default rates are seeded.
-- This migration is proposal-only and must be tested before production application.
BEGIN;

-- Preserve sub-cent precision for actual model costs; wallet debits are rounded up separately.
ALTER TABLE public.ai_usage_events
  ALTER COLUMN cost_amount TYPE numeric(18,8);

CREATE TABLE IF NOT EXISTS public.ai_model_pricing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (length(trim(provider)) BETWEEN 1 AND 100),
  model text NOT NULL CHECK (length(trim(model)) BETWEEN 1 AND 160),
  currency char(3) NOT NULL CHECK (currency IN ('EUR','USD','XOF')),
  input_price_per_million numeric(18,8) NOT NULL CHECK (input_price_per_million >= 0),
  output_price_per_million numeric(18,8) NOT NULL CHECK (output_price_per_million >= 0),
  source_url text,
  verified_at timestamptz,
  active boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_model_pricing_active
  ON public.ai_model_pricing(provider,model,currency) WHERE active=true;

CREATE TABLE IF NOT EXISTS public.ai_budget_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_reference text NOT NULL UNIQUE,
  provider text NOT NULL,
  model text NOT NULL,
  currency char(3) NOT NULL CHECK (currency IN ('EUR','USD','XOF')),
  agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  run_id uuid REFERENCES public.orchestration_runs(id) ON DELETE SET NULL,
  work_item_id uuid REFERENCES public.orchestration_work_items(id) ON DELETE SET NULL,
  pricing_id uuid NOT NULL REFERENCES public.ai_model_pricing(id),
  max_input_tokens integer NOT NULL CHECK (max_input_tokens BETWEEN 0 AND 2000000),
  max_output_tokens integer NOT NULL CHECK (max_output_tokens BETWEEN 0 AND 2000000),
  reserved_amount numeric(18,8) NOT NULL CHECK (reserved_amount >= 0),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','in_flight','settled','released','exceeded','expired')),
  actual_input_tokens integer CHECK (actual_input_tokens IS NULL OR actual_input_tokens >= 0),
  actual_output_tokens integer CHECK (actual_output_tokens IS NULL OR actual_output_tokens >= 0),
  actual_cost numeric(18,8) CHECK (actual_cost IS NULL OR actual_cost >= 0),
  usage_event_id uuid REFERENCES public.ai_usage_events(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  provider_started_at timestamptz,
  settled_at timestamptz,
  released_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_active_currency
  ON public.ai_budget_reservations(currency,status,expires_at)
  WHERE status IN ('reserved','in_flight');
CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_run
  ON public.ai_budget_reservations(run_id,created_at DESC);

COMMIT;
