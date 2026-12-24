# Tasks: Missions Page Workflow

- [x] T001 Inspect the dedicated Missions page, Command Center mission form, API client and backend mission routes.
- [x] T002 Confirm existing create/update/route contracts and authorization behavior.
- [x] T003 Add the creation form and a visible create action to the dedicated Missions page.
- [x] T004 Add list, edit and explicit Prime Minister routing actions using existing endpoints.
- [ ] T005 Run dashboard typecheck, tests and production build in CI.
- [ ] T006 Review the PR diff and confirm no backend schema, permission or production changes.

## Verification evidence

- The existing backend supports `POST /api/missions`, `PUT /api/missions/:id`, and `POST /api/missions/:id/route`.
- Mission creation validates title/objective and records an audit event.
- Mission creation stores the requested pole (optional) and required capabilities; no agent is directly assigned by the create endpoint.
- Routing is a separate action and is handled by the existing Prime Minister orchestration service.
