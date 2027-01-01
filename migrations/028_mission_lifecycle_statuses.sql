-- 028: allow the mission lifecycle states used by archive and reversible soft-delete.
-- Mission rows and their orchestration/audit history are retained.
BEGIN;

ALTER TABLE public.missions
  DROP CONSTRAINT IF EXISTS missions_status_check;

ALTER TABLE public.missions
  ADD CONSTRAINT missions_status_check
  CHECK (status = ANY (ARRAY[
    'draft'::text, 'proposed'::text, 'approved'::text, 'in_progress'::text,
    'blocked'::text, 'completed'::text, 'failed'::text, 'cancelled'::text,
    'archived'::text, 'deleted'::text
  ]));

COMMIT;
