-- Chapeau de Paille: agent work journal and integration metadata.
-- Secrets and OAuth tokens MUST remain in the hosting secret manager, never here.

CREATE TABLE IF NOT EXISTS agent_work_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid REFERENCES missions(id),
  agent_id uuid REFERENCES agents(id),
  note_type text NOT NULL CHECK (note_type IN ('note','observation','proposal','action_request','result','error')),
  title text NOT NULL,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_tool text,
  external_reference text,
  sensitivity text NOT NULL DEFAULT 'internal' CHECK (sensitivity IN ('public','internal','confidential','restricted')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','approved','executed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_work_notes_mission_created
  ON agent_work_notes(mission_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_work_notes_agent_created
  ON agent_work_notes(agent_id, created_at DESC);

-- Append-only journal: application roles should receive INSERT/SELECT only.
-- Do not grant UPDATE or DELETE to agent/runtime roles.

CREATE TABLE IF NOT EXISTS integration_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connector_id text NOT NULL UNIQUE,
  provider text NOT NULL,
  service text NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','configured','connected','disabled','error')),
  granted_scopes jsonb NOT NULL DEFAULT '[]'::jsonb,
  secret_reference text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  connected_at timestamptz,
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (secret_reference IS NULL OR secret_reference NOT LIKE '%=%')
);

CREATE TABLE IF NOT EXISTS tool_invocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mission_id uuid REFERENCES missions(id),
  agent_id uuid REFERENCES agents(id),
  connector_id text NOT NULL,
  operation text NOT NULL,
  authorization_status text NOT NULL CHECK (authorization_status IN ('allowed','approval_required','denied')),
  approval_decision_id uuid REFERENCES decisions(id),
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','running','succeeded','failed','cancelled')),
  request_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  external_request_id text,
  error_code text,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_tool_invocations_mission_started
  ON tool_invocations(mission_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_tool_invocations_connector_started
  ON tool_invocations(connector_id, started_at DESC);

-- Notes are immutable once written; corrections are appended as new notes.
CREATE OR REPLACE FUNCTION prevent_agent_work_note_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'agent_work_notes is append-only; create a corrective note instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_agent_work_notes_immutable ON agent_work_notes;
CREATE TRIGGER trg_agent_work_notes_immutable
  BEFORE UPDATE OR DELETE ON agent_work_notes
  FOR EACH ROW EXECUTE FUNCTION prevent_agent_work_note_mutation();
