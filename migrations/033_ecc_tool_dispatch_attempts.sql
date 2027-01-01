BEGIN;

-- A durable reservation is committed before the remote adapter is entered.
-- If the process dies after the remote side effect but before recording its
-- result, the reserved/unknown row prevents an unsafe automatic replay.
CREATE TABLE IF NOT EXISTS public.ecc_tool_dispatch_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_id uuid NOT NULL REFERENCES public.agent_executions(id) ON DELETE CASCADE,
  decision_id uuid NOT NULL REFERENCES public.decisions(id) ON DELETE RESTRICT,
  tool_id uuid NOT NULL REFERENCES public.integration_tools(id) ON DELETE RESTRICT,
  provider_id text NOT NULL,
  tool_key text NOT NULL,
  connection_id uuid NOT NULL REFERENCES public.integration_connections(id) ON DELETE RESTRICT,
  dispatch_key uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved','succeeded','not_dispatched','unknown')),
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE (execution_id, decision_id),
  CHECK ((status = 'reserved' AND finished_at IS NULL) OR
         (status <> 'reserved' AND finished_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_ecc_tool_dispatch_attempts_status
  ON public.ecc_tool_dispatch_attempts(status, created_at DESC);

COMMENT ON TABLE public.ecc_tool_dispatch_attempts IS
  'Durable one-shot ledger for ECC external tool side effects. Reserved/unknown attempts must be reconciled, never automatically replayed. Remote MCP servers may ignore the optional idempotency metadata.';

COMMIT;
