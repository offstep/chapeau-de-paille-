# Implementation Plan: Dashboard ↔ Backend Integration

**Implementation branch**: `feat/dashboard-backend-speckit`  
**Spec**: [spec.md](./spec.md)

## Summary

Connect the separately deployed command dashboard to the existing Chapeau de Paille Node.js API using Neon Auth. The browser obtains a Neon Auth session token and sends it as `Authorization: Bearer`; the backend continues to verify JWT signatures and issuer with its configured Neon JWKS URL, then resolves the user's role/status from `app_user_roles`. The dashboard consumes only existing API routes and never receives database credentials.

## Technical context

- Runtime / language: backend Node.js 20+, JavaScript ES modules.
- Persistence and identity: Neon PostgreSQL + Neon Auth.
- HTTP layer: `src/server.mjs`; JWT verification: `src/http/auth.mjs`.
- Tests: Node.js built-in test runner (`node --test`).
- Backend deploy: Vercel project `chapeau-de-paille`.
- Dashboard deploy: Vercel project `chapeau-de-paille-dashboard`.
- Dashboard production origin: `https://chapeau-de-paille-dashboard.vercel.app`.
- API production origin: `https://chapeau-de-paille.vercel.app`.
- Frontend archive: `chapeau-command-center.zip`; framework, current auth code, package scripts and source layout must be inspected before frontend implementation. Do not assume Vite/React until verified.

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`.
- [x] Backend authorization remains authoritative; UI role checks are presentation only.
- [x] No secrets or privileged credentials added to source control.
- [x] Existing audit behavior remains authoritative; no new audit policy is implied.
- [x] No payment execution, purchases, external spending or other irreversible action is included.
- [x] No City 3D source, project, deployment or environment is in scope.
- [ ] Human approval required before production deployment or any live financial/write action.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Authentication provider | `src/http/auth.mjs` verifies Neon Auth JWTs with `NEON_AUTH_BASE_URL` and `NEON_AUTH_JWKS_URL`; Supabase would require changing the verifier | Neon Auth | Matches the existing trust boundary; avoids parallel auth implementations |
| User role source | `GET /api/me` returns server-derived role/status from Neon identity mapping | Backend response only | Browser-supplied role is not trusted |
| CORS | `src/server.mjs` currently uses a hard-coded exact origin allowlist containing City origins and GitHub Pages | Add dashboard production origin exactly; preserve existing entries | Avoid wildcard CORS and avoid breaking City 3D |
| Data routes | Existing routes include `/api/me`, `/api/decisions`, `/api/finance/overview`, `/api/wallet` | Reuse existing routes | No schema or API redesign needed for first integration |
| Dashboard implementation details | ZIP exists but not yet unpacked/inspected | Inspect archive before choosing libraries, paths or environment variable names | Prevent replacing or breaking the existing dashboard |

## Architecture and trust boundaries

1. Dashboard frontend signs in through the Neon Auth client already configured for the Neon project (inspect archive and Neon Auth client settings before coding).
2. The frontend reads the current session token using the provider's supported client API; token is held only in the session/runtime and never committed or logged.
3. A small dashboard API client sets the API base URL from the framework's public environment configuration and attaches the bearer token to protected requests.
4. Backend `src/http/auth.mjs` verifies JWT signature and issuer with Neon JWKS, requires a subject, then resolves role and status in `app_user_roles`.
5. `GET /api/me` supplies the UI identity. The backend's `authorize` policy continues to guard every protected route.
6. UI actions are enabled/hidden according to `/api/me` for usability only; API 403 responses remain authoritative.

No database migration is planned. Do not change Neon Auth issuer/JWKS configuration, JWT verification rules, role policy, or database schema for this feature.

## API / contracts

- Base URL: `https://chapeau-de-paille.vercel.app` in production; configurable for non-production through the dashboard's verified framework convention.
- Header: `Authorization: Bearer <Neon Auth access token>`.
- Identity: `GET /api/me` → `{ user: { id, email, role, status } }`.
- Read routes: `GET /api/decisions`, `GET /api/finance/overview`, `GET /api/wallet`.
- Existing supported writes may be exposed only after matching each action to the current server policy and documented payload. The first pass must not trigger wallet execution, revenue confirmation, or any payment/external action.
- Handle `401` by refreshing/revalidating the Neon session and then requiring sign-in if still invalid; handle `403` as an authorization denial; handle network/5xx as unavailable without fabricated fallback data.
- CORS: allow exactly `https://chapeau-de-paille-dashboard.vercel.app` in addition to the existing entries. Do not use `*`.

## Files affected

- `src/server.mjs` — add exact dashboard origin to CORS allowlist; preserve all existing origins and route behavior.
- `tests/server.test.mjs` or existing HTTP test file — add CORS preflight/origin regression coverage after locating actual tests.
- `tests/auth.test.mjs` or existing auth test file — test Neon JWT identity contract where current test seams allow.
- `specs/003-dashboard-backend-integration/*` — implementation plan, tasks and contract notes.
- Dashboard source files inside `chapeau-command-center.zip` — only after archive inspection; exact paths to be recorded in tasks before edits.
- Dashboard Vercel environment — configure only the public API base URL and public Neon Auth client configuration if required by the inspected frontend. Never add database/JWKS secrets to the dashboard.

## Testing and verification

- Inspect and run existing backend test suite before modifications.
- Add tests for exact CORS allowlist behavior (allowed dashboard origin, existing allowed City origin, unlisted origin).
- Add/extend auth and API client tests for bearer header, missing/expired token, 401, 403, 5xx and timeout.
- Verify `GET /health` and protected routes on backend deployment.
- Verify dashboard can sign in and load `/api/me`, decisions, wallet and finance overview with an assigned Neon Auth user.
- Verify unassigned/inactive user receives no protected data.
- Run `npm run check` and `npm test` in backend; run the dashboard's actual package scripts after archive inspection.
- Inspect built dashboard assets to confirm no server/database secrets are present.

## Rollout, migration and rollback

- No migration.
- Deploy backend CORS change first, preserving all existing allowlisted origins.
- Configure dashboard's public API origin and Neon Auth public client values only after confirming actual frontend requirements.
- Deploy dashboard after build and test pass.
- Keep deployment and write actions behind the existing Vercel protection until access policy is intentionally reviewed.
- Rollback by reverting the backend CORS-only commit and/or redeploying the previous dashboard deployment. Do not touch City 3D or Neon data.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Frontend archive contains a different framework/auth implementation than expected | Broken build or auth | Inspect ZIP before choosing file paths or dependencies |
| Neon Auth browser client config is missing or uses a different branch | Sign-in cannot obtain a backend-verifiable JWT | Verify Neon Auth project/branch config before wiring UI |
| Dashboard origin mismatch | Browser CORS failure | Use exact production origin and test preflight |
| Role assignment missing or inactive | User cannot access data | Show server-derived unassigned/inactive state; do not elevate |
| API timeout after a write | Duplicate submission | Keep writes limited, disable blind retries and reconcile state |
| Vercel deployment protection blocks end-user access | Dashboard inaccessible | Review protection separately; do not silently weaken it |
