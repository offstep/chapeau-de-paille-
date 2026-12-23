# Feature Specification: Complete Dashboard ↔ Backend Integration

**Branch**: `feat/dashboard-backend-speckit`  
**Date**: 2026-12-22  
**Status**: Approved scope — planning and implementation  
**Owner / approving authority**: Président

## Problem and desired outcome

The command dashboard already has its Neon Auth sign-in, a centralized HTTP client, and a limited live overview. Most navigation destinations are still gated because the dashboard and backend have not been integrated end to end. The mission is to connect **every existing dashboard screen** to real backend capabilities and durable Neon data, preserving the existing UI rather than replacing it with a new frontend.

The completed result must let each authorized operator view, create, update, and perform the actions supported by their role through the dashboard. A screen is not considered connected merely because it renders: its data and actions must use documented, tested backend contracts and persistent storage.

## Scope

### In scope

- Inspect the complete `chapeau-command-center.zip` archive and inventory every route, screen, component, data model, form, action, and existing frontend service before changing UI behavior.
- Connect every current navigation screen:
  - Vue d'ensemble
  - Organisation
  - Agents
  - Missions
  - Skills
  - Centre des intégrations
  - Journal d'activité
  - Entreprises
  - Rapports
  - Paramètres
- Also connect any existing dashboard subviews and workflows exposed from those screens, including wallet, opportunities, briefings, decisions, revenue and AI-usage views/actions where present.
- Reuse and complete existing backend routes and repositories before introducing duplicate services.
- Add authenticated read/write API contracts for entities already represented in Neon: organizational units, agents, opportunities, decisions, missions, staffing requests, reports, audit events, settings, wallet and financial records.
- Add versioned Neon migrations only for data that has no suitable existing persistence model (for example skills, companies or integration connections), after archive and schema inspection confirms the gap.
- Implement real CRUD and state transitions for each screen, with server-side validation, authorization, audit trail, idempotency where needed, and truthful loading/empty/error states.
- Connect integrations through a secure backend-managed model. OAuth, API-key and MCP credentials must remain server-side; expose only providers and actions that are actually configured and supported.
- Keep Neon Auth as the identity provider and the backend's verified JWT-to-`app_user_roles` mapping as the authorization source.
- Add contract, repository, HTTP, frontend-client and acceptance tests for every connected module.
- Preserve the current dashboard design and route structure unless a concrete incompatibility is found and documented.

### Out of scope

- Replacing or redesigning the frontend.
- Changing the institutional hierarchy, constitution, role definitions or approval powers.
- Supabase Auth or moving data away from Neon.
- Fabricated demo metrics, fake connection statuses, placeholder write success, or browser-only persistence for business data.
- Exposing database credentials, provider secrets, OAuth tokens or privileged service keys to the browser.
- Executing external payments, purchases, transfers, advertising spend or other financial operations without the existing explicit approval and confirmation gates.
- Changes to City 3D.
- Production deployment until the complete integration batch passes verification and the President authorizes release.

## User stories and acceptance scenarios

### US1 — Every screen loads real data (Priority: P1)

As an authorized operator, I want every dashboard screen to load its information from the backend so that the command center reflects the actual persisted state.

**Independent test:** For each navigation destination, an authenticated request loads data from the matching API; an empty database produces a real empty state; backend failure produces a visible error and never demo data.

- Given an authorized user opens any navigation screen, when its data loads, then the screen renders backend data with the correct fields and statuses.
- Given the relevant table has no records, when the screen loads, then it shows an empty state and a truthful creation path if permitted.
- Given the API or database is unavailable, when the screen loads, then it displays an error/retry state without fabricated values.

### US2 — Operators can manage operational records (Priority: P1)

As an operator with the relevant delegation, I want to create, edit and manage organizational units, agents, missions, skills, opportunities and companies so that the dashboard is an operational interface rather than a read-only mockup.

**Independent test:** Authorized writes persist in Neon and are visible after reload; invalid or unauthorized writes are rejected by the backend.

