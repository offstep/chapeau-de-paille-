# Tasks: Dashboard ↔ Backend Integration

**Branch**: `feat/dashboard-backend-speckit`  
**Spec**: `specs/003-dashboard-backend-integration/spec.md`  
**Plan**: `specs/003-dashboard-backend-integration/plan.md`

## Phase 0 — Reconnaissance and baseline

- [x] T001 Inspect the dashboard archive `chapeau-command-center.zip`; record framework, package manager, scripts, routing, auth/session implementation, and exact source paths. Evidence: ZIP integrity verified with `unzip -t`; React 19 + TypeScript, npm, custom esbuild/Tailwind build, hash router in `src/lib/router.ts`; source in `src/App.tsx`, `src/components`, `src/pages`, `src/services`, `src/state`; no auth screen or SDK integration; `src/services/http.ts` already supports a token provider. Scripts: `npm run dev`, `npm run build`, `npm run typecheck`.
- [x] T002 Inspect backend CORS, route registration, auth middleware and existing test conventions in `src/server.mjs`, `src/http/auth.mjs`, and `test/server.test.mjs`. Evidence: source files reviewed; backend uses Neon JWKS issuer verification and DB role assignment.
- [x] T003 Run backend checks using the repository's declared scripts; `npm run check` and all 34 tests passed in CI run `51146977704`.
- [x] T004 Verify Neon Auth public client configuration needed by the inspected dashboard, without exposing or printing secrets. Confirm backend Neon JWKS/issuer configuration remains unchanged. Evidence: main branch uses Managed Better Auth; public Auth URL matches backend `NEON_AUTH_BASE_URL`; exact dashboard production origin was added to Neon Auth trusted origins and re-read successfully. Dashboard production public variables are configured.

## Phase 1 — Test-first security and API contract

- [x] T005 Add regression tests in `test/server.test.mjs` for exact dashboard-origin CORS preflight, preservation of existing allowed origins, and rejection of an unlisted origin. Evidence: commits `de3f3857ea9484e4971222aa3b760b53a1734c0b` and successful backend CI run `51146977704`.
- [x] T006 Add or extend tests in `test/auth.test.mjs` proving the backend continues to accept only Neon-issued JWTs under its configured issuer/JWKS verification and does not trust client-supplied role claims. A locally signed EdDSA JWT is verified against a test JWKS; the DB-derived role overrides a forged JWT role claim; wrong issuer and unassigned user are denied. Passed in backend CI run `51146977704`.
- [x] T007 Add dashboard API-client tests for bearer token attachment, missing session, 401, 403, 5xx, network failure and timeout. Six tests run through `tsx --test src/services/http.contract.ts`; passed in dashboard CI run `51146977719`.

## Phase 2 — Backend CORS integration (P1)

- [x] T008 Add exactly `https://chapeau-de-paille-dashboard.vercel.app` to the backend's existing CORS allowlist in `src/server.mjs`; preserve every existing origin and avoid wildcard origins. Depends on T005. Evidence: commit `36ecbdcc4adf61b48aeb2e461edc4d22ce455f22`; existing City and GitHub Pages origins retained.
- [x] T009 Run backend tests and static checks; verify existing City 3D origins still pass the CORS tests. `npm run check` passed; all 34 backend tests passed, including the exact dashboard CORS tests, in backend CI run `51146977704`.

## Phase 3 — Dashboard Neon Auth and live data (P1)

- [x] T010 Implement Neon Auth sign-in and session retrieval using `@neon/auth` with `BetterAuthReactAdapter`; no Supabase Auth. Source: `dashboard-integration/overrides/src/auth.ts` and `src/components/AuthGate.tsx`. The client obtains JWTs with `authClient.token()`.
- [x] T011 Connect the existing centralized HTTP API client to the Neon token provider and configure its public API base URL at build time. The existing `src/services/http.ts` adds `Authorization: Bearer`; public build variables are `CDP_API_URL` and `CDP_NEON_AUTH_URL`. No database credentials or JWKS values are sent to the browser.
- [x] T012 Connect dashboard identity/session state to `GET /api/me`; role/status displayed by the UI comes from the backend response only. `system.status()` already calls `/api/me`; decision controls are shown only when the server-derived role is `president`.
- [x] T013 Connect live decisions and finance overview to `GET /api/decisions` and `GET /api/finance/overview`; the overview's remaining wallet balance is read from the wallet rows returned by the finance overview. The standalone `GET /api/wallet` view is not yet exposed. Unsupported demo metrics have been removed from the active overview; inactive modules show an explicit not-connected state.
- [x] T014 Keep the only live write action to policy-guarded decision approval/rejection with a required rationale. No payment execution, spending, wallet execution or automatic approvals.
 
