-- 015: bind operational agent records to canonical specialist profiles.
-- Nullable by design: existing agents remain unbound until explicitly mapped by an authorized operator.
-- This migration is proposal-only and must be tested after migrations 011-014.
BEGIN;

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS profile_id text NULL;

CREATE INDEX IF NOT EXISTS idx_agents_profile_status
  ON public.agents(profile_id,status)
  WHERE profile_id IS NOT NULL;

COMMIT;
