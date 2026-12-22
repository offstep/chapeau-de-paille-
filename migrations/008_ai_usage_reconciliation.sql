-- Operator-controlled reconciliation for ambiguous AI provider outcomes.
-- This migration is additive; it does not inspect, settle, or release existing reservations.
ALTER TABLE ai_usage_reservations
  ADD COLUMN IF NOT EXISTS resolution_type text,
  ADD COLUMN IF NOT EXISTS resolution_evidence text,
  ADD COLUMN IF NOT EXISTS resolved_by text,
  ADD COLUMN IF NOT EXISTS resolution_recorded_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ai_usage_reservations_resolution_type_check'
      AND conrelid = 'ai_usage_reservations'::regclass
  ) THEN
    ALTER TABLE ai_usage_reservations
      ADD CONSTRAINT ai_usage_reservations_resolution_type_check
      CHECK (resolution_type IS NULL OR resolution_type IN ('settled_from_provider_usage','released_after_no_charge_verification'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ai_usage_reservations_resolution_evidence_check'
      AND conrelid = 'ai_usage_reservations'::regclass
  ) THEN
    ALTER TABLE ai_usage_reservations
      ADD CONSTRAINT ai_usage_reservations_resolution_evidence_check
      CHECK (
        (resolution_type IS NULL AND resolution_evidence IS NULL AND resolved_by IS NULL AND resolution_recorded_at IS NULL)
        OR
        (resolution_type IS NOT NULL AND length(trim(resolution_evidence)) BETWEEN 12 AND 1000
          AND resolved_by IS NOT NULL AND resolution_recorded_at IS NOT NULL)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_open_created
  ON ai_usage_reservations(created_at ASC)
  WHERE status = 'reserved';

CREATE INDEX IF NOT EXISTS idx_ai_usage_reservations_provider_request
  ON ai_usage_reservations(provider_request_id)
  WHERE provider_request_id IS NOT NULL;

COMMENT ON COLUMN ai_usage_reservations.resolution_evidence IS
  'Operator-provided evidence supporting settlement or release; never store credentials or secrets here.';
