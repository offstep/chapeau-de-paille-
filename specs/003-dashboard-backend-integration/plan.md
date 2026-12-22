# Implementation Plan: Dashboard ↔ Backend Integration

**Implementation branch**: `feat/dashboard-backend-speckit`  
**Spec**: [spec.md](./spec.md)

## Summary

Connect the separately deployed command dashboard to the existing Chapeau de Paille Node.js API using Managed Neon Auth. The browser signs in through `@neon/auth`, obtains a short-lived JWT using `authClient.token()`, and sends it as `Authorization: Bearer`. The backend continues to verify the JWT signature and issuer using its configured Neon JWKS URL, then resolves role/status from `app_user_roles`. The dashboard never receives database credentials.

## Technical context

- Dashboard: React 19 + TypeScript, npm, custom esbuild build script, Tailwind CSS 4, hash-based router.
- Dashboard source archive: `chapeau-command-center.zip` (valid ZIP, inspected).
- Dashboard integration overrides: `dashboard-integration/overrides/`; applied over the archive by `deploy-dashboard.sh` before dependency install and build.
- Dashboard scripts: `npm run dev`, `npm run build`, `npm run typecheck`.
- Auth SDK: `@neon/auth` with `BetterAuthReactAdapter()`; JWT from `authClient.token()` → `data.token`.
- Backend: Node.js ES modules, Neon PostgreSQL + Managed Better Auth; `src/server.mjs`, `src/http/auth.mjs`.
- Backend deploy: Vercel project `chapeau-de-paille`.
- Dashboard deploy: Vercel project `chapeau-de-paille-dashboard`.
- Dashboard production origin: `https://chapeau-de-paille-dashboard.vercel.app`.
- API production origin: `https://chapeau-de-paille.vercel.app`.

## Constitution and governance gate

- [x] Backend authorization remains authoritative; UI role checks are presentation only.
- [x] No secrets or privileged credentials added to source control.
- [x] Existing audit behavior remains authoritative.
- [x] No payment execution, purchases, external spending or other irreversible action is included.
- [x] No City 3D source, project, deployment or environment is in scope.
- [ ] Human approval required before production deployment or any live financial/write action.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Authentication provider | Backend `src/http/auth.mjs` verifies Neon Auth JWTs with `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL` | Neon Auth | Matches existing trust boundary; no parallel auth implementation |
| Frontend framework | Archive contains React 19 + TypeScript, custom esbuild, Tailwind, hash router | Keep existing stack | Avoid replacing the dashboard |
| Auth SDK | Current Neon Managed Auth React setup uses `@neon/auth` and `BetterAuthReactAdapter()` | `@neon/auth` | Official React SPA integration |
| JWT retrieval | Neon Auth default client exposes `token()` with `data.token` | Use SDK token method | No custom JWT parsing or storage |
| User role source | `GET /api/me` returns server-derived role/status | Backend response only | Browser-supplied role is never trusted |
| CORS | Exact dashboard origin added to existing allowlist | Keep exact origin allowlist | No wildcard; City origins retained |
| Auth trusted origins | Main branch Neon Auth config initially did not list the dashboard origin | Exact dashboard production origin added and verified in the trusted-origin list | Browser auth origin validation now includes the dashboard |
| Data routes | Backend exposes `/api/me`, `/api/decisions`, `/api/finance/overview`, `/api/wallet` | Use decisions + finance overview in active overview | Wallet balances are included in finance overview; no standalone wallet screen yet |
| Unsupported modules | Backend does not expose the ZIP's agents/missions/skills/integrations/activity/company routes | Keep their navigation, but show an explicit not-connected state | Avoid fabricated values and false success claims |

## Architecture and trust boundaries

1. The dashboard signs in with Neon Auth email/password using the official client SDK. Sign-up is not exposed in the dashboard UI.
2. The SDK maintains its session and supplies a JWT through `authClient.token()`; the app does not place tokens in localStorage or sessionStorage.
3. The existing centralized HTTP API client obtains the current JWT for each request and adds `Authorization: Bearer <token>`.
4. The build injects only `CDP_API_URL` and `CDP_NEON_AUTH_URL`. The public Auth URL is not a secret; DB credentials and JWKS configuration remain server-side.
5. Backend `src/http/auth.mjs` verifies the JWT signature and issuer with Neon JWKS, requires a subject, and resolves role/status in `app_user_roles`.
6. `GET /api/me` supplies identity and role to the UI. Approval controls are shown only when the server-derived role is `president`; backend authorization remains authoritative.
7. In production, a missing API URL or Neon Auth URL blocks the dashboard rather than displaying demo data.

