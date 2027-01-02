# Tasks: Audit and repair the existing orchestration runtime

**Prerequisites**: Draft spec and plan recorded; implementation tasks remain gated on the unresolved decomposition decision.

## Phase 1 — Evidence and baseline

- [x] T001 Confirm the main-branch baseline and existing Spec Kit constitution/templates.
- [x] T002 Trace agent selection, mission assignment, work-item creation and worker claim.
- [x] T003 Confirm existing schema supports parent/child work items; inspect callers and constraints before relying on it.
- [ ] T004 Enumerate every caller and SQL transition touching `orchestration_runs`, `orchestration_work_items`, and `mission_agents` — exact paths: `src/**`, `test/**`, `migrations/**` — verification: documented call graph and state-transition table.
- [ ] T005 Establish current test baseline — exact paths: `test/orchestration.test.mjs`, `test/mission-worker-service.test.mjs` — verification: targeted tests and full `npm test` output.

## Phase 2 — Resolve behavior before implementation

- [ ] T006 Identify the existing source/owner for mission decomposition — exact paths: current mission composer, Prime Minister workflow, mission APIs and orchestration callers — verification: one documented source and contract, or an explicit decision to keep one active lead until decomposition exists.
- [ ] T007 Confirm whether selected non-lead agents are intended to be active contributors or reserve/standby — exact paths: `src/application/orchestration-service.mjs`, command-center API and UI — verification: assignment semantics match displayed status.
- [ ] T008 Confirm completion semantics for required/optional work items — exact paths: lifecycle/domain/repository code — verification: state-transition matrix approved.

## Phase 3 — Regression tests first (blocked by T006–T008)

- [ ] T009 [US1] Add regression tests for multiple selected agents and truthful assignments — `test/orchestration.test.mjs` — verification: tests fail against current behavior and pass after fix.
- [ ] T010 [US2] Add worker contention tests for same and independent work items — `test/mission-worker-service.test.mjs` plus DB integration harness if available — verification: no duplicate claim; independent work can proceed concurrently.
- [ ] T011 [US3] Add aggregation tests for queued, running, succeeded, blocked and failed child work — existing lifecycle test files — verification: terminal states reflect all required work.

## Phase 4 — Minimal repair in existing components (blocked by Phase 3)

- [ ] T012 [US1] Align persisted work items with actual agent assignment — `src/application/orchestration-service.mjs` — verification: no contributor is represented as executing without an actionable item.
- [ ] T013 [US2] Remove unnecessary global worker serialization only after lock/lease/idempotency tests pass — `src/application/mission-worker-service.mjs` — verification: parallel independent claims without duplicate paid dispatch.
- [ ] T014 [US3] Aggregate work-item results before run/mission finalization — `src/application/mission-worker-service.mjs` and existing domain helpers — verification: one successful child cannot finalize an incomplete run.
- [x] T015 Preserve audit, failure, cancellation and reconciliation behavior — stale worker finalization now checks locked mission/run/work-item state and lease owner; CI regression covers late provider response after cancellation.\n- [x] T021 Standardize worker claim and expired-lease lock order to mission → run → work item — `src/application/mission-worker-service.mjs` — verification: regression tests assert mission → run → work-item locks for claim and mission → expired run → work items for expiry. CI passed at `3ec7e80e3542f32970b1ccc24abac4730d6931c4` (build, syntax check, and full `npm test`).

## Phase 5 — Final verification

- [ ] T016 Run `node --test test/orchestration.test.mjs test/mission-worker-service.test.mjs`.
- [ ] T017 Run `npm run check`.
- [ ] T018 Run `npm test`.
- [ ] T019 Update existing documentation and record exact CI head/results.
- [ ] T020 Submit a reviewable PR; do not merge or deploy without explicit approval.

## Evidence limitations\n\n- The repository has no PostgreSQL concurrency/integration test harness in the current test scripts. The new tests verify SQL lock acquisition order with the existing injectable database boundary; they do not prove live PostgreSQL deadlock behavior. Keep global worker serialization in place until a real database-level contention test is available.\n- Provider execution timeouts are bounded at 120 seconds for standard adapters and OpenAI, 12 seconds for the custom adapter; the mission lease is 180 seconds.\n\n## Dependencies and completion

- T004–T005 establish complete evidence and baseline.
- T006–T008 are decision gates; T009–T011 depend on them.
- T012–T015 depend on regression tests.
- T016–T019 depend on implementation.
- No migration is planned. A migration requires new evidence, a revised plan, and review.
- No new layer, service, dependency, queue, or task table is authorized.
- No merge, deployment, production migration, or paid API call is authorized.