## Phase 4 — Verification and release readiness

- [x] T015 Run dashboard typecheck and build through `bash deploy-dashboard.sh`; resolve integration-caused failures. `tsc --noEmit`, six API-client tests and static build passed in dashboard CI run `51146977719`.
- [x] T016 Run backend tests and check; verify CORS, Neon JWT, `/api/me`, decisions, finance overview and wallet contract. `npm run check` and all 34 backend tests passed in backend CI run `51146977704`.
- [x] T017 Inspect generated dashboard assets and deployment configuration for leaked secrets; verify only public API base URL and public Neon Auth client settings are present. CI scanned `dashboard-public/` for `DATABASE_URL`, `NEON_AUTH_JWKS_URL`, `AUTH_TOKENS_JSON` and `NEON_AUTH_BASE_URL`; no server-only keys found.
- [x] T018 Document setup, required public environment variables, authentication flow and release boundaries in `dashboard-integration/overrides/README.md` and this plan. Depends on T015.

## Phase 5 — Deployment (approval gate)

- [x] T019 Prepare backend deployment; confirmed exact project `chapeau-de-paille` (`prj_crg6cJGMeHmF3a17sjHt61GyIYC2`), separate from City 3D. Production deployment uses the verified integration branch commit `e64ac92881f234eb975d5542b2409aaff623a65a`.
- [x] T020 Configure dashboard Vercel public environment variables after checks pass. `CDP_API_URL` and `CDP_NEON_AUTH_URL` are configured for production only. SSO protection was narrowed from `all` to `preview`; production is public while preview deployments remain protected.
- [x] T021 Deploy backend then dashboard to their respective Vercel projects. Both production deployments reached `READY` on commit `e64ac92881f234eb975d5542b2409aaff623a65a`. Backend alias: `https://chapeau-de-paille.vercel.app`; dashboard alias: `https://chapeau-de-paille-dashboard.vercel.app`. Vercel readback confirms the dashboard production deployment is `READY` and SSO applies to preview only. Runtime error log query returned no entries. External HTTP smoke testing from this environment was unavailable because outbound DNS resolution failed.
- [ ] T022 Verify dashboard sign-in with an assigned Neon Auth user and confirm inactive/unassigned users cannot access protected data. Depends on T021.

## Current execution notes

- The ZIP is valid and inspected. The dashboard is React 19 + TypeScript, built by a custom esbuild script; no Vite assumptions are used.
- The source archive remains unchanged. Integration source overrides are kept in `dashboard-integration/overrides/` and applied by `deploy-dashboard.sh` before install/typecheck/build.
- The existing backend auth verifier and issuer/JWKS settings are unchanged. The exact dashboard origin is in backend CORS and Neon Auth trusted origins.
- The dashboard Vercel project has production-only public variables `CDP_API_URL` and `CDP_NEON_AUTH_URL`; no preview/development variables were added.
- Backend CI passed `npm run check` and all 34 tests. Dashboard CI passed TypeScript typecheck, six API-client tests, static build and the static secret scan.
- The initial dependency audit found a high-severity Zod 3 advisory. Zod was upgraded to `4.6.7`; the subsequent install and production audit both reported zero vulnerabilities, and typecheck/tests/build passed.
- Backend and dashboard are deployed to production from commit `e64ac92881f234eb975d5542b2409aaff623a65a`; both deployments are `READY` and production aliases are assigned.
- Dashboard SSO protection is configured for `preview` only; production is not gated by Vercel SSO. Password protection and trusted-IP restrictions are disabled.
- Runtime log queries for both new deployments returned no error/fatal entries. External HTTP smoke testing could not be completed because the execution environment could not resolve public DNS names.
- T022 remains open: sign-in/session restoration and access denial for an unassigned user require a real assigned Neon Auth test account/session.

## Explicitly out of scope

- Any source, deployment, environment, or data change to City 3D.
- Supabase Auth migration or backend auth-verifier rewrite.
- Database schema migrations or role-policy changes.
- Payment execution, purchases, wallet transfers, automatic approval, or any external spending.
- Disabling SSO protection on preview deployments; preview protection remains enabled.
