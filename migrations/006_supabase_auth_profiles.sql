-- Supabase Auth owns credentials and identity; Neon remains the application database.
-- Store only the profile attributes needed by the application. Never store credentials or tokens here.
CREATE TABLE IF NOT EXISTS app_users (
  auth_user_id text PRIMARY KEY,
  name text,
  email text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS app_users_created_at_idx ON app_users (created_at DESC);
