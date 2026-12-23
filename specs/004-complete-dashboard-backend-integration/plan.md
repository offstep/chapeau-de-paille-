# Implementation Plan: Complete Dashboard ↔ Backend Integration

**Branch**: `feat/dashboard-backend-speckit`  
**Spec**: [spec.md](./spec.md)

## Summary

Connect every existing Chapeau de Paille dashboard screen to the current Node API and Neon persistence. Preserve the supplied frontend design. First inspect the full archive and map its pages, types, forms and interactions; then deliver the work in coherent vertical slices with tests for each API and UI workflow.

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules; React + TypeScript frontend archive.
- Existing persistence: Neon PostgreSQL with migrations `001`–`005`.
- HTTP layer: Node.js server in `src/server.mjs`.
- Tests: Node.js built-in test runner; dashboard TypeScript/API contract tests and static build via `deploy-dashboard.sh`.
- Existing architecture: `src/domain`, `src/application`, `src/http`, `src/infrastructure`, `src/repositories`.
- Frontend integration: `chapeau-command-center.zip` plus `dashboard-integration/overrides`; `deploy-dashboard.sh` applies overrides to the archive.
- External dependencies: avoid new dependencies unless the inspected archive or provider protocol requires one.

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`.
- [ ] Permissions and approval boundaries documented for every new route.
- [ ] No secrets or privileged credentials added to source control.
- [ ] Audit and emergency-stop implications addressed.
- [ ] Financial / irreversible actions have explicit approval and idempotency controls.
- [ ] No production deployment or data mutation before full checks and explicit release approval.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Frontend screen inventory | `Layout.tsx` names 10 navigation destinations; original archive contains full page implementation | Inspect archive before UI changes and record every page, form and action | Avoid replacing or overlooking existing UI |
| Persistence | Live Neon schema inventory confirms units, agents, opportunities, decisions, missions, staffing, reports, audit, settings, wallet, finance and user-role tables. No public skills, companies or integration-connection tables are present. | Reuse confirmed tables; design migrations only for skills, companies and integration data if the archive contract requires them. | Avoid duplicate entities and unnecessary schema |
| Authorization | `src/domain/policy.mjs` is server-side authority | Add explicit action grants only where already consistent with approved governance; any policy expansion is separately flagged for presidential approval | UI visibility cannot grant authority |
| Integrations | Existing frontend service describes OAuth, API key, MCP, tools and grants, but backend route support is absent | Build a provider-neutral, server-side integration contract only after inspecting exact UI and provider requirements; no fake connection states | Keep credentials secure and functionality honest |
| Release | User requires grouped deployments | Build and test all coherent slices, then deploy backend and dashboard together | Avoid exhausting deployment quota |

## Architecture and data model

1. **Archive reconnaissance**
   - ZIP directory inventory confirms the complete source includes pages for Organisation, Agents, Missions, Skills, Activity, Companies, Settings, Overview, Finance, Reports and an integrations submodule (Connections, Catalog, Permissions, ConnectDialog, Tools).
   - The archive's full component/type/form source still needs line-by-line inspection before finalizing every payload shape.
   - The current override API client already declares endpoint families for these screens. A screen-to-endpoint matrix is recorded in `screen-map.md`.
2. **Backend foundation**
   - Reuse existing repositories and database helpers.
   - Add request validation and stable response contracts.
   - Add audit helper use to every sensitive mutation.
   - Keep auth and role lookup centralized.
3. **Operational modules**
   - Organisation and user/role administration.
   - Agents and skills.
   - Missions, staffing and opportunities.
   - Companies if required by the archive and not represented in current schema.
4. **Governance and reporting**
   - Decisions, wallet, revenues, AI usage, briefings, reports and activity.
   - Preserve presidential approval boundaries and currency separation.
5. **Integrations**
   - Catalog, connections, provider configuration, OAuth attempts, MCP/tools and grants.
   - Encrypt or use a managed secret store for provider credentials; never store plaintext secrets in general JSON metadata.
   - Do not claim a provider is connected until a real provider test/handshake succeeds.
6. **Frontend**
   - Re-enable all actual pages and bind their existing components to the typed HTTP client.
   - Add consistent loading, empty, validation, forbidden, unavailable and retry states.
   - Ensure mutations invalidate/refetch relevant resources and only show success after server confirmation.

## API / contracts

The current API-client route matrix and live backend coverage are recorded in `screen-map.md`. Final request/response definitions must be verified against the archive's TypeScript contracts before implementing each page.

Create a route matrix after archive inspection. At minimum, assess these resource families:

- `/api/organisation/units`, `/api/organisation/roles`, `/api/users` and guarded role assignment.
- `/api/agents`, `/api/skills`.
- `/api/missions`, `/api/staffing-requests`, `/api/opportunities`.
- `/api/decisions`, `/api/briefings/daily`.
- `/api/wallet`, wallet requests, `/api/finance/overview`, revenue and AI usage.
- `/api/events`, `/api/companies`, `/api/reports`, `/api/settings`.
- `/api/integrations/catalog`, connections, OAuth attempts, tools, permissions and grants.

These are candidate contracts, not permission to invent route shapes. Final method/path/request/response definitions must match the archive and be backed by tests.

## Files affected

- `chapeau-command-center.zip` — inspect only; preserve original archive unless an explicit source update is required.
- `dashboard-integration/overrides/src/**` — complete route mounting, API client, screen bindings and UI states.
- `src/server.mjs` — route registration and HTTP validation.
- `src/domain/**` — deterministic validation and policy rules, without changing reserved authority.
- `src/application/**` — use cases/orchestration where needed.
- `src/repositories/**` — Neon persistence and transaction boundaries.
- `migrations/**` — only confirmed schema gaps, with versioned migration.
- `test/**` and frontend contract tests — regression and acceptance coverage.
- `docs/api.md`, `docs/database.md`, `docs/architecture.md` — update contracts and operations.

## Testing and verification

- [ ] Archive inventory and screen-to-endpoint matrix reviewed.
- [ ] Unit tests for new validation and permission rules.
- [ ] Repository tests for persistence, constraints, transactions and idempotency.
- [ ] HTTP tests for success, invalid payload, 401, 403, 404, conflict, timeout and audit effects.
- [ ] Frontend API contract tests for each service method and response mapping.
- [ ] Dashboard typecheck and production build.
- [ ] Full `npm run check` and `npm test`.
- [ ] Static scan of built frontend for server-only secrets.
- [ ] Production smoke tests for each screen and representative authorized/unauthorized role.

## Rollout, migration and rollback

- Keep additive schema changes backward-compatible with the currently deployed dashboard.
- Apply migrations only after backup/inspection and a reviewed migration plan; no destructive migrations in this feature.
- Deploy backend first only if the old dashboard remains compatible, then deploy dashboard from the same verified batch.
- Verify production health, auth, all screen reads and representative writes.
- If any module fails, revert the dashboard and/or backend deployment; do not delete persisted records to roll back code.
- No deployment until explicit release authorization.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Archive contains more pages/actions than navigation shows | Incomplete integration | Inventory all source files and routes before implementation |
| New API routes accidentally expand role powers | Governance breach | Test against existing policy; require separate approval for policy changes |
| Provider secrets stored in plaintext | Credential compromise | Server-only secret manager/encryption; redact logs and responses |
| Migration breaks currently deployed frontend | Production outage | Additive compatible migrations and staged rollout |
| Large scope creates partial/fake modules | Misleading dashboard | Vertical slices, acceptance evidence, no fake fallback |
| Deployment quota exhausted by small releases | Delivery delay | Group all verified work into coordinated deployments |

