# Implementation Plan: Command Center & Workspace

## Technical context

- Frontend: existing React + TypeScript dashboard under `dashboard-integration/overrides`.
- Backend: Node.js ES modules HTTP server in `src/server.mjs`.
- Database: Neon PostgreSQL, accessed only from backend through repositories.
- Auth: existing Neon Auth bearer authentication and `authorize()` policy.
- Delivery: GitHub PR → CI → batched Vercel deployment after verification.

## Architecture

1. **Read model**: add a compact command-center overview endpoint that returns agent state, active mission/project/pole labels, recent safe activity and freshness metadata using bounded SQL queries.
2. **CRUD services**: add domain validators and repositories for projects and poles; extend missions and agents only after inspecting current table schemas and lifecycle rules.
3. **Authorization**: define explicit policy actions for managing projects, poles, missions and agent profiles. Reuse existing role policy; do not accept client role claims.
4. **Audit**: append structured audit events for successful mutations, using existing audit repository conventions.
5. **UI**: replace read-only generic sections with typed list/detail/create/edit workflows. Keep agent creation separate from deployment/run actions.
6. **Latency**: first capture current API timings; then use pooled DB connections, parallelize independent reads, add query-aligned indexes, compact responses, request deduplication and visibility-aware bounded polling. Avoid speculative caching of mutable state.

## Delivery sequence

- Phase A: schema and existing route reconnaissance; baseline latency and permissions.
- Phase B: write the final data model and migration only where needed.
- Phase C: backend domain/repository/API + tests.
- Phase D: dashboard pages and typed API client + tests.
- Phase E: performance measurement, regression tests, CI, PR review.
- Phase F: production migration and batched deploy only after approval.

## Risks and mitigations

- Existing tables may already encode projects/poles through organizational units: inspect before migration.
- Role matrix may not permit all CRUD actions: extend explicit actions and test each role.
- Polling can amplify DB load: bounded page size, hidden-tab pause, no overlap, shared refresh endpoint.
- Serverless cold starts remain possible: report cold and warm metrics separately.
- Agent activity may not be recorded by current runtime: show unknown/no telemetry rather than fabricate activity.
- Dashboard may have multiple deployment projects: deploy only affected API/dashboard projects in one approved batch.

## Validation

- Backend: `npm test`, `npm run check`.
- Dashboard: existing CI typecheck, tests, production build and static-output/secret-boundary checks.
- API integration: auth, 403/400 cases, create/list/update and audit persistence.
- Performance: compare warm p50/p95 on representative fixtures; document environment and sample size.