- Given a permitted operator submits a valid form, when the API confirms the write, then the saved record appears in the screen.
- Given a user lacks the required permission, when they submit a write directly to the API, then the backend returns 403 and no data changes.
- Given validation fails, when a form is submitted, then field-level or actionable errors are displayed and no partial record is created.

### US3 — Governance and approvals remain enforced (Priority: P1)

As the President, I want all approval and reserved actions to remain governed by the backend so that connecting the UI cannot expand anyone's authority.

**Independent test:** Direct HTTP tests verify the role policy for every mutation, including attempts that bypass the UI.

- Given an action is President-only, when any other role attempts it, then the backend returns 403 and records no state transition.
- Given an approval requires a rationale or external reference, when that field is absent or invalid, then the request is rejected.
- Given an action succeeds, when its response is returned, then the UI reports success only from that response and the audit event is persisted.

### US4 — Integrations are real and secure (Priority: P1)

As an authorized operator, I want to manage supported provider connections and permissions from the integrations screen without exposing credentials to the browser.

**Independent test:** Provider credentials are never returned by API reads or included in built frontend assets; connection actions are validated and audited server-side.

- Given a provider is configured and supported, when an authorized operator connects or tests it, then the backend reports the provider-confirmed state.
- Given a provider is not configured or a credential is missing, when the screen loads, then it is clearly marked unavailable/not configured, not connected.
- Given a secret is submitted, when the backend accepts it, then only a protected server-side secret reference is persisted and the raw value is never returned.

### US5 — Reports and activity are traceable (Priority: P1)

As an authorized operator, I want reports and activity screens to reflect persisted reports and audit events so that I can review what happened and who performed each action.

**Independent test:** Read results correspond to database records and respect role visibility; each covered write creates the required audit evidence.

- Given audit events or reports exist, when the screen loads, then they are displayed with actor, action, entity and timestamp fields supported by the data.
- Given no records exist, when the screen loads, then it shows an empty state rather than invented history.
- Given a user lacks access to a report or sensitive event, when they call the endpoint directly, then access is denied.

### US6 — Settings and user administration are persistent and protected (Priority: P1)

As an authorized administrator, I want account/role administration and application settings to use the backend so that configuration survives reloads and follows governance rules.

**Independent test:** Only authorized administrators can read or modify protected settings and role assignments; users cannot assign themselves a role or elevate their privileges.

- Given an administrator changes a permitted setting, when the backend confirms it, then the new value persists and is reflected after reload.
- Given a user attempts to assign or modify their own reserved role, when the API receives the request, then it is denied.
- Given a new Neon Auth user has no application role, when they sign in, then they cannot access protected dashboard data.

## Functional requirements

- **FR-001**: The implementation MUST inspect and inventory the entire frontend archive before wiring its screens.
- **FR-002**: Every existing navigation screen and subview MUST be connected to real API data/actions or explicitly documented as technically blocked by a missing external prerequisite; no screen may be silently left as a fake connected module.
- **FR-003**: Every business-data read/write MUST pass through the Node backend and Neon PostgreSQL; the browser MUST NOT connect directly to Neon.
- **FR-004**: All protected routes MUST authenticate the Neon-issued JWT and derive role/status from `app_user_roles`.
- **FR-005**: The server MUST enforce existing `src/domain/policy.mjs` permissions for reads and writes; the UI's role-based visibility is not an authorization boundary.
- **FR-006**: All persisted schema changes MUST be delivered as ordered SQL migrations with rollback/compatibility notes.
- **FR-007**: All mutations MUST validate payloads, persist atomically where appropriate, and return a stable typed response.
- **FR-008**: Sensitive and governance-relevant mutations MUST create audit events with actor, action, entity, before/after or safe metadata, and timestamp.
- **FR-009**: Financial and irreversible operations MUST preserve approval, confirmation, idempotency and reconciliation safeguards.
- **FR-010**: Integration credentials and OAuth tokens MUST be stored and used only server-side; APIs MUST never return secret values.
- **FR-011**: Every screen MUST distinguish loading, empty, success, validation, unauthorized, unavailable and server-error states as applicable.
- **FR-012**: The frontend MUST report a successful mutation only after a successful backend response.
- **FR-013**: Every frontend API method MUST have a matching backend route and contract test; no dead endpoint methods may be presented as functional.
- **FR-014**: All existing routes and data must remain compatible with the currently deployed dashboard until the replacement batch is released.
- **FR-015**: The work MUST be delivered as grouped backend/frontend/database changes and deployed together only after full verification and explicit release authorization.

