BEGIN;

CREATE TABLE IF NOT EXISTS public.agent_profile_instances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id text NOT NULL CHECK (profile_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  profile_blob_sha text NOT NULL CHECK (profile_blob_sha ~ '^[0-9a-f]{40}$'),
  source_repository text NOT NULL,
  source_ref text NOT NULL CHECK (source_ref ~ '^[0-9a-f]{40}$'),
  mission_id uuid NOT NULL REFERENCES public.missions(id) ON DELETE RESTRICT,
  pole_id uuid NOT NULL REFERENCES public.organizational_units(id) ON DELETE RESTRICT,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'approved'
    CHECK (status IN ('approved','active','paused','retired')),
  authorized_scope jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(authorized_scope) = 'object'),
  approval_decision_id uuid NOT NULL REFERENCES public.decisions(id) ON DELETE RESTRICT,
  approval_reference text NOT NULL CHECK (length(trim(approval_reference)) BETWEEN 1 AND 200),
  approved_by text NOT NULL CHECK (length(trim(approved_by)) BETWEEN 1 AND 200),
  approved_at timestamptz NOT NULL,
  created_by text NOT NULL CHECK (length(trim(created_by)) BETWEEN 1 AND 200),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mission_id, profile_id, profile_blob_sha),
  UNIQUE (id, mission_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_profile_instances_agent_status
  ON public.agent_profile_instances(agent_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_profile_instances_mission
  ON public.agent_profile_instances(mission_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_instance_id uuid NOT NULL,
  mission_id uuid NOT NULL REFERENCES public.missions(id) ON DELETE RESTRICT,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','running','awaiting_approval','completed','failed','stopped','limit_reached')),
  limits_json jsonb NOT NULL CHECK (jsonb_typeof(limits_json) = 'object'),
  metrics_json jsonb NOT NULL DEFAULT '{"steps":0,"elapsedMs":0,"inputTokens":0,"outputTokens":0,"costMicroUsd":0}'::jsonb
    CHECK (jsonb_typeof(metrics_json) = 'object'),
  result_json jsonb,
  error_code text,
  error_summary text,
  created_by text NOT NULL,
  stop_requested_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT agent_executions_profile_instance_fk
    FOREIGN KEY (profile_instance_id, mission_id, agent_id)
    REFERENCES public.agent_profile_instances(id, mission_id, agent_id) ON DELETE RESTRICT,
  UNIQUE (agent_id, idempotency_key),
  CHECK (
    (status IN ('completed','failed','stopped','limit_reached') AND completed_at IS NOT NULL)
    OR (status NOT IN ('completed','failed','stopped','limit_reached') AND completed_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_agent_executions_mission_recent
  ON public.agent_executions(mission_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_executions_status_recent
  ON public.agent_executions(status, updated_at DESC)
  WHERE status IN ('queued','running','awaiting_approval');

CREATE TABLE IF NOT EXISTS public.agent_execution_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.agent_executions(id) ON DELETE RESTRICT,
  step_no integer NOT NULL CHECK (step_no > 0),
  step_type text NOT NULL
    CHECK (step_type IN ('inference','action_proposal','approval','tool','result','system')),
  status text NOT NULL
    CHECK (status IN ('completed','pending','approved','rejected','failed','skipped')),
  input_summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(input_summary) = 'object'),
  output_summary jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(output_summary) = 'object'),
  usage_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(usage_json) = 'object'),
  provider_request_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (execution_id, step_no)
);

CREATE INDEX IF NOT EXISTS idx_agent_execution_steps_execution
  ON public.agent_execution_steps(execution_id, step_no);

CREATE OR REPLACE FUNCTION public.reject_agent_execution_step_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'agent_execution_steps is append-only';
END;
$$;

DROP TRIGGER IF EXISTS agent_execution_steps_append_only ON public.agent_execution_steps;
CREATE TRIGGER agent_execution_steps_append_only
  BEFORE UPDATE OR DELETE ON public.agent_execution_steps
  FOR EACH ROW EXECUTE FUNCTION public.reject_agent_execution_step_mutation();

COMMENT ON TABLE public.agent_profile_instances IS
  'Mission-scoped operational bindings for immutable ECC catalogue profiles; creation requires recorded Presidential approval.';
COMMENT ON TABLE public.agent_executions IS
  'Bounded, idempotent execution records for one approved ECC profile instance.';
COMMENT ON TABLE public.agent_execution_steps IS
  'Append-only redacted execution trace; never store raw secrets or full private prompts.';

COMMIT;
