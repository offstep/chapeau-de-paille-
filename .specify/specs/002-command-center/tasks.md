# Tasks: Command Center & Workspace

- [x] T001 Inspect current Neon schemas for agents, missions, organizational_units, audit_events and project-related tables.
- [x] T002 Inspect policy actions, audit repository conventions and existing CRUD route handlers.
- [ ] T003 Capture baseline latency for current list and overview endpoints.
- [x] T004 Finalize data model and add only necessary versioned migration(s).
- [ ] T005 Add domain validation and tests for projects and poles.
- [ ] T006 Add repositories with bounded queries and pagination.
- [ ] T007 Add server-side authorization actions and CRUD API routes.
- [ ] T008 Add audit events for create/update/status/assignment changes.
- [ ] T009 Add a compact operations overview read model and safe activity projection.
- [ ] T010 Add typed API client methods and request deduplication.
- [ ] T011 Build Projects and Poles CRUD pages.
- [ ] T012 Build Missions CRUD and assignment UI.
- [ ] T013 Build Agents CRUD and lifecycle-safe profile UI.
- [ ] T014 Build operations monitoring with visibility-aware non-overlapping polling.
- [ ] T015 Add API, domain and UI tests for acceptance criteria.
- [ ] T016 Measure warm p50/p95 latency and optimize demonstrated bottlenecks.
- [ ] T017 Run backend and dashboard CI, review diff and open PR.
- [ ] T018 After explicit approval, apply production migration and deploy affected Vercel projects as one batch.


## Evidence recorded

- Existing schema inspection confirmed `agents`, `missions`, `organizational_units`, `audit_events` and `skills`; no `projects` table existed.
- Existing authorization uses a deny-by-default `authorize()` policy; CRUD handlers were not present for agents/missions.
- Migration `010_command_center_workspaces.sql` adds projects, pole unit type, project references, multi-agent mission assignments, progress and indexes.
- Migration smoke-tested successfully on isolated Neon branch `skill-usage-token-test` (`br-frosty-band-bjc1zt1w`). Production Neon branch was not modified.
