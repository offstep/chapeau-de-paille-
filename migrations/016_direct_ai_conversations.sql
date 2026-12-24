-- 016: direct President-to-provider conversations, isolated from agent orchestration.
CREATE TABLE IF NOT EXISTS direct_ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  connection_id uuid NOT NULL REFERENCES integration_connections(id) ON DELETE RESTRICT,
  provider_id text NOT NULL,
  model text NOT NULL,
  title text NOT NULL DEFAULT 'Nouvelle conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_direct_ai_conversations_actor_updated
  ON direct_ai_conversations(actor_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS direct_ai_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES direct_ai_conversations(id) ON DELETE CASCADE,
  actor_id text NOT NULL,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('pending','completed','failed','uncertain')),
  idempotency_key text,
  reply_to_message_id uuid UNIQUE REFERENCES direct_ai_messages(id) ON DELETE SET NULL,
  usage jsonb,
  estimated_cost_micro_usd bigint NOT NULL DEFAULT 0 CHECK (estimated_cost_micro_usd >= 0),
  actual_cost_micro_usd bigint CHECK (actual_cost_micro_usd >= 0),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_direct_ai_messages_idempotency
  ON direct_ai_messages(actor_id,idempotency_key)
  WHERE role='user' AND idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_direct_ai_messages_conversation
  ON direct_ai_messages(conversation_id,created_at);

-- Model prices and the monthly ceiling are supplied through server-only environment
-- variables. This avoids embedding stale provider prices in a migration.
