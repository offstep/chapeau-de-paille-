# Implementation Plan: Missions Page Workflow

## Technical context

- Frontend: React + TypeScript at `dashboard-integration/overrides`.
- Existing page: `src/pages/ConnectedSections.tsx`.
- API client: `src/services/http.ts`, exposed through `../services`.
- Backend source of truth: existing authenticated mission routes in `src/application/command-center-service.mjs`.
- Persistence: existing Neon `missions` table.

## Approach

1. Replace the read-only generic Missions page with a dedicated page component.
2. Load missions, projects and poles through existing API client methods.
3. Add a controlled creation/edit form with server-backed persistence.
4. Create missions in `proposed` state only; keep Prime Minister routing as a separate explicit action.
5. Render mission status, priority and progress with loading, empty, error and success feedback.
6. Verify TypeScript, frontend tests and production build in GitHub Actions.

## Constraints

- No new migration, API route, permission, provider call, agent activation or production deployment.
- Preserve existing navigation and shared visual components.
- No hardcoded demo mission data.