No database migration, JWT verifier change, role policy change or schema change is planned.

## API / contracts

- Production API base: `https://chapeau-de-paille.vercel.app`.
- Production Neon Auth URL: supplied at build time from the existing main-branch Managed Auth configuration.
- Header: `Authorization: Bearer <Neon Auth JWT>`.
- Identity: `GET /api/me` → `{ user: { id, email, role, status } }`.
- Active read routes: `GET /api/decisions`, `GET /api/finance/overview`.
- Wallet balances: read from the `wallet` data included in `/api/finance/overview`; the standalone `GET /api/wallet` endpoint is not yet rendered in a separate dashboard view.
- Active write: `POST /api/decisions/:id/approve` or `/reject` with a required rationale; backend policy checks are authoritative.
- 401, 403, 404, network and server errors must remain visible as unavailable/unauthorized states; no demo fallback for live production metrics.

## Files affected

- `src/server.mjs` — exact dashboard origin added to CORS; existing origins preserved.
- `test/server.test.mjs` — CORS preflight regression coverage.
- `dashboard-integration/overrides/` — React AuthGate, Neon Auth client, API build configuration, live overview and layout; applied over the original archive by deploy script.
- `deploy-dashboard.sh` — applies overrides, installs dependencies, runs typecheck/build and prepares `dashboard-public/`.
- `.github/workflows/dashboard-ci.yml` — repeatable typecheck/build on the feature branch.
- `specs/003-dashboard-backend-integration/*` — tasks and implementation notes.

## Testing and verification

- ZIP integrity and archive inspection: completed.
- Backend syntax check and all 34 tests passed in GitHub Actions; CORS allowlist and Neon JWT role-derivation tests pass.
- Dashboard TypeScript typecheck, six API-client tests, static build and static secret scan passed in GitHub Actions.
- Dependency audit initially identified a high-severity Zod 3 advisory. The dashboard dependency was upgraded to Zod `4.6.7`; npm install and production audit then reported zero vulnerabilities.
- Production Vercel variables `CDP_API_URL` and `CDP_NEON_AUTH_URL` are configured; the dashboard production origin is now in Neon Auth trusted origins.
- Still required after deployment: verify sign-in, reload session restoration, sign-out, `/api/me`, decisions and finance overview with an assigned Neon Auth user.
- Verify unassigned/inactive users receive no protected data.
- Inspect generated assets for server/database secrets.
- Do not report the integration as fully verified until the build and live auth/API smoke tests pass.

## Rollout, migration and rollback

- No database migration.
- Backend CORS change must be deployed before the dashboard.
- The exact dashboard production origin has been added to Neon Auth trusted origins.
- The dashboard's two public build variables are configured for production only.
- Deploy only after explicit user approval; keep Vercel deployment protection unchanged.
- Roll back by reverting the CORS-only backend commit and/or redeploying the previous dashboard deployment. Do not touch City 3D or Neon data.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Auth URL points at another Neon branch | JWT issuer mismatch | Use the existing main-branch Auth URL, matching backend issuer/JWKS |
| Dashboard origin not trusted by Neon Auth | Browser sign-in may fail | Exact production origin is now added; verify sign-in after deployment |
| Unassigned or inactive account | No protected data | Backend role/status checks remain authoritative |
| Unsupported frontend modules | 404s or fabricated metrics | Explicit not-connected state; activate only after backend routes exist |
| Dependency vulnerability | Exposed vulnerable client-side dependency | Zod upgraded to 4.6.7; npm audit now reports zero vulnerabilities; CI keeps the production audit gate |
| Vercel protection blocks end-user access | Dashboard SSO protection is enabled for all deployments, so users outside the Vercel team cannot reach the Neon Auth login page | Ask for explicit approval before changing SSO protection; do not weaken silently |
