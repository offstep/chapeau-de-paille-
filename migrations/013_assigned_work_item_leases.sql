-- 013: assigned agent work-item leases and retries
-- Proposed only; apply after migrations 011 and 012 on an isolated validation database first.
BEGIN;

ALTER TABLE public.orchestration_work_items
  ADD COLUMN IF NOT EXISTS lease_owner text NULL,
  ADD COLUMN IF NOT EXISTS lease_expires_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS heartbeat_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS max_attempts integer NOT NULL DEFAULT 3
    CHECK (max_attempts BETWEEN 1 AND 10),
  ADD COLUMN IF NOT EXISTS error_code text NULL,
  ADD COLUMN IF NOT EXISTS error_summary text NULL;

CREATE INDEX IF NOT EXISTS idx_orchestration_work_items_claim
  ON public.orchestration_work_items(assigned_agent_id, priority, created_at)
  WHERE status IN ('assigned','running');

CREATE INDEX IF NOT EXISTS idx_orchestration_work_items_lease
  ON public.orchestration_work_items(lease_expires_at)
  WHERE status='running';

COMMIT;
