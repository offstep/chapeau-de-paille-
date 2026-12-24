# Tasks — Mission launch workflow

## Discovery and contract
- [ ] T001 Audit main-branch mission, pole, integration connection, encrypted vault, model pricing/allowlist and usage-budget contracts.
- [ ] T002 Review open ECC reasoning-engine PR and reconcile it with approved Spec 003; identify conflicts and required rebase.
- [ ] T003 Define provider/model catalog response and exact mission launch/status/stop API contracts.
- [ ] T004 Define durable run states, idempotency, event schema, retry/lease and cancellation semantics.

## Backend
- [ ] T005 Add migration for durable mission execution/run records and event history, if no equivalent schema exists.
- [ ] T006 Implement connected-provider/model discovery with server-side eligibility checks.
- [ ] T007 Implement provider-neutral inference gateway using encrypted vault secrets; add Anthropic adapter support and explicit no-fallback behavior.
- [ ] T008 Implement launch validation, budget reservation, idempotency and durable queue/worker dispatch.
- [ ] T009 Connect Prime Minister/pole director routing and automatic agent/ECC specialist selection.
- [ ] T010 Implement status, event history, result, usage/cost and stop APIs.
- [ ] T011 Add backend tests for selected provider/model, invalid provider, missing secret, budget rejection, duplicate launch, stop, timeout and provider errors.

## Frontend
- [ ] T012 Replace proposed-only creation flow with mission form including active pole, connected provider and allowed model.
- [ ] T013 Add explicit “Lancer la mission” action and truthful queued/running/error states.
- [ ] T014 Add real progress/event timeline, output, blockers, usage/cost and stop action.
- [ ] T015 Add mission run history and reopenable results.
- [ ] T016 Add responsive UI tests for creation, launch, polling, stop and failure states.

## Verification and release
- [ ] T017 Run dashboard and backend CI, review diff and security boundaries.
- [ ] T018 Verify mocked end-to-end flow in preview without real provider calls.
- [ ] T019 Request explicit approval before production migration or feature-flag activation.
- [ ] T020 After approval, verify provider connection and perform one explicitly authorized, bounded real mission; record actual result and usage.
