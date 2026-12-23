-- 011: durable autonomous organization orchestration
-- This migration is proposed on the feature branch only. Production application requires separate approval.
BEGIN;

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS required_capabilities jsonb NOT NULL DEFAULT '[]'::jsonb;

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

CREATE TABLE IF NOT EXISTS public.orchestration_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_type text NOT NULL CHECK (run_type IN ('commanded_mission','proactive_cycle')),
  mission_id uuid NULL REFERENCES public.missions(id) ON DELETE SET NULL,
  pole_id uuid NOT NULL REFERENCES public.organizational_units(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','succeeded','failed','blocked','cancelled')),
  idempotency_key text NOT NULL UNIQUE,
  requested_by text NOT NULL DEFAULT 'system',
  routing_rationale jsonb NOT NULL DEFAULT '{}'::jsonb,
  assigned_agent_ids uuid[] NOT NULL DEFAULT '{}',
  budget_limit numeric(14,2) NOT NULL DEFAULT 0 CHECK (budget_limit >= 0),
  cost_amount numeric(14,2) NOT NULL DEFAULT 0 CHECK (cost_amount >= 0),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts BETWEEN 1 AND 10),
  lease_owner text NULL,
  lease_expires_at timestamptz NULL,
  heartbeat_at timestamptz NULL,
  started_at timestamptz NULL,
  completed_at timestamptz NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  error_code text NULL,
  error_summary text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.orchestration_work_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES public.orchestration_runs(id) ON DELETE CASCADE,
  parent_work_item_id uuid NULL REFERENCES public.orchestration_work_items(id) ON DELETE SET NULL,
  mission_id uuid NULL REFERENCES public.missions(id) ON DELETE SET NULL,
  pole_id uuid NOT NULL REFERENCES public.organizational_units(id) ON DELETE RESTRICT,
  assigned_agent_id uuid NULL REFERENCES public.agents(id) ON DELETE SET NULL,
  title text NOT NULL,
  objective text NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','assigned','running','review','succeeded','blocked','failed','cancelled')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low','normal','high','urgent')),
  required_capabilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  assignment_rationale jsonb NOT NULL DEFAULT '{}'::jsonb,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NULL,
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agent_experience_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  run_id uuid NULL REFERENCES public.orchestration_runs(id) ON DELETE SET NULL,
  work_item_id uuid NULL REFERENCES public.orchestration_work_items(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('task_completed','quality_review','reliability','deadline','efficiency')),
  xp_delta numeric(10,2) NOT NULL CHECK (xp_delta >= 0),
  quality_score numeric(5,2) NULL CHECK (quality_score BETWEEN 0 AND 100),
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb,
  evaluated_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pole_mandates_autonomy_due
  ON public.pole_mandates(next_cycle_at) WHERE autonomy_enabled = true AND paused_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_orchestration_runs_queue
  ON public.orchestration_runs(status, created_at) WHERE status = 'queued';
CREATE INDEX IF NOT EXISTS idx_orchestration_runs_lease
  ON public.orchestration_runs(lease_expires_at) WHERE status = 'running';
CREATE INDEX IF NOT EXISTS idx_orchestration_runs_pole_recent
  ON public.orchestration_runs(pole_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orchestration_work_items_agent
  ON public.orchestration_work_items(assigned_agent_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_experience_agent_time
  ON public.agent_experience_events(agent_id, created_at DESC);

COMMIT;
