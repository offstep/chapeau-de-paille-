-- 010: command center workspaces
-- Projects are first-class workspaces; poles extend the existing organizational hierarchy.
BEGIN;

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 160),
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','active','paused','completed','archived')),
  pole_id uuid REFERENCES public.organizational_units(id) ON DELETE SET NULL,
  owner_agent_id uuid REFERENCES public.agents(id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.organizational_units
  DROP CONSTRAINT IF EXISTS organizational_units_unit_type_check;
ALTER TABLE public.organizational_units
  ADD CONSTRAINT organizational_units_unit_type_check
  CHECK (unit_type = ANY (ARRAY[
    'presidency','general_staff','prime_minister','ministry','governorate',
    'mayor_office','neighborhood','team','pole'
  ]));

ALTER TABLE public.missions
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS progress smallint NOT NULL DEFAULT 0
    CHECK (progress BETWEEN 0 AND 100);

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.mission_agents (
  mission_id uuid NOT NULL REFERENCES public.missions(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  assignment_role text NOT NULL DEFAULT 'contributor'
    CHECK (assignment_role IN ('lead','contributor','reviewer')),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (mission_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_projects_status_updated
  ON public.projects(status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_projects_pole
  ON public.projects(pole_id) WHERE pole_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_missions_project_status
  ON public.missions(project_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_agents_project_status
  ON public.agents(project_id, status);
CREATE INDEX IF NOT EXISTS idx_mission_agents_agent
  ON public.mission_agents(agent_id, mission_id);
CREATE INDEX IF NOT EXISTS idx_audit_events_recent
  ON public.audit_events(occurred_at DESC);

COMMIT;
