# Tasks: AI consumption management assistant

**Prerequisites**: reviewed [spec.md](./spec.md) and [plan.md](./plan.md).

Task format: `- [ ] T001 [P?] [US?] Description — exact file path — verification`

## Phase 1 — Architecture audit

- [ ] T001 [P1] Inventory Tarifs navigation, routes, API consumers and page dependencies — dashboard overrides — route and reference inventory.
- [ ] T002 [P1] Trace every global/agent/mission cap validator and runtime rejection path — `src/ai/*`, `src/server.mjs`, migrations — exhaustive search and tests.
- [ ] T003 [P1] Trace usage ledger, pricing catalog, reservation/idempotency and reconciliation dependencies — `src/ai/*`, `migrations/012*`, `migrations/014*`, `migrations/015*` — dependency map.
- [ ] T004 [P1] Trace run/work-item/mission state transitions, worker leases and notification delivery — `src/application/mission-worker-service.mjs`, repositories and dashboard — lifecycle map.
- [ ] T005 [P1] Run baseline backend tests, syntax checks and dashboard build — repository scripts — record baseline.

## Phase 2 — Remove ceilings, preserve accounting (US1)

- [ ] T006 [US1] Add regression tests proving global, agent and mission spend ceilings do not reject authorized inference — AI runtime tests — tests fail before fix.
- [ ] T007 [US1] Decouple price validation and actual cost settlement from budget-cap enforcement — `src/ai/budget-admin.mjs`, `src/ai/usage-governor.mjs` — accounting tests pass.
- [ ] T008 [US1] Retire cap-only API routes and dashboard navigation/page — `src/server.mjs`, dashboard overrides — route/UI tests pass.
- [ ] T009 [US1] Add compatibility migration only if required; retain all usage, reservation, pricing and audit history — `migrations/*` — isolated DB validation.
- [ ] T010 [US1] Update prior central usage gateway spec/docs to distinguish usage accounting from removed spend ceilings — `specs/004-central-ai-usage-gateway/*`, docs — Spec Kit consistency check.

## Phase 3 — Detect anomalies (US2)

- [ ] T011 [US2] Define deterministic anomaly evidence and confidence rules from existing usage/progress signals — domain/application modules — unit tests for normal/pathological traces.
- [ ] T012 [US2] Persist findings using existing repository/audit conventions — migration/repository only if needed — idempotency and retention tests.
- [ ] T013 [US2] Add read-only consumption/anomaly view replacing Tarifs — dashboard overrides — responsive build and UI tests.

## Phase 4 — Targeted intervention (US3, US4, US5)

- [ ] T014 [US3] Define assistant-owned pause state/reason without overwriting manual or provider blocks — mission domain/state model — transition tests.
- [ ] T015 [US3] Implement transactional targeted pause with worker-dispatch race protection — existing mission application service — concurrency tests.
- [ ] T016 [US4] Persist intervention explanation and notify through existing inbox/notification mechanism — existing notification service — delivery-failure tests.
- [ ] T017 [US5] Add explicit scoped resume authorization and audit record — existing HTTP/application patterns — authorization and state-transition tests.
- [ ] T018 [US5] Prove no startup, lease recovery, scheduler or worker path auto-resumes assistant-paused work — worker/recovery tests — negative regression tests.

## Phase 5 — Final verification

- [ ] T019 Verify external actions remain separately permission-gated — authorization tests — no new capability granted.
- [ ] T020 Run all backend tests, syntax checks and dashboard build — CI — green evidence.
- [ ] T021 Review migration safety, docs, API compatibility and residual risks — Spec Kit artifacts — final review notes.
- [ ] T022 Keep production migrations, deployment and PR merge pending separate explicit approval — operations — no production mutation.

## Dependencies and completion

T001–T005 precede implementation. T006–T010 establish uncapped but fully accounted usage. T011–T013 establish observable anomaly findings. T014–T018 depend on the audited state machine and notification path. T019–T022 are final gates. The unresolved paid-model permission toggle remains separate and must not be silently deleted or moved as part of cap removal.
