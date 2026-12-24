# Tasks: Central AI usage gateway

**Prerequisites**: reviewed [spec.md](./spec.md) and [plan.md](./plan.md).

## Phase 1 — Foundation
- [x] T001 Confirm mainline auth, database and test conventions.
- [x] T002 Add server-side pricing and model validation.

## Phase 2 — Agent inference (US1)
- [x] T003 Resolve authenticated actor to active agent identity.
- [x] T004 Add OpenAI Responses runtime with server-side key and `store:false`.
- [x] T005 Add request limits and normalized usage response.

## Phase 3 — Budgets (US2)
- [x] T006 Add global/per-agent budget and reservation migration.
- [x] T007 Reserve before inference and settle actual token cost.
- [x] T008 Release definitive failures and preserve ambiguous reservations for reconciliation.

## Phase 4 — Presidential governance (US3)
- [x] T009 Add President-only budget and identity endpoints.
- [x] T010 Add President AI budget dashboard.
- [x] T011 Record administrative audit events.

## Phase 5 — Production hardening
- [x] T016 Bound provider calls with an explicit timeout; retain reservations for transport errors, timeouts, 408/5xx responses and unreadable successful responses.
- [x] T017 Commit budget/identity mutations and their audit events in one database transaction.
- [x] T018 Add a President-only read-only queue for stale reservations and evidence-backed settle/release operations; lock rows and persist audit evidence atomically.
- [x] T019 Require per-agent Idempotency-Key headers, hash request parameters, persist claim before provider dispatch, replay completed responses, reject payload/key mismatch, and block processing/ambiguous re-dispatch.
- [x] T025 Add migration 015 for durable idempotency state and automated runtime replay/mismatch tests.

## Phase 6 — Verification and rollout
- [x] T012 Run backend tests and build CI on PR head.
- [x] T020 Re-run full CI after reconciliation changes and inspect all job results (74 tests, syntax checks and dashboard build passed).
- [x] T021 Apply migration 014 to isolated Neon branch `ai-usage-governor-validation`; verify four columns, two constraints and two indexes.
- [x] T022 Exercise settlement and release SQL functions on isolated Neon with synthetic reservations; verify final states and restore all test counters/rows.
- [x] T023 Add API integration tests for President listing, settlement, release, duplicate resolution and rollback when audit persistence fails.
- [x] T024 Validate real PostgreSQL concurrent idempotency claims and reservation settlement/release under competing sessions; verify unique-key winner/loser behavior, rollback recovery, single ledger event and duplicate-resolution rejection.
- [x] T026 Add President-only stale inference inventory and crash recovery using FOR UPDATE SKIP LOCKED; no-reservation claims fail closed, reserved claims quarantine as ambiguous, and audit failure rolls back.
- [x] T013 Validate migration on isolated Neon branch `ai-usage-governor-validation`: identity/budget tables and reserve/settle/release functions are present; global and agent budgets remain disabled; no reservation is open. Existing 600 micro-USD usage/spend is isolated test evidence, not production usage.
- [ ] T014 Configure production secret/pricing and perform approved live smoke test.
- [ ] T015 Obtain review before merge; do not merge automatically.

## Completion notes
Production-hardening, durable per-agent idempotency, and President-only crash recovery are implemented on the PR branch. Migration 015 was applied and schema-verified on isolated Neon child branch `ai-idempotency-concurrency-validation`; the reservation foreign key is RESTRICT and the recovery queue has a partial index on `(status, updated_at, id)`. Competing PostgreSQL sessions verified one winner for duplicate `(agent,key)` claims, a waiting contender succeeding after the first claimant transaction rolled back, and two SKIP LOCKED recovery workers claiming distinct stale rows. Synthetic rows were removed after verification. The recovery API suite passed **84/84 tests** with syntax checks and dashboard build on commit `402aec4`; a subsequent migration-index-only commit is undergoing final CI. Production migration, provider credentials, pricing activation, live provider calls and deployment remain unperformed.


## Phase 7 — Spec Kit convergence with current main (PR #9)
- [ ] T027 Rebase/merge the current mainline changes into this feature without removing Command Center, orchestration, integration-runtime, or signup fixes.
- [ ] T028 Reconcile the shared HTTP server and auth implementation; preserve Neon Auth role resolution while adding service-credential auth and OpenAI inference.
- [x] T029a Resolve migration filename collisions: main owns migrations 006–011; move gateway migrations to 012–015 and update the feature plan, task references and operator documentation.
- [ ] T029b Validate migration dependency order and apply migrations 012–015 only on an isolated Neon branch.
- [ ] T030 Merge CI requirements so backend tests, dashboard build, syntax checks, and database-backed tests remain covered on PR branches.
- [ ] T031 Merge city dashboard changes without regressing the current mainline finance, auth, diagnostics, and dashboard behavior.
- [ ] T032 Reconcile package scripts and all test suites; run the complete test suite and dashboard build on the reconciled commit.
- [ ] T033 Run Spec Kit analyze and converge against the current mainline plus feature artifacts; record remaining operational work without marking production setup complete.
- [ ] T034 Keep production secret/pricing configuration, live provider smoke test, production migrations, deployment, and PR merge blocked pending explicit President approval.


## Reconciliation progress — 2026-12-24
- Mainline server and gateway routes have been combined in `src/server.mjs`; Command Center dispatch remains ahead of the feature-specific routes.
- Neon Auth behavior from main is retained; opaque service credentials are added as a separate authentication path and remain server-derived.
- Mainline policy, command-center/orchestration services, integration runtime, skill-usage modules, and their tests have been carried into the integration branch so the combined server has its required modules.
- Mainline migrations 006–011 are preserved. Gateway migrations are now 012–015; no production database migration was executed.
- CI workflow triggers and checks were combined; backend syntax checks from both lines and the dashboard build are included.
- City dashboard work now includes the AI administration view while retaining the mainline signup feedback repair and diagnostic module.
- Verification is not yet complete: the GitHub connector has not returned a CI run for the latest branch commits, and no local checkout/runtime was available to execute the suite here. Do not mark T027/T032/T033 complete until the branch is tested and the PR mergeability is confirmed.
