-- Durable per-agent idempotency for paid model inference.
-- A key is scoped to an agent; payload reuse with different content is rejected.
CREATE TABLE IF NOT EXISTS ai_inference_idempotency (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing','completed','failed','ambiguous')),
  reservation_id uuid REFERENCES ai_usage_reservations(id) ON DELETE SET NULL,
  provider_request_id text,
  response_json jsonb,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  UNIQUE(agent_id,idempotency_key),
  CHECK (
    (status='completed' AND response_json IS NOT NULL AND completed_at IS NOT NULL)
    OR (status<>'completed' AND response_json IS NULL AND completed_at IS NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_ai_inference_idempotency_status_created
  ON ai_inference_idempotency(status,created_at)
  WHERE status IN ('processing','ambiguous');
COMMENT ON TABLE ai_inference_idempotency IS
  'Durable idempotency records. Processing/ambiguous requests are never automatically re-dispatched.';
