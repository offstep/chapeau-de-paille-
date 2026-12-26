-- 017: Social Studio OAuth state and connected social accounts.
-- Provider credentials are encrypted with the existing AES-256-GCM secret vault.
CREATE TABLE IF NOT EXISTS social_oauth_states (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('instagram','facebook','tiktok','youtube','linkedin')),
  state_hash char(64) NOT NULL UNIQUE,
  verifier_secret_ref uuid REFERENCES integration_secret_vault(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_social_oauth_states_expiry ON social_oauth_states(expires_at);

CREATE TABLE IF NOT EXISTS social_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('instagram','facebook','tiktok','youtube','linkedin')),
  provider_account_id text NOT NULL,
  display_name text NOT NULL,
  username text,
  scopes text[] NOT NULL DEFAULT '{}',
  token_secret_ref uuid REFERENCES integration_secret_vault(id) ON DELETE SET NULL,
  expires_at timestamptz,
  status text NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','expired','error','disconnected')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(actor_id,platform,provider_account_id)
);
CREATE INDEX IF NOT EXISTS idx_social_accounts_actor_platform ON social_accounts(actor_id,platform,status);
