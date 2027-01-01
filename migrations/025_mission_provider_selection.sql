-- 025: persist the provider and model selected for a mission.
-- Provider execution is intentionally independent from internal budget tables.
BEGIN;

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS ai_provider_connection_id uuid REFERENCES public.integration_connections(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS ai_provider_id text,
  ADD COLUMN IF NOT EXISTS ai_model text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.missions'::regclass
      AND conname='missions_ai_provider_selection_complete'
  ) THEN
    ALTER TABLE public.missions
      ADD CONSTRAINT missions_ai_provider_selection_complete
      CHECK (
        (ai_provider_connection_id IS NULL AND ai_provider_id IS NULL AND ai_model IS NULL)
        OR
        (ai_provider_connection_id IS NOT NULL AND ai_provider_id IS NOT NULL AND length(trim(ai_provider_id)) BETWEEN 1 AND 100
          AND ai_model IS NOT NULL AND length(trim(ai_model)) BETWEEN 1 AND 160)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_missions_ai_provider_connection
  ON public.missions(ai_provider_connection_id)
  WHERE ai_provider_connection_id IS NOT NULL;

COMMIT;
