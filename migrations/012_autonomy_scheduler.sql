-- 012: durable scheduler controls for proactive pole cycles
-- Scheduling is inert until a pole explicitly enables autonomy and a trusted worker calls the tick endpoint.
BEGIN;

CREATE TABLE IF NOT EXISTS public.autonomy_controls (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton = true),
  globally_paused boolean NOT NULL DEFAULT false,
  emergency_stopped boolean NOT NULL DEFAULT false,
  updated_by text NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.autonomy_controls(singleton, globally_paused, emergency_stopped)
VALUES (true, false, false)
ON CONFLICT (singleton) DO NOTHING;

UPDATE public.pole_mandates
SET next_cycle_at = COALESCE(next_cycle_at, now()),
    updated_at = now()
WHERE autonomy_enabled = true AND paused_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_pole_mandates_due_cycles
  ON public.pole_mandates(next_cycle_at, unit_id)
  WHERE autonomy_enabled = true AND paused_at IS NULL;

COMMIT;
