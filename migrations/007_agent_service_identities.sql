-- Machine identities for autonomous agents. No email / Neon Auth account required.
CREATE TABLE IF NOT EXISTS agent_service_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  token_prefix text NOT NULL,
  label text NOT NULL DEFAULT 'runtime',
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  last_used_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT agent_service_credentials_expiry CHECK (expires_at IS NULL OR expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_agent_service_credentials_agent
  ON agent_service_credentials(agent_id) WHERE revoked_at IS NULL;
