# Architecture audit — Spec Kit 037

**Audited against**: `main` at `56b093672a5211e67ab4f476d5b687764920f889` (2027-01-02)  
**Status**: Initial code-path audit; runtime/database baseline tests not yet run.

## Confirmed findings

### 1. The spend ceilings are still present in the active SQL path

- `migrations/021_remove_global_ai_spend_ceiling.sql` removes only the global monetary comparison.
- The same function still checks `ai_usage_agent_budgets.enabled`, the agent model allowlist, and the per-agent monthly limit.
- It also reads `missions.budget_limit` and rejects a reservation when the mission's accumulated reservations/settlements exceed that amount.
- `test/mission-budget-migration.test.mjs` currently asserts that the mission ceiling remains enforced. This test must be replaced with a regression test proving no mission cap blocks execution.
- `migrations/012_ai_usage_accounting.sql` is the original coupled implementation: identity/access checks, global/agent caps, reservations and usage settlement share one SQL function.

**Consequence**: changing only the dashboard or setting the global limit to zero does not meet the user's requirement. The reservation function and mission budget enforcement must be decoupled from the usage ledger.

### 2. The OpenAI runtime calls the coupled reservation function

- `src/ai/openai-runtime.mjs` calls `public.reserve_ai_usage(...)` before dispatch.
- It classifies budget/disabled/model-allowlist errors as quota/policy denials.
- It settles authoritative input/output tokens and actual cost through `settle_ai_usage_reservation`.
- It releases definitive provider rejections and preserves ambiguous outcomes for reconciliation.
- `src/ai/idempotency.mjs` and migration 015/029 maintain durable per-agent request idempotency independently from provider reservation.

**Consequence**: preserve idempotency, settlement, release and ambiguous reconciliation; replace only the cap enforcement in the reservation function. Do not remove the ledger or blindly drop reservation tables.

### 3. Connected-provider pricing is a separate switch from spend caps

- `dashboard-integration/overrides/src/pages/ApiPricing.tsx` controls `GET/PUT /api/admin/api-pricing`.
- `migrations/027_api_pricing_toggle.sql` stores `api_pricing_settings.enabled`.
- `src/ai/connected-provider-runtime.mjs` uses this flag to decide whether to estimate and record connected-provider cost. When disabled, it can still execute a provider call but sets cost to `null` and does not require a configured price.
- This switch is not a global monetary ceiling. It currently determines whether connected-provider pricing/accounting is active.
- The UI navigation is wired through `dashboard-integration/overrides/src/App.tsx` route `tarification-api` and `Layout.tsx` NAV entry `Tarification API`.

**Consequence**: removing the page must not accidentally disable cost tracking. The product decision is whether pricing/accounting becomes always-on with explicit missing-price behavior, or whether this toggle is retained elsewhere as a pricing-measurement setting. It must not be represented as a spend cap.

### 4. Existing mission worker is the right execution owner, but it has no assistant pause state

- `src/application/mission-worker-service.mjs` owns queued work-item claims, a transaction advisory lock, row locks with `SKIP LOCKED`, worker leases, provider dispatch, output persistence and audit events.
- Expired running leases are currently changed to `blocked`; the worker does not auto-retry ambiguous paid calls.
- The claim query selects only queued runs/work items and missions in `in_progress`.
- Successful output and actual run cost are saved; provider ambiguity is surfaced as a blocked run/work item.
- There is no distinct assistant-owned pause reason/state in this worker path today.

**Consequence**: extend the existing run/work-item state machine with an explicit assistant pause marker/reason and dispatch guard. Do not reuse generic `blocked` in a way that could overwrite provider reconciliation or manual blocks.

### 5. Existing dashboard notifications are not yet a durable notification system

- `dashboard-integration/overrides/src/components/Layout.tsx` builds its bell alerts from the current decisions resource only.
- Toasts are in-memory UI state. No durable notification repository/route is evidenced in the inspected layout.
- The audit trail is already written through `audit_events` by the mission worker and President actions.

**Consequence**: investigate whether another existing notification mechanism exists before adding tables. At minimum, the intervention itself and its explanation must be durable and surfaced through the existing activity/audit UI; do not assume the current bell can deliver persisted notifications.

## Initial affected-file inventory

| Area | Existing path | Required direction |
|---|---|---|
| Spend cap SQL | `migrations/021_remove_global_ai_spend_ceiling.sql` | Replace agent/mission ceiling checks; preserve identity/access checks and accounting |
| Original reservation schema | `migrations/012_ai_usage_accounting.sql` | Keep historical schema/data; use a forward migration |
| OpenAI dispatch | `src/ai/openai-runtime.mjs` | Keep idempotency and accounting; update reservation error handling |
| Budget validators | `src/ai/budget-admin.mjs` | Retire cap validation; separate model/agent authorization if still required |
| Budget routes | `src/server.mjs` | Retire cap CRUD routes, retain identity/reconciliation routes |
| Pricing toggle route | `src/server.mjs` | Separate from spend caps; decide always-on accounting semantics |
| Tarifs page | `dashboard-integration/overrides/src/pages/ApiPricing.tsx` | Replace with consumption manager only after pricing behavior is resolved |
| Navigation | `dashboard-integration/overrides/src/App.tsx`, `components/Layout.tsx` | Remove old Tarifs route/entry |
| Mission state | `src/application/mission-worker-service.mjs`, orchestration migrations | Add assistant-owned pause without overriding manual/provider blocks |
| Existing regression | `test/mission-budget-migration.test.mjs` | Invert mission-cap expectation |
| Cost precision | `migrations/023_mission_run_cost_precision.sql` | Preserve six-decimal cost precision |

## Decisions required before deleting the pricing switch

The current Tarification API switch controls whether connected-provider calls are cost-estimated and recorded, not whether the user may spend up to a monetary ceiling. Since the requested assistant must monitor real consumption, the final implementation must not leave this accounting silently disabled. Decide whether to:
1. make pricing/accounting always-on and block only when a verified model price is missing; or
2. keep a separate President-controlled pricing-measurement setting under provider/accounting settings, outside the removed Tarifs tab.

The older global/agent `enabled` flags and model allowlist also serve as inference authorization gates. They must not be casually deleted with monetary ceilings; their replacement authorization contract needs a separate audit.

## Not yet verified

- Full repository-wide references to `budget_limit`, budget endpoints and `ai_usage_agent_budgets`.
- Exact mission creation/update API handling of `missions.budget_limit`.
- Whether any durable notification/inbox service exists outside the dashboard layout.
- Complete test suite, dashboard build and CI baseline.
- Production schema state and whether migrations 021–029 are applied in production.
