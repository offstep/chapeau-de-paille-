# Implementation Plan: Audit and repair the existing orchestration runtime

**Branch**: `audit/029-existing-orchestration-runtime`  
**Spec**: [spec.md](./spec.md)

## Summary

The audit has identified two concrete runtime mismatches: routing records up to three selected agents but persists one executable work item; and the worker globally serializes all commanded missions. The worker also finalizes a run and mission after that single work item. The repair should make the existing run/work-item model truthful and safely concurrent without introducing a parallel orchestration layer.

This is a staged plan. Implementation remains gated on resolving how distinct subtasks are produced.

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules
- Persistence: PostgreSQL through the existing Neon client
- HTTP layer: `src/server.mjs`
- Tests: Node.js built-in test runner (`node --test`)
- Existing modules:
  - `src/domain/orchestration.mjs`
  - `src/application/orchestration-service.mjs`
  - `src/application/mission-worker-service.mjs`
  - `src/ai/idempotency.mjs`
  - `src/ai/openai-runtime.mjs`
  - `src/ai/connected-provider-runtime.mjs`
- Existing tables:
  - `orchestration_runs`
  - `orchestration_work_items`
  - `mission_agents`
  - `missions`
  - `audit_events`

## Constitution and governance gate

- [x] Scope preserves the President's authority and existing approval gates.
- [x] No secrets or privileged credentials added.
- [x] Audit and emergency-stop implications are in scope.
- [x] Billable inference idempotency and reconciliation are explicit invariants.
- [ ] Implementation authority and decomposition policy confirmed.
- [ ] Any migration need proven and separately reviewed.
- [ ] No merge/deployment/production mutation without explicit approval.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Why are selected agents not all executing? | Routing selects up to three; inserts one work item for the lead. | Confirmed defect/mismatch. | `orchestration-service.mjs` creates only one work item. |
| Why do unrelated missions block one another? | Worker advisory lock plus `NOT EXISTS` any running commanded run. | Confirmed global serialization. | Existing lease and `SKIP LOCKED` mechanisms are present but not exercised for parallel items. |
| Can schema represent a hierarchy? | Existing `parent_work_item_id` self-reference. | Likely yes; verify callers and constraints. | Avoid a new table or task subsystem. |
| Can multiple work items safely finish? | Worker marks whole run and mission succeeded on one item. | Not currently safe. | Requires aggregation across required work-item states. |
| How should distinct subtasks be created? | No decomposition component visible in current routing service. | Unresolved; do not duplicate objective text. | Need an approved existing owner/contract before implementation. |

## Architecture and data model

Keep the current flow:

`mission → routeApprovedMission → orchestration_run → orchestration_work_items → processNextMissionRun → existing provider runtime → persisted result/audit`

Changes should be confined to the existing modules:
- Domain: preserve capability ranking; add only deterministic helpers needed for explicit work allocation or aggregation.
- Application routing: persist work only for a real decomposition/approved task list; make assignment records match executable work.
- Worker: claim a single eligible work item using existing transaction/lease/idempotency protections; do not globally block unrelated work.
- Completion: aggregate child/work-item state before finalizing the run and mission.
- Tests: add deterministic regression tests and database-backed concurrency tests where available.

No new queue, scheduler, orchestration service, task table, agent abstraction, or provider layer is proposed.

## API / contracts

No API contract change is planned. Existing routing and worker response shapes should remain compatible. If the existing API exposes assigned agents or run status, ensure those values match persisted work-item state.

## Files affected

Expected, subject to the audit:
- `src/domain/orchestration.mjs` — allocation/aggregation helpers only if required.
- `src/application/orchestration-service.mjs` — align team assignment and work-item persistence.
- `src/application/mission-worker-service.mjs` — safe independent claims and state aggregation.
- `test/orchestration.test.mjs` — routing/decomposition regression coverage.
- `test/mission-worker-service.test.mjs` — claim, concurrency and aggregation coverage.
- Existing migration only if compatibility evidence requires it; no new migration currently planned.
- Existing operational docs — document worker concurrency and recovery behavior.

## Testing and verification

Before implementation:
- Inspect every caller of `routeApprovedMission` and `processNextMissionRun`.
- Inspect the full work-item lifecycle and all SQL state transitions.
- Verify deployed schema matches migrations 011 and 028–029; do not run production queries/migrations without authorization.
- Identify whether the test suite has a real PostgreSQL integration harness.

For implementation:
- Add tests first for multi-agent assignment, no fabricated duplicate work, concurrent claim safety, and aggregation.
- Run targeted tests:
  - `node --test test/orchestration.test.mjs test/mission-worker-service.test.mjs`
- Run full verification:
  - `npm run check`
  - `npm test`

## Rollout, migration and rollback

- Prefer no migration.
- Do not change production data or deploy.
- Keep the current worker endpoint and auth token contract.
- Preserve existing idempotency keys and reconciliation behavior.
- If a migration is later proven necessary, provide a separately reviewed forward/rollback plan and wait for explicit approval.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Parallel claims cause duplicate paid calls | Financial loss | Existing idempotency keys, row locks, durable leases, regression tests |
| A run completes before all work is done | False success | Aggregate required work-item states |
| Duplicate full mission prompt assigned to several agents | Wasted cost / conflicting output | Require distinct subtasks; otherwise report one lead and standby agents |
| Agent status changes after routing | Stale assignment | Revalidate at claim and record blocked reason |
| Lease recovery re-dispatches ambiguous request | Duplicate billing | Preserve current fail-closed reconciliation behavior |

## Risks / unresolved decisions

The two unresolved questions in the specification block multi-agent dispatch implementation. The audit can continue by tracing callers, schema, and state transitions, but no task decomposition behavior should be invented.
