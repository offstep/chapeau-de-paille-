-- Durable execution history for the governed skill runtime.
-- Safe to re-run. No skill is activated by this migration.

CREATE TABLE IF NOT EXISTS skill_runs (
  id uuid PRIMARY KEY,
  skill_id text NOT NULL,
  skill_version text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('evaluation','production')),
  status text NOT NULL CHECK (status IN ('running','succeeded','failed','cancelled')),
  actor_id text,
  input_hash char(64) NOT NULL,
  idempotency_key text,
  result jsonb,
  error jsonb,
  created_at timestamptz NOT NULL,
  started_at timestamptz NOT NULL,
  completed_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_skill_runs_idempotency
  ON skill_runs(idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_skill_runs_skill_created
  ON skill_runs(skill_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_skill_runs_status_created
  ON skill_runs(status, created_at DESC);

CREATE TABLE IF NOT EXISTS skill_run_events (
  id bigserial PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES skill_runs(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skill_run_events_run
  ON skill_run_events(run_id, id);
