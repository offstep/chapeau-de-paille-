-- 026: add the mission capability field required by the command-center API.
-- Safe to re-run on production databases created before capability-based routing.
BEGIN;
ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS required_capabilities jsonb NOT NULL DEFAULT '[]'::jsonb;
COMMIT;