## Security, permissions and governance

- Roles and permissions: `src/domain/policy.mjs` and the approved governance documents are authoritative. Use least privilege and deny by default.
- Approval boundary: the President retains reserved approval authority. Do not alter institutional authority or delegate President-only actions to another role.
- Sensitive data and secrets: Neon Auth JWTs are sent only as Bearer headers; database URLs, OAuth tokens, API keys and provider credentials remain server-side.
- Audit evidence: record actor, action, target entity and relevant state transition for sensitive mutations. Never store raw credentials in audit metadata.
- Stop / rollback behavior: backend routes can be disabled/reverted; migrations must be backward-compatible with the currently deployed dashboard during rollout; no automatic production data deletion.

## Data and integrations

- Backend: existing Node.js 20+ ES-module API in `src/server.mjs`.
- Persistence: existing Neon PostgreSQL project and migrations.
- Auth: Neon Auth plus server-side JWT verification and DB-derived application role.
- Existing persistence to inspect/reuse: `organizational_units`, `agents`, `opportunities`, `decisions`, `missions`, `staffing_requests`, `budget_ledger`, `reports`, `audit_events`, `system_settings`, wallet and finance tables, `app_user_roles`.
- Potential schema gaps to verify against the archive and migrations: skills, companies, integration providers/connections, OAuth attempts, tool catalog/grants/permissions, and any other screen-specific entities.
- The source frontend is packaged in `chapeau-command-center.zip`; its exact forms, types, route components and expected API shapes are the source of truth for the screen inventory.

## Edge cases and failure modes

- Authenticated user has no role, is suspended, or loses role while the dashboard is open.
- Backend or Neon is unavailable; one module fails while other screens remain usable.
- Duplicate form submission, timeout after a mutation, stale records or conflicting updates.
- Invalid foreign keys, unsupported enum values, missing required fields or malformed JSON.
- Attempt to bypass UI restrictions through direct HTTP requests.
- Missing provider credentials, revoked OAuth token, unsupported MCP endpoint or external provider timeout.
- A migration is applied while the currently deployed dashboard is still running.
- Financial values span multiple currencies and cannot be summed without an approved exchange rate.

## Success criteria

- **SC-001**: 100% of existing navigation destinations have a verified real-data API contract and working UI read state.
- **SC-002**: Every existing form/action in the archive is connected to a tested backend mutation or is explicitly blocked by a named external prerequisite.
- **SC-003**: Every successful business-data mutation persists in Neon and is visible after reload.
- **SC-004**: Direct API tests prove all unauthorized role/action combinations are rejected.
- **SC-005**: No fabricated metrics, demo fallbacks, fake integration statuses or placeholder success states remain in production.
- **SC-006**: No backend/provider secret is present in frontend build artifacts.
- **SC-007**: Backend tests, dashboard typecheck, API-client tests and production build pass before release.
- **SC-008**: Backend and dashboard production deployments are both healthy on the same verified integration batch.

## Assumptions and unresolved questions

- The current navigation list in `dashboard-integration/overrides/src/components/Layout.tsx` defines the minimum screen set; the archive inspection may add subviews and forms.
- Existing database tables should be reused; new tables are introduced only where the inspected frontend requires durable data and no current model exists.
- External OAuth/MCP provider activation depends on provider-specific credentials and configuration; absence must be represented honestly, never simulated.
- Production data and governance rules must remain intact throughout implementation.
