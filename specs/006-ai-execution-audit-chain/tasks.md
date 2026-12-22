# Tasks: AI execution audit chain

**Prerequisites**: reviewed `spec.md` and `plan.md`; unresolved approval questions must be closed before implementation.

## Phase 1 — Setup and baseline

- [ ] T001 Confirm branch ancestry from `feat/ai-usage-mainline`, capture PR #9 HEAD, inspect PR #13 base/head divergence and verify the combined migration inventory — `git/GitHub compare` — no production changes.
- [ ] T001a Rebuild/rebase PR #13 on the current gateway branch and resolve its stale-base code conflicts; do not simply retarget its base without reconciling code.
- [ ] T001b Renumber PR #13 migrations to 009 (model evaluation), 011 (layered budgets), 012 (mission finance linkage), 013 (routing policies); preserve PR #9 migrations 008 (reconciliation) and 010 (idempotency).
- [ ] T002 Run baseline syntax, unit tests and dashboard build — record test counts and failures before edits.

## Phase 2 — Schema and contracts

- [ ] T003 [P] Add unit tests for trace identity, state transitions, safe event payload allowlist and bounded query filters — `test/ai-execution-trace.test.mjs`.
- [ ] T004 [P] Define trace lifecycle and safe event contracts — `src/ai/execution-trace.mjs`.
- [ ] T005 Add additive migration 014 for trace projection, append-only events, foreign keys, uniqueness, indexes and mutation-blocking trigger — `migrations/014_ai_execution_audit_chain.sql`.
- [ ] T006 Validate the full ordered migration chain (001–014, including PR #9 and rebuilt PR #13 migrations) on an isolated Neon child branch and verify schema/constraints/indexes; do not touch default branch.

## Phase 3 — User Story 1 (P1): end-to-end trace

- [ ] T007 Add repository integration tests for claim/trace/reservation/attempt/usage links and rollback — `test/ai-execution-trace-postgres.test.mjs`.
- [ ] T008 Implement transactional trace repository and event sequencing — `src/ai/execution-trace-repository.mjs`.
- [ ] T009 Update runtime to persist trace and dispatch-start attempt before external fetch; record provider response/error and settle links — `src/ai/openai-runtime.mjs`.
- [ ] T010 Prove trace/attempt/audit persistence failure causes zero provider calls; prove ambiguous outcomes remain quarantined.

## Phase 4 — User Story 2 (P1): immutable evidence and concurrency

- [ ] T011 Test database UPDATE/DELETE rejection on execution events and rollback when event insert fails.
- [ ] T012 Test competing settlement/release and duplicate trace creation with real concurrent PostgreSQL sessions; assert one terminal transition and one usage event.
- [ ] T013 Link reconciliation settle/release and crash-recovery transitions to the original trace without weakening existing evidence requirements.

## Phase 5 — User Story 3 (P1): truthful financial read model

- [ ] T014 Add deterministic tests for cost by agent/mission/provider/model, multiple attempts and legacy unlinked events.
- [ ] T015 Update finance repository to derive actual AI cost from the usage ledger and confirmed revenue only from received entries — `src/repositories/finance-repository.mjs`.
- [ ] T016 Implement USD-primary reporting with native-currency preservation, verified/timestamped FX conversion into USD, and a clearly labelled indicative FCFA estimate beneath USD totals; test missing/stale FX handling and ensure XOF estimates never drive authoritative accounting.
- [ ] T017 Verify pending/voided revenue, released reservations and unconfirmed estimates never inflate profit.

## Phase 6 — User Story 4 (P2): secure read API

- [ ] T018 Add President + designated accounting-agent read-only list/detail API tests; prove other agents and unauthorized actors are denied, with filters, cursor bounds and sensitive-field redaction.
- [ ] T019 Add bounded trace list/detail endpoints — `src/server.mjs`.
- [ ] T020 Add operator documentation and API response contract — `docs/ai-execution-audit-chain.md`.

## Phase 7 — Final verification and integration gates

- [ ] T021 Run targeted tests, full `npm test`, `npm run check`, dashboard build and CI.
- [ ] T022 Run Spec Kit analyze/converge and append missing tasks before declaring complete.
- [ ] T023 Reconfirm PR #13 ancestry, unique migration numbering and dependency order before proposing integration.
- [ ] T024 Request user review; keep PR draft until explicitly authorized to mark ready.
- [ ] T025 Production migration, provider activation, live provider call and deployment require separate explicit approval and are not part of this PR.

## Dependencies and completion

- T003/T004 can proceed in parallel.
- T005 depends on the approved data model and T003/T004.
- T007/T008 depend on T005; T009 depends on T008.
- T011/T012 depend on T008/T009.
- T014–T017 depend on stable trace/ledger linkage.
- T018/T019 depend on the read repository contract.
- T021–T024 depend on all implementation tasks.
- No task authorizes production mutation, provider activation, merge or deployment.
