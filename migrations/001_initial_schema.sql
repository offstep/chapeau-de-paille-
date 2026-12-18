-- Chapeau de Paille: initial operational persistence schema
-- PostgreSQL 17 / Neon. Safe to re-run.

CREATE TABLE IF NOT EXISTS system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS organizational_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  unit_type text NOT NULL CHECK (unit_type IN ('presidency','general_staff','prime_minister','ministry','governorate','mayor_office','neighborhood','team')),
  parent_id uuid REFERENCES organizational_units(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','closed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL,
  unit_id uuid REFERENCES organizational_units(id),
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','training','active','paused','retired')),
  capabilities jsonb NOT NULL DEFAULT '[]'::jsonb,
  permissions jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  source text,
  status text NOT NULL DEFAULT 'identified' CHECK (status IN ('identified','evaluating','recommended','rejected','pilot','active','completed','abandoned')),
  score numeric(5,2) CHECK (score BETWEEN 0 AND 100),
  scoring jsonb NOT NULL DEFAULT '{}'::jsonb,
  estimated_cost numeric(14,2),
  estimated_revenue numeric(14,2),
  recurring_revenue boolean NOT NULL DEFAULT false,
  risk_level text CHECK (risk_level IN ('low','medium','high','critical')),
  owner_agent_id uuid REFERENCES agents(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text NOT NULL,
  decision_type text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('draft','pending','approved','rejected','cancelled','executed')),
  requested_by uuid REFERENCES agents(id),
  decided_by text,
  rationale text,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS missions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  objective text NOT NULL,
  instructions text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','proposed','approved','in_progress','blocked','completed','failed','cancelled')),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  unit_id uuid REFERENCES organizational_units(id),
  lead_agent_id uuid REFERENCES agents(id),
  opportunity_id uuid REFERENCES opportunities(id),
  decision_id uuid REFERENCES decisions(id),
  budget_limit numeric(14,2),
  due_at timestamptz,
  result jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staffing_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by uuid REFERENCES agents(id),
  unit_id uuid REFERENCES organizational_units(id),
  role text NOT NULL,
  mission text NOT NULL,
  required_skills jsonb NOT NULL DEFAULT '[]'::jsonb,
  expected_outcomes jsonb NOT NULL DEFAULT '[]'::jsonb,
  estimated_cost numeric(14,2),
  duration_days integer CHECK (duration_days IS NULL OR duration_days > 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','evaluated','awaiting_presidential_approval','approved','rejected','deployed','cancelled')),
  evaluation jsonb NOT NULL DEFAULT '{}'::jsonb,
  approved_by text,
  approved_at timestamptz,
  deployed_agent_ids uuid[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS budget_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid REFERENCES missions(id),
  decision_id uuid REFERENCES decisions(id),
  category text NOT NULL,
  description text NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL DEFAULT 'EUR',
  entry_type text NOT NULL CHECK (entry_type IN ('allocation','expense','revenue','refund','adjustment')),
  status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('pending','recorded','voided')),
  recorded_by text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type text NOT NULL CHECK (report_type IN ('daily','weekly','monthly','incident','mission','financial','strategic')),
  title text NOT NULL,
  period_start timestamptz,
  period_end timestamptz,
  executive_summary text NOT NULL,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb,
  risks jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommendations jsonb NOT NULL DEFAULT '[]'::jsonb,
  author_agent_id uuid REFERENCES agents(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_type text NOT NULL CHECK (actor_type IN ('president','agent','system','external')),
  actor_id text,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  before_state jsonb,
  after_state jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_opportunities_status_score ON opportunities(status, score DESC);
CREATE INDEX IF NOT EXISTS idx_decisions_status_created ON decisions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_missions_status_priority ON missions(status, priority);
CREATE INDEX IF NOT EXISTS idx_audit_events_entity ON audit_events(entity_type, entity_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_reports_type_created ON reports(report_type, created_at DESC);

INSERT INTO system_settings(key,value) VALUES
 ('system_name','"Chapeau de Paille"'::jsonb),
 ('governance_mode','"presidential_controlled"'::jsonb),
 ('presidential_final_authority','true'::jsonb),
 ('prime_minister_autonomy','"delegated_and_audited"'::jsonb)
ON CONFLICT (key) DO NOTHING;
