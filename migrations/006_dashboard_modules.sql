-- 006: persistent skills, partner companies and integration registry.
-- Provider credentials are deliberately not stored in these tables; only opaque
-- secret references may be persisted. Secret material belongs in server-side vaults.

CREATE TABLE IF NOT EXISTS skills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'general',
  proficiency_level text NOT NULL DEFAULT 'intermediate'
    CHECK (proficiency_level IN ('beginner','intermediate','advanced','expert')),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('draft','active','archived')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_skills_status_category ON skills(status, category);

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  industry text,
  website text,
  status text NOT NULL DEFAULT 'prospect'
    CHECK (status IN ('prospect','active','paused','closed')),
  contact_name text,
  contact_email text,
  notes text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_companies_status_name ON companies(status, name);

CREATE TABLE IF NOT EXISTS integration_providers (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL DEFAULT 'other',
  auth_type text NOT NULL DEFAULT 'manual',
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','beta','disabled')),
  description text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS integration_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id text NOT NULL REFERENCES integration_providers(id),
  display_name text NOT NULL,
  auth_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','connected','error','revoked','disconnected')),
  secret_ref text,
  scopes text[] NOT NULL DEFAULT '{}',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_tested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_integration_connections_provider_status ON integration_connections(provider_id,status);

CREATE TABLE IF NOT EXISTS integration_tools (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id text NOT NULL REFERENCES integration_providers(id),
  tool_key text NOT NULL,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  enabled boolean NOT NULL DEFAULT false,
  input_schema jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_id,tool_key)
);

CREATE TABLE IF NOT EXISTS integration_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id),
  provider_id text NOT NULL REFERENCES integration_providers(id),
  allowed boolean NOT NULL DEFAULT false,
  scopes text[] NOT NULL DEFAULT '{}',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(agent_id,provider_id)
);

CREATE TABLE IF NOT EXISTS integration_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id uuid NOT NULL REFERENCES agents(id),
  tool_id uuid NOT NULL REFERENCES integration_tools(id),
  granted boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(agent_id,tool_id)
);
