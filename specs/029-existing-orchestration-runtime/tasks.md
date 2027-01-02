# Tasks: Audit and repair the existing orchestration runtime

**Prerequisites**: Spec Kit audit 029 is merged. Runtime changes remain narrowly scoped to behavior supported by existing data and contracts.

## Phase 1 — Evidence and baseline

- [x] T001 Confirm the main-branch baseline and existing Spec Kit constitution/templates.
- [x] T002 Trace agent selection, mission assignment, work-item creation and worker claim.
- [x] T003 Confirm existing schema supports parent/child work items; no new table is justified.
- [x] T004 Trace the known runtime call graph: command-center route invokes `routeApprovedMission` then `processNextMissionRun`; the server worker endpoint and Inngest handler are additional worker entry points. SQL writes to the three orchestration/assignment tables are concentrated in the orchestration service and mission worker, with cancellation writes in command-center service.
- [ ] T005 Establish targeted and full test baseline from CI for this implementation branch.

## Phase 2 — Resolve behavior before implementation

- [x] T006 No existing mission-decomposition producer/contract was found in the reviewed routing path. Keep one active lead until distinct subtasks are explicitly provided; never copy the whole objective to multiple agents.
- [x] T007 Non-lead agents are not active contributors until they have distinct persisted work. Routing now records only the lead as assigned.
- [ ] T008 Full multi-work-item completion aggregation remains unresolved and is not changed in this narrow correction.

## Phase 3 — Regression tests first

- [x] T009 Add a routing-service regression test proving that three capable candidates result in one persisted lead, one mission assignment, and one actionable work item while no decomposition contract exists.
- [ ] T010 Worker contention tests require a real PostgreSQL integration harness; existing test doubles cannot prove advisory/row-lock behavior. Do not remove serialization without that harness.
- [ ] T011 Aggregation tests remain gated on an approved multi-work-item contract.

## Phase 4 — Minimal repair in existing components

- [x] T012 Align selected agents, `mission_agents`, run `assigned_agent_ids`, and persisted work items to one real lead.
- [ ] T013 Keep global serialization unchanged until concurrency, lease, idempotency and financial-safety tests prove safe removal.
- [ ] T014 Keep existing single-work-item finalization unchanged; aggregation requires T008's multi-work-item contract.
- [x] T015 Guard success and failure finalization with locked mission/run/work-item state and the current lease owner; stale worker responses no longer mutate state or emit success/failure audit events. Add regression coverage for cancellation during inference. The claim/lease concurrency model itself remains unchanged.

## Phase 5 — Verification

- [ ] T016 Run `node --test test/orchestration.test.mjs test/orchestration-service.test.mjs test/mission-worker-service.test.mjs` on this branch.
- [x] T017 Run `npm run check` — GitHub Actions run 1809 passed on head `2eb9571fbfaeb36e2e367c95204deae52e333975`.
- [x] T018 Run `npm test` — full suite passed in GitHub Actions run 1809 on head `2eb9571fbfaeb36e2e367c95204deae52e333975`.
- [x] T019 Record exact CI head and outcomes — run 1809: build, syntax check, and full test suite all successful.
- [ ] T020 Open a reviewable PR; do not merge or deploy without explicit approval.

## Guardrails

- No migration, dependency, service, queue, scheduler, or parallel task abstraction.
- No automatic decomposition and no duplicate mission objectives assigned to multiple agents.
- No change to global worker serialization, paid inference, idempotency, or reconciliation in this correction.
- No production mutation, merge, or deployment is authorized.
