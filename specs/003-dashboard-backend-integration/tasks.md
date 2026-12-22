# Tasks: Dashboard ↔ Backend Integration

**Branch**: `feat/dashboard-backend-speckit`  
**Spec**: `specs/003-dashboard-backend-integration/spec.md`  
**Plan**: `specs/003-dashboard-backend-integration/plan.md`

## Phase 0 — Reconnaissance and baseline

- [ ] T001 Inspect the dashboard archive `chapeau-command-center.zip`; record its framework, package manager, scripts, routing, auth/session implementation, and exact source paths. Verify archive integrity with `unzip -t chapeau-command-center.zip`.
- [x] T002 Inspect backend CORS, route registration, auth middleware and existing test conventions in `src/server.mjs`, `src/http/auth.mjs`, and `test/server.test.mjs`. Evidence: source files reviewed; backend uses Neon JWKS issuer verification and DB role assignment.
- [ ] T003 Run baseline backend checks using the repository's declared scripts (inspect `package.json` first); record pre-existing failures without fixing unrelated issues.
- [ ] T004 Verify Neon Auth public client configuration needed by the inspected dashboard, without exposing or printing secrets. Confirm backend Neon JWKS/issuer configuration remains unchanged.

## Phase 1 — Test-first security and API contract

- [x] T005 Add regression tests in `test/server.test.mjs` for exact dashboard-origin CORS preflight, preservation of existing allowed origins, and rejection of an unlisted origin. Depends on T002. Evidence: commit `de3f3857ea9484e4971222aa3b760b53a1734c0b`; execution still pending.
- [ ] T006 Add or extend tests in `test/auth.test.mjs` proving the backend continues to accept only Neon-issued JWTs under its configured issuer/JWKS verification and does not trust client-supplied role claims. Depends on T002.
- [ ] T007 Add dashboard API-client tests in the archive's existing test structure for bearer token attachment, missing session, 401, 403, 5xx, network failure and timeout. Depends on T001.

## Phase 2 — Backend CORS integration (P1)

- [x] T008 Add exactly `https://chapeau-de-paille-dashboard.vercel.app` to the backend's existing CORS allowlist in `src/server.mjs`; preserve every existing origin and avoid wildcard origins. Depends on T005. Evidence: commit `36ecbdcc4adf61b48aeb2e461edc4d22ce455f22`; existing City and GitHub Pages origins retained.
- [ ] T009 Run backend tests and static checks; verify existing City 3D origins still pass the CORS tests. Depends on T008.

## Phase 3 — Dashboard Neon Auth and live data (P1)

- [ ] T010 Implement/complete Neon Auth sign-in and session retrieval using the actual framework/client discovered in T001; do not add Supabase Auth. Depends on T001, T004, T007.
- [ ] T011 Implement a single typed/centralized API client in the dashboard's discovered source structure, with configurable public API base URL and `Authorization: Bearer` header from Neon session token. Never expose DB credentials, JWKS private material or server secrets. Depends on T010.
- [ ] T012 Connect the dashboard identity/session state to `GET /api/me`; derive UI role/status only from the backend response. Depends on T011.
- [ ] T013 Connect live decisions, finance overview and wallet views to `GET /api/decisions`, `GET /api/finance/overview`, and `GET /api/wallet`. Remove/disable fabricated demo metrics and show explicit loading, empty, unauthorized and unavailable states. Depends on T012.
- [ ] T014 Add only the currently documented, policy-authorized non-financial action flows; do not add payment execution, spending, wallet execution or automatic approvals. Validate each payload against backend route contracts. Depends on T012.

## Phase 4 — Verification and release readiness

- [ ] T015 Run dashboard lint/typecheck/test/build commands discovered in T001; resolve integration-caused failures. Depends on T010–T014.
- [ ] T016 Run backend tests and check; verify CORS, Neon JWT, `/api/me`, decisions, finance overview and wallet contract. Depends on T009, T013.
- [ ] T017 Inspect generated dashboard assets and deployment configuration for leaked secrets; verify only public API base URL and public Neon Auth client settings are present. Depends on T015.
- [ ] T018 Document setup, required public environment variables, authentication flow and rollback in `specs/003-dashboard-backend-integration/plan.md` or a focused integration README. Depends on T015.

## Phase 5 — Deployment (approval gate)

- [ ] T019 Prepare backend deployment containing only the verified CORS change; confirm exact project is `chapeau-de-paille`, not the City 3D project. Depends on T016.
- [ ] T020 Configure dashboard Vercel public environment variables after confirming framework-specific names; keep existing access protection unchanged unless separately approved. Depends on T017.
- [ ] T021 Deploy backend then dashboard to their respective Vercel projects and verify production smoke tests. Requires explicit user approval before execution. Depends on T019, T020.
- [ ] T022 Verify dashboard sign-in with an assigned Neon Auth user and confirm inactive/unassigned users cannot access protected data. Depends on T021.

## Current execution notes

- Backend source reconnaissance (T002) is complete. Neon Auth verification and server-side role lookup were confirmed in `src/http/auth.mjs`.
- The dashboard ZIP is present in the repository, but binary archive inspection is currently blocked in this environment; do not guess its framework or source paths.
- Backend test execution and dashboard archive inspection remain pending; code changes must not be described as tested until commands run successfully.

## Explicitly out of scope

- Any source, deployment, environment, or data change to City 3D.
- Supabase Auth migration or backend auth-verifier rewrite.
- Database schema migrations or role-policy changes.
- Payment execution, purchases, wallet transfers, automatic approval, or any external spending.
- Disabling Vercel deployment protection without separate explicit approval.
