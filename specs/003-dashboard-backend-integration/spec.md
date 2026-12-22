# Feature Specification: Dashboard ↔ Backend Integration

**Branch**: `003-dashboard-backend-integration`  
**Date**: 2026-12-22  
**Status**: Draft — clarification required  
**Owner / approving authority**: Président

## Problem and desired outcome

The Chapeau de Paille command dashboard is deployed independently from the existing Node.js backend. It must consume real backend data and actions through authenticated HTTP APIs, with role-based access enforced by the server. The dashboard must not simulate financial values or claim that an action succeeded before the API confirms it.

## Scope

### In scope
- Connect the deployed command dashboard to the existing Chapeau de Paille API.
- Establish a secure browser-to-API authentication flow compatible with the backend's verified JWT contract.
- Load the authenticated operator profile and show role/status.
- Connect dashboard views to existing read endpoints: decisions, finance overview and central wallet.
- Connect supported actions: submit opportunities, generate daily briefing, submit wallet requests, and presidential review/confirmation actions only where the authenticated role is authorized.
- Add loading, empty, unauthorized, API-unavailable and validation-error states.
- Configure the dashboard origin in backend CORS using an exact allowlist.
- Add tests for API client behavior, auth handling, permission-denied behavior and dashboard integration.
- Keep backend credentials and database connection strings server-side.

### Out of scope
- Changes to the City 3D project.
- Replacing Neon PostgreSQL or migrating the database to Supabase.
- Rewriting the institutional hierarchy or permission policy.
- Enabling external payments, card issuance, purchases, ad spend or autonomous external actions.
- Inventing dashboard metrics where the API has no verified source.
- Public unauthenticated access to administrative data.

## User stories and acceptance scenarios

### US1 — Secure dashboard sign-in (Priority: P1)

As the President or an authorized operator, I want to authenticate to the dashboard so that it can call the backend as my verified identity.

**Independent test:** An authenticated session can call `GET /api/me`; a missing, expired, invalid or unsupported token cannot access protected data.

- Given a valid token accepted by the backend, when the dashboard loads, then it displays the server-derived role and account status.
- Given an unassigned or inactive account, when protected data is requested, then access is denied and the dashboard explains the status without inventing permissions.
- Given an expired or invalid token, when an API request is made, then the dashboard clears/revalidates the session and shows sign-in.

### US2 — Live operational and financial overview (Priority: P1)

As the President, I want the dashboard to display backend-backed decisions, wallet and finance data so that I can monitor the organization from one place.

**Independent test:** Dashboard data matches API responses and remains unavailable when the API fails.

- Given an authorized President, when the overview loads, then finance and wallet values are fetched from their documented endpoints and retain their currency boundaries.
- Given no records, when a section loads, then it shows a truthful empty state.
- Given the API is unavailable, when data is requested, then the dashboard shows an error/stale state and never substitutes demo figures.

### US3 — Governed actions (Priority: P1)

As an authorized operator, I want to submit proposals and requests while reserved decisions remain restricted to the President.

**Independent test:** Server-side role checks determine whether each action succeeds; the UI does not treat client-side role labels as authorization.

- Given a permitted role, when it submits an opportunity or wallet request, then the dashboard displays success only after a successful API response.
- Given a non-President, when it attempts a President-only approval, rejection, revenue confirmation or wallet execution, then the backend returns 403 and no privileged action occurs.
- Given a President, when a reserved decision is approved/rejected, then a justification or external reference required by the API is supplied and the result is confirmed by the backend.

## Functional requirements

- **FR-001**: The dashboard MUST call the existing backend API over HTTPS using a configurable public API base URL.
- **FR-002**: The dashboard MUST send credentials only as an Authorization Bearer header and MUST NOT contain server/database secrets.
- **FR-003**: The dashboard MUST use the authentication provider whose JWT issuer and verification keys are accepted by `src/http/auth.mjs`; this choice is blocked pending clarification.
- **FR-004**: The dashboard MUST obtain role and status from `GET /api/me`; it MUST NOT trust role values stored only in browser state or supplied in request bodies.
- **FR-005**: The dashboard MUST map visible features to documented API routes and preserve backend permission checks.
- **FR-006**: The dashboard MUST display monetary values by currency and MUST NOT aggregate unlike currencies without an explicit exchange-rate source.
- **FR-007**: The dashboard MUST distinguish pending, approved, rejected, executed and confirmed states using backend responses.
- **FR-008**: The backend MUST allow the exact production dashboard origin through CORS and reject unlisted origins.
- **FR-009**: API failures, timeouts, validation errors and 401/403 responses MUST be represented explicitly.
- **FR-010**: Every write action MUST be triggered by an explicit operator interaction; retries MUST avoid duplicate financial or irreversible operations.

## Security, permissions and governance

- Roles and permissions: backend policy in `src/domain/policy.mjs` is authoritative; the browser is presentation only.
- Approval boundary: President-only operations remain President-only; no changes to policy are included.
- Sensitive data and secrets: database URL, JWT signing secrets and service credentials remain server-side. Only a public API origin and publishable client configuration may appear in the browser.
- Audit evidence: existing backend audit records remain authoritative; new audit behavior requires a separately reviewed change.
- Stop / rollback behavior: disable dashboard API writes or roll back the dashboard deployment without modifying the City 3D project or database data.

## Data and integrations

- Backend: existing Node.js 20+ HTTP API deployed on Vercel.
- Persistence: existing Neon PostgreSQL.
- Auth: backend currently verifies Neon Auth JWTs via `NEON_AUTH_JWKS_URL` and maps `sub` to `app_user_roles`; legacy `AUTH_TOKENS_JSON` is fallback only.
- Existing endpoints include `/api/me`, `/api/decisions`, `/api/finance/overview`, `/api/wallet`, `/api/opportunities`, `/api/briefings/daily`, and the documented wallet, revenue and decision actions.
- Frontend source is packaged in `chapeau-command-center.zip`; inspect its actual framework, auth setup and API usage before choosing implementation details.

## Edge cases and failure modes

- Invalid, expired or issuer-mismatched token.
- Authenticated user without an assigned role.
- Role revoked while dashboard is open.
- CORS preflight or origin mismatch.
- Backend reachable but Neon unavailable.
- API timeout after a write where completion is ambiguous.
- Duplicate submissions and stale dashboard data.
- Missing metrics or values from a currency with no comparable exchange rate.

## Success criteria

- **SC-001**: Authorized users can load `/api/me`, decisions, wallet and finance overview from the dashboard with real backend data.
- **SC-002**: Unauthorized users cannot read protected data or execute privileged actions.
- **SC-003**: No secret backend credentials appear in built dashboard assets or Git history.
- **SC-004**: API failure produces a visible error state and no fabricated fallback values.
- **SC-005**: Automated tests and backend checks pass before production rollout.

## Assumptions and unresolved questions

- The backend project domain is `https://chapeau-de-paille.vercel.app`; confirm health and API behavior before rollout.
- **[NEEDS CLARIFICATION] Authentication provider:** the backend currently verifies Neon Auth JWTs, while Supabase URL and publishable-key variables also exist in the backend Vercel project. Should the dashboard use Neon Auth (native to the backend verifier) or Supabase Auth (which would require a deliberate backend verifier change)?
- The dashboard archive must be inspected before changing its UI or authentication implementation.
