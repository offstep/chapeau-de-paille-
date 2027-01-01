-- 024: repair the pole mandate schema used by the command-center API.
-- The original orchestration migration may not have been applied on every
-- production database. Keep this repair narrowly scoped and safe to re-run.
BEGIN;

CREATE TABLE IF NOT EXISTS public.pole_mandates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id uuid NOT NULL UNIQUE REFERENCES public.organizational_units(id) ON DELETE CASCADE,
  director_agent_id uuid NULL REFERENCES public.agents(id) ON DELETE SET NULL,
  mandate text NOT NULL DEFAULT '',
  objectives jsonb NOT NULL DEFAULT '[]'::jsonb,
  autonomy_enabled boolean NOT NULL DEFAULT false,
  cadence_minutes integer NOT NULL DEFAULT 360 CHECK (cadence_minutes BETWEEN 60 AND 10080),
  cycle_budget_limit numeric(14,2) NOT NULL DEFAULT 0 CHECK (cycle_budget_limit >= 0),
  monthly_budget_limit numeric(14,2) NOT NULL DEFAULT 0 CHECK (monthly_budget_limit >= 0),
  max_steps_per_cycle integer NOT NULL DEFAULT 12 CHECK (max_steps_per_cycle BETWEEN 1 AND 100),
  risk_policy jsonb NOT NULL DEFAULT '{"allow_internal_research":true,"allow_external_actions":false}'::jsonb,
  next_cycle_at timestamptz NULL,
  paused_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pole_mandates_autonomy_due
  ON public.pole_mandates(next_cycle_at)
  WHERE autonomy_enabled = true AND paused_at IS NULL;

COMMIT;
