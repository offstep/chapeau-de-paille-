-- 029: restore the durable inference idempotency store required by every provider runtime.
-- This is deliberately independent of ai_usage_reservations: connected providers
-- do not use the legacy budget ledger, and production may run with pricing disabled.
BEGIN;

CREATE TABLE IF NOT EXISTS public.ai_inference_idempotency (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES public.agents(id),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 8 AND 128),
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing','completed','failed','ambiguous')),
  reservation_id uuid NULL,
  provider_request_id text,
  response_json jsonb,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  CONSTRAINT ai_inference_idempotency_agent_key_unique UNIQUE(agent_id,idempotency_key),
  CONSTRAINT ai_inference_idempotency_completed_response_check CHECK (
    (status='completed' AND response_json IS NOT NULL AND completed_at IS NOT NULL)
    OR (status<>'completed' AND response_json IS NULL AND completed_at IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_ai_inference_idempotency_recovery
  ON public.ai_inference_idempotency(status,updated_at,id)
  WHERE status IN ('processing','ambiguous');

COMMENT ON TABLE public.ai_inference_idempotency IS
  'Durable per-agent inference idempotency. Processing/ambiguous requests are never automatically re-dispatched. reservation_id is nullable and intentionally has no FK so connected-provider missions remain independent of legacy budget tables.';

COMMIT;
