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
- [x] T025 Add migration 010 for durable idempotency state and automated runtime replay/mismatch tests.

## Phase 6 — Verification and rollout
- [x] T012 Run backend tests and build CI on PR head.
- [x] T020 Re-run full CI after reconciliation changes and inspect all job results (74 tests, syntax checks and dashboard build passed).
- [x] T021 Apply migration 008 to isolated Neon branch `ai-usage-governor-validation`; verify four columns, two constraints and two indexes.
- [x] T022 Exercise settlement and release SQL functions on isolated Neon with synthetic reservations; verify final states and restore all test counters/rows.
- [x] T023 Add API integration tests for President listing, settlement, release, duplicate resolution and rollback when audit persistence fails.
- [x] T024 Validate real PostgreSQL concurrent idempotency claims and reservation settlement/release under competing sessions; verify unique-key winner/loser behavior, rollback recovery, single ledger event and duplicate-resolution rejection.
- [x] T026 Add President-only stale inference inventory and crash recovery using FOR UPDATE SKIP LOCKED; no-reservation claims fail closed, reserved claims quarantine as ambiguous, and audit failure rolls back.
- [x] T013 Validate migration on isolated Neon branch `ai-usage-governor-validation`: identity/budget tables and reserve/settle/release functions are present; global and agent budgets remain disabled; no reservation is open. Existing 600 micro-USD usage/spend is isolated test evidence, not production usage.
- [ ] T014 Configure production secret/pricing and perform approved live smoke test.
- [ ] T015 Obtain review before merge; do not merge automatically.

## Completion notes
Production-hardening, durable per-agent idempotency, and President-only crash recovery are implemented on the PR branch. Migration 010 was applied and schema-verified on isolated Neon child branch `ai-idempotency-concurrency-validation`; the reservation foreign key is RESTRICT and the recovery queue has a partial index on `(status, updated_at, id)`. Competing PostgreSQL sessions verified one winner for duplicate `(agent,key)` claims, a waiting contender succeeding after the first claimant transaction rolled back, and two SKIP LOCKED recovery workers claiming distinct stale rows. Synthetic rows were removed after verification. The recovery API suite passed **84/84 tests** with syntax checks and dashboard build on commit `402aec4`; a subsequent migration-index-only commit is undergoing final CI. Production migration, provider credentials, pricing activation, live provider calls and deployment remain unperformed.
