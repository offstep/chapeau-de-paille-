# Dashboard screen-to-backend matrix

**Source branch**: `feat/dashboard-backend-speckit`  
**Frontend archive**: `chapeau-command-center.zip`  
**Integration override**: `dashboard-integration/overrides/src/services/http.ts`

This matrix combines the navigation in the current Layout override, the source-file inventory in the ZIP central directory, the declared HTTP client methods, and the live route handlers in `src/server.mjs`. Payload and component contracts still require full source inspection before implementation.

## Screens and API coverage

| Screen / source | Existing frontend API contract | Backend route status |
|---|---|---|
| Vue d'ensemble — `pages/Overview.tsx` | system status, decisions, finance | `/health`, `/api/me`, `/api/decisions`, `/api/finance/overview` exist |
| Organisation — `pages/Organisation.tsx` | `GET /api/organisation/roles` | Implemented (Neon roles + units) |
| Agents — `pages/Agents.tsx` | `GET /api/agents`, `PUT /api/agents/:id` | GET implemented; PUT pending governed mutation contract |
| Missions — `pages/Missions.tsx` | `GET /api/missions`, `PUT /api/missions/:id` | GET implemented; PUT pending governed state-transition contract |
| Skills — `pages/Skills.tsx` | `GET /api/skills`, `PUT /api/skills/:id` | Routes implemented; migration `006_dashboard_modules.sql` adds persistence; PUT restricted to President/Admin |
| Integrations — `pages/integrations/index.tsx` | catalog, connections, tools, permissions, grants, OAuth, API key, MCP, custom connection, tests, refresh, configure, revoke, disconnect | Read routes implemented for catalog/connections/tools/permissions/grants; migration adds registry tables. External OAuth/API-key/MCP lifecycle remains unimplemented until provider credentials and secret vault are configured |
| Activity — `pages/Activity.tsx` | `GET /api/events` | Implemented (latest 200 audit events) |
| Companies — `pages/Companies.tsx` | `GET /api/companies` | Route implemented; migration `006_dashboard_modules.sql` adds persistence |
| Reports — `pages/Reports.tsx` | `GET /api/finance/overview` through `reports.finance`; `GET /api/reports` | Finance route exists; report listing API implemented |
| Settings — `pages/Settings.tsx` | Theme/session settings in current source override; full archive contract to verify | Auth session and theme are frontend-managed; persisted settings API not declared by current override client |

## Existing backend routes that must be surfaced in the UI where their workflows exist

- `GET /api/wallet`
- `POST /api/wallet/requests`
- `POST /api/wallet/requests/:id/approve`
- `POST /api/wallet/requests/:id/reject`
- `POST /api/wallet/requests/:id/execute`
- `POST /api/opportunities`
- `POST /api/briefings/daily`
- `POST /api/ai-usage`
- `POST /api/revenues`
- `POST /api/revenues/:id/confirm`
- `GET /api/users` and `PUT /api/users/:id/role`

## Confirmed live Neon schema inventory

The live `public` schema includes: `agents`, `ai_usage_events`, `app_user_roles`, `app_users`, `audit_events`, `budget_ledger`, `decisions`, `missions`, `opportunities`, `organizational_units`, `reports`, `revenue_entries`, `staffing_requests`, `system_settings`, `wallet_accounts`, `wallet_funding_requests`, `wallet_payment_methods`, and `wallet_transactions`; `wallet_balances` is a view.

Migration `006_dashboard_modules.sql` now defines `skills`, `companies`, `integration_providers`, `integration_connections`, `integration_tools`, `integration_permissions` and `integration_grants`. It has been committed but could not be applied to Neon because the connected Neon credentials returned HTTP 401. Provider secrets are intentionally not stored in these tables.

## Required next steps

1. Restore Neon connector authentication and apply migration `006_dashboard_modules.sql`.
2. Add and configure provider-specific OAuth/API-key/MCP secret handling before enabling external connection actions.
3. Add mutation forms for company and integration management where the archive contract requires them.
