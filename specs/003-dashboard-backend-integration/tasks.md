# Tasks: Dashboard ↔ Backend Integration

**Branch**: `feat/dashboard-backend-speckit`  
**Spec**: `specs/003-dashboard-backend-integration/spec.md`  
**Plan**: `specs/003-dashboard-backend-integration/plan.md`

## Phase 0 — Reconnaissance and baseline

- [x] T001 Inspect the dashboard archive `chapeau-command-center.zip`; record framework, package manager, scripts, routing, auth/session implementation, and exact source paths. Evidence: ZIP integrity verified with `unzip -t`; React 19 + TypeScript, npm, custom esbuild/Tailwind build, hash router in `src/lib/router.ts`; source in `src/App.tsx`, `src/components`, `src/pages`, `src/services`, `src/state`; no auth screen or SDK integration; `src/services/http.ts` already supports a token provider. Scripts: `npm run dev`, `npm run build`, `npm run typecheck`.
- [x] T002 Inspect backend CORS, route registration, auth middleware and existing test conventions in `src/server.mjs`, `src/http/auth.mjs`, and `test/server.test.mjs`. Evidence: source files reviewed; backend uses Neon JWKS issuer verification and DB role assignment.
- [ ] T003 Run baseline backend checks using the repository's declared scripts (inspect `package.json` first); record pre-existing failures without fixing unrelated issues.
- [x] T004 Verify Neon Auth public client configuration needed by the inspected dashboard, without exposing or printing secrets. Confirm backend Neon JWKS/issuer configuration remains unchanged. Evidence: main branch uses Managed Better Auth; public Auth URL matches backend `NEON_AUTH_BASE_URL`; trusted origins currently do not include the dashboard production origin. Dashboard project has no environment variables yet.

## Phase 1 — Test-first security and API contract

- [x] T005 Add regression tests in `test/server.test.mjs` for exact dashboard-origin CORS preflight, preservation of existing allowed origins, and rejection of an unlisted origin. Evidence: commit `de3f3857ea9484e4971222aa3b760b53a1734c0b`; execution still pending.
- [ ] T006 Add or extend tests in `test/auth.test.mjs` proving the backend continues to accept only Neon-issued JWTs under its configured issuer/JWKS verification and does not trust client-supplied role claims. Depends on T002.
- [ ] T007 Add dashboard API-client tests for bearer token attachment, missing session, 401, 403, 5xx, network failure and timeout. Existing client remains in `src/services/http.ts`; no dedicated test harness exists in the archive.

## Phase 2 — Backend CORS integration (P1)

- [x] T008 Add exactly `https://chapeau-de-paille-dashboard.vercel.app` to the backend's existing CORS allowlist in `src/server.mjs`; preserve every existing origin and avoid wildcard origins. Depends on T005. Evidence: commit `36ecbdcc4adf61b48aeb2e461edc4d22ce455f22`; existing City and GitHub Pages origins retained.
- [ ] T009 Run backend tests and static checks; verify existing City 3D origins still pass the CORS tests. Depends on T008.

## Phase 3 — Dashboard Neon Auth and live data (P1)

- [x] T010 Implement Neon Auth sign-in and session retrieval using `@neon/auth` with `BetterAuthReactAdapter`; no Supabase Auth. Source: `dashboard-integration/overrides/src/auth.ts` and `src/components/AuthGate.tsx`. The client obtains JWTs with `authClient.token()`.
- [x] T011 Connect the existing centralized HTTP API client to the Neon token provider and configure its public API base URL at build time. The existing `src/services/http.ts` adds `Authorization: Bearer`; public build variables are `CDP_API_URL` and `CDP_NEON_AUTH_URL`. No database credentials or JWKS values are sent to the browser.
- [x] T012 Connect dashboard identity/session state to `GET /api/me`; role/status displayed by the UI comes from the backend response only. `system.status()` already calls `/api/me`; decision controls are shown only when the server-derived role is `president`.
- [x] T013 Connect live decisions and finance overview to `GET /api/decisions` and `GET /api/finance/overview`; the overview's remaining wallet balance is read from the wallet rows returned by the finance overview. The standalone `GET /api/wallet` view is not yet exposed. Unsupported demo metrics have been removed from the active overview; inactive modules show an explicit not-connected state.
- [x] T014 Keep the only live write action to policy-guarded decision approval/rejection with a required rationale. No payment execution, spending, wallet execution or automatic approvals.
 
## Phase 4 — Verification and release readiness

- [ ] T015 Run dashboard typecheck and build through `bash deploy-dashboard.sh`; resolve integration-caused failures. A GitHub Actions workflow now runs these checks on the feature branch. Depends on T010–T014.
- [ ] T016 Run backend tests and check; verify CORS, Neon JWT, `/api/me`, decisions, finance overview and wallet contract. Depends on T009, T013.
- [ ] T017 Inspect generated dashboard assets and deployment configuration for leaked secrets; verify only public API base URL and public Neon Auth client settings are present. Depends on T015.
- [x] T018 Document setup, required public environment variables, authentication flow and release boundaries in `dashboard-integration/overrides/README.md` and this plan. Depends on T015.

## Phase 5 — Deployment (approval gate)

- [ ] T019 Prepare backend deployment containing only the verified CORS change; confirm exact project is `chapeau-de-paille`, not the City 3D project. Depends on T016.
- [ ] T020 Configure dashboard Vercel public environment variables after checks pass; keep existing access protection unchanged. Depends on T017.
- [ ] T021 Deploy backend then dashboard to their respective Vercel projects and verify production smoke tests. Requires explicit user approval before execution. Depends on T019, T020.
- [ ] T022 Verify dashboard sign-in with an assigned Neon Auth user and confirm inactive/unassigned users cannot access protected data. Depends on T021.

## Current execution notes

- The ZIP is valid and inspected. The dashboard is React 19 + TypeScript, built by a custom esbuild script; no Vite assumptions are used.
- The source archive remains unchanged. Integration source overrides are kept in `dashboard-integration/overrides/` and applied by `deploy-dashboard.sh` before install/typecheck/build.
- The existing backend auth verifier and issuer/JWKS settings are unchanged. The exact dashboard origin is already in backend CORS; Neon Auth trusted origins still need the dashboard production origin added before browser sign-in is verified.
- The dashboard Vercel project currently has no environment variables. Required public build variables are `CDP_API_URL` and `CDP_NEON_AUTH_URL`; they have not been written yet.
- Dashboard npm install timed out in this execution environment, so no typecheck/build success is claimed. GitHub Actions now provides a repeatable build check.
- No production deployment has been run. Vercel protection is unchanged.

## Explicitly out of scope

- Any source, deployment, environment, or data change to City 3D.
- Supabase Auth migration or backend auth-verifier rewrite.
- Database schema migrations or role-policy changes.
- Payment execution, purchases, wallet transfers, automatic approval, or any external spending.
- Disabling Vercel deployment protection without separate explicit approval.
