# Tasks: Command Center & Workspace

- [x] T001 Inspect current Neon schemas for agents, missions, organizational_units, audit_events and project-related tables.
- [x] T002 Inspect policy actions, audit repository conventions and existing CRUD route handlers.
- [ ] T003 Capture baseline latency for current list and overview endpoints.
- [x] T004 Finalize data model and add only necessary versioned migration(s).
- [ ] T005 Add domain validation and tests for projects and poles.
- [ ] T006 Add repositories with bounded queries and pagination.
- [x] T007 Add server-side authorization actions and CRUD API routes.
- [x] T008 Add audit events for create/update/status/assignment changes.
- [x] T009 Add a compact operations overview read model and safe activity projection.
- [x] T010 Add typed API client methods and request deduplication.
- [x] T011 Build Projects and Poles CRUD pages.
- [x] T012 Build Missions CRUD and assignment UI.
- [x] T013 Build Agents CRUD and lifecycle-safe profile UI.
- [ ] T014 Build operations monitoring with visibility-aware non-overlapping polling.
- [ ] T015 Add API, domain and UI tests for acceptance criteria.
- [ ] T016 Measure warm p50/p95 latency and optimize demonstrated bottlenecks.
- [x] T017 Run backend and dashboard CI, review diff and open PR.
- [ ] T018 After explicit approval, apply production migration and deploy affected Vercel projects as one batch.


## Evidence recorded

- Existing schema inspection confirmed `agents`, `missions`, `organizational_units`, `audit_events` and `skills`; no `projects` table existed.
- Existing authorization uses a deny-by-default `authorize()` policy; CRUD handlers were not present for agents/missions.
- Migration `010_command_center_workspaces.sql` adds projects, pole unit type, project references, multi-agent mission assignments, progress and indexes.
- Migration smoke-tested successfully on isolated Neon branch `skill-usage-token-test` (`br-frosty-band-bjc1zt1w`). Production Neon branch was not modified.


## Implementation progress (PR #24)

- Added `/api/command-center/overview`, projects/poles list routes and create/update routes for projects, poles, missions and agent profiles. Mutations require `MANAGE_WORKSPACE`; reads require `VIEW_REPORTS`.
- Mutations write concise audit records; mission creation records the number of assigned agents. No prompts, outputs, or secrets are included.
- The operations overview includes each agent's current assigned mission using `mission_agents`, plus a limited recent-event projection.
- Dashboard now has a Centre de commande navigation entry with Opérations, Projets, Pôles, Missions and Agents views. Creation forms are present; edit/archive controls remain outstanding.
- Mission creation supports a lead-agent assignment. Agent creation is profile-only and never launches the agent.
- Operations refresh is visibility-aware (7-second interval), skips hidden tabs and prevents overlapping refreshes. Actual heartbeat/online telemetry is not yet available in the current schema.
- Verified the assigned-mission SQL against the isolated Neon branch with migration 010 applied.
- Backend CI and dashboard typecheck/test/build passed on the PR head. Vercel preview builds were blocked by the account's build-rate limit; no production deployment or production migration was performed.


## Progress update — CRUD editing

- Added edit actions and prefilled edit forms for projects, poles, missions and agent profiles. Status changes are exposed only for the supported lifecycle values; no destructive delete action was added.
- Mission edit now exposes progress, status, project, lead agent and multi-agent assignment. The overview returns the assigned agent IDs, and the API replaces assignment rows transactionally only when an assignment list is supplied; audit metadata records the assignment count without storing prompts or outputs.
- Agent profile edits preserve existing capabilities and permission JSON and remain profile-only (no runtime launch).
- Backend CI and dashboard CI both passed on source commit `7a4e60403f9a05e062e9258b4d7844b24d8b9abf` (backend run `51302942510`, dashboard run `51302942657`). The PR head later advanced with a documentation-only task update. Production migration and deployment remain untouched.

- The workspace HTTP client now exposes explicit record/overview contracts and deduplicates concurrent GET requests by path while the request is in flight; it does not cache stale mutable data.
