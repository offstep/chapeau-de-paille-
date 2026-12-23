-- 007: encrypted integration secret vault.
-- Ciphertext only; the AES-256-GCM key is supplied as a server environment secret.
CREATE TABLE IF NOT EXISTS integration_secret_vault (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ciphertext text NOT NULL,
  iv text NOT NULL,
  auth_tag text NOT NULL,
  key_version integer NOT NULL DEFAULT 1,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_integration_secret_vault_created_at ON integration_secret_vault(created_at);
