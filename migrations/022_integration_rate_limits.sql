-- Persistent, per-actor and per-connection throttling for custom integration checks.
CREATE TABLE IF NOT EXISTS integration_rate_limits (
  bucket_key char(64) PRIMARY KEY,
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_integration_rate_limits_updated
  ON integration_rate_limits(updated_at);
