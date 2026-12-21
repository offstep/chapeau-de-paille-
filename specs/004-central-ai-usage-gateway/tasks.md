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

## Phase 5 — Verification and rollout
- [x] T012 Run backend tests and build CI on PR head.
- [x] T013 Validate migration on isolated Neon branch `ai-usage-governor-validation`: identity/budget tables and reserve/settle/release functions are present; global and agent budgets remain disabled; no reservation is open. Existing 600 micro-USD usage/spend is isolated test evidence, not production usage.
- [ ] T014 Configure production secret/pricing and perform approved live smoke test.
- [ ] T015 Obtain review before merge; do not merge automatically.

## Completion notes
Implementation and CI evidence exist on the PR branch. Production migration, provider credentials, pricing validation, live provider call and deployment remain unperformed.