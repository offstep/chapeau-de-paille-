# Feature Specification: Audit and repair the existing orchestration runtime

**Branch**: `audit/029-existing-orchestration-runtime`  
**Date**: 2027-01-02  
**Status**: Draft — audit findings recorded; behavior decisions pending  
**Owner / approving authority**: President

## Problem and desired outcome

Chapeau de Paille already contains a routing domain, mission orchestration service, durable run/work-item tables, and a mission worker. The current implementation does not use those existing pieces consistently: routing can select several agents but persists only one executable work item, while the worker serializes all commanded missions globally. The goal is to remove these obstacles in the existing architecture, not add a second orchestration layer.

This specification begins with an evidence-based audit. It does not authorize implementation, schema changes, deployment, or a change to constitutional authority.

## Current-state evidence

- `src/domain/orchestration.mjs` ranks active agents and `chooseAgents(..., 3)` can return up to three.
- `src/application/orchestration-service.mjs` stores all selected agent IDs and inserts all selected agents into `mission_agents`, but creates exactly one `orchestration_work_items` row, assigned to `assignedIds[0]`.
- `migrations/011_autonomous_orchestration.sql` already provides `orchestration_work_items.parent_work_item_id`, allowing hierarchical work items without a new task subsystem.
- `src/application/mission-worker-service.mjs` takes a global PostgreSQL advisory lock and selects one work item with `LIMIT 1`.
- The worker query additionally excludes any queued work whenever any commanded mission run is already running. This prevents concurrent execution even when work items are independent.
- On success, the worker marks the entire mission and run `succeeded` after one work item. There is no aggregation of multiple work-item outcomes.
- `test/orchestration.test.mjs` tests agent ranking but not persistence of all selected agents as executable work.
- `test/mission-worker-service.test.mjs` tests a single work item and does not test concurrent claims, multiple work items, or run completion aggregation.
- The existing work-item table and idempotency/lease fields should be reused before considering any schema addition.

## Scope

### In scope
- Trace the current mission lifecycle from approved mission through routing, work-item persistence, worker claim, inference, result persistence, and audit events.
- Determine whether the current data model can represent a team and independent subtasks without migration.
- Correct the mismatch between selected agents, mission assignments, and executable work items.
- Remove unnecessary global serialization only when existing lease, idempotency, row-locking, and financial safety guarantees are proven sufficient.
- Make run and mission completion depend on the actual state of all required work items.
- Add regression and concurrency tests before changing runtime behavior.
- Preserve existing API contracts and constitutional approval boundaries.

### Out of scope
- A new orchestration engine, scheduler service, queue product, agent framework, or parallel task abstraction.
- A new database table or migration unless the audit proves existing schema cannot support the required behavior.
- A new model/provider gateway or changes to APInex provider policy.
- New autonomous authority, changes to President/Prime Minister/General Staff powers, or automatic staffing approvals.
- Deployment, production migration, merge, paid inference, or credential changes.

## User stories and acceptance scenarios

### US1 — Accurate team assignment (Priority: P1)

As the President or authorized mission coordinator, I want the recorded team and executable work to agree, so that the system never presents agents as assigned when they have no work.

**Independent test:** Route a mission with multiple selected agents and inspect the persisted run, mission assignments, and work items.

- Given several agents are selected, when routing creates a run, then every agent shown as operationally assigned has a persisted actionable work item.
- Given no valid decomposition or distinct work is available, when routing completes, then the system must not imply that idle contributors are executing independent work.
- Given a routing retry, when the same mission is routed again, then idempotency prevents duplicate work items.

### US2 — Safe independent work execution (Priority: P1)

As the mission runtime, I want independent work items to be claimable safely, so that one long-running mission does not block all unrelated work.

**Independent test:** Run concurrent worker claims against a database test double or integration database and verify that each work item is claimed at most once.

- Given two independent queued work items, when two workers claim concurrently, then each may claim a different item without duplicate execution.
- Given two workers target the same item, when they claim concurrently, then only one obtains its lease.
- Given a work item has an ambiguous billable provider outcome, when another worker runs, then that item is not redispatched.
- Given a lease expires, when recovery occurs, then the existing reconciliation policy is preserved and no ambiguous paid call is repeated.

### US3 — Correct run and mission aggregation (Priority: P1)

As the President, I want the mission result to reflect all required work, so that a single completed subtask cannot falsely mark a multi-agent mission complete.

**Independent test:** Exercise success, failure, blocked, and partial-completion combinations across work items.

- Given all required work items succeed, when aggregation runs, then the run and mission may become completed.
- Given at least one required item remains queued, assigned, running, or under review, then the run and mission must not be marked completed.
- Given a required item fails or is blocked, then the run and mission reflect the failure/blocked state according to the existing lifecycle contract, with audit evidence.
- Given optional work is explicitly identified as optional by an existing supported contract, it must not block completion; absent such a contract, work is required by default.

## Functional requirements

- **FR-001**: The system MUST use the existing orchestration service, domain functions, run/work-item tables, and worker unless a documented gap proves reuse impossible.
- **FR-002**: The system MUST NOT represent an agent as an active contributor without an actionable persisted assignment.
- **FR-003**: The system MUST NOT duplicate a full mission objective across multiple agents as a substitute for task decomposition.
- **FR-004**: The system MUST use existing `parent_work_item_id` when hierarchical work items are required and compatible with the existing data model.
- **FR-005**: Work-item claims MUST be protected by row-level transactional locking and durable leases; global serialization may be removed only after concurrency tests demonstrate correctness.
- **FR-006**: Billable inference MUST retain idempotency and ambiguous-outcome reconciliation protections.
- **FR-007**: Run and mission terminal states MUST be derived from all required work-item states, not the first work item to finish.
- **FR-008**: All assignment, claim, completion, failure, and recovery transitions MUST remain auditable.
- **FR-009**: The change MUST preserve existing authentication, server-side authorization, provider selection, and financial approval boundaries.
- **FR-010**: No new service, queue, dependency, table, or migration may be introduced without a demonstrated need and explicit plan justification.

## Security, permissions and governance

- Routing remains available only to the existing authorized roles and policy checks.
- Staffing/deployment approvals remain governed by `docs/constitution.md`; this specification cannot grant the Prime Minister or agents new reserved powers.
- The President retains emergency interruption authority.
- Secrets and provider payloads must not enter logs or work-item results.
- Ambiguous paid requests remain blocked for reconciliation and are never automatically repeated.
- No production migration, deployment, merge, or paid call is authorized by this specification.

## Data and integrations

Reuse:
- `orchestration_runs`
- `orchestration_work_items`
- `mission_agents`
- `missions`
- `audit_events`
- Existing provider runtime and idempotency mechanisms

No schema change is currently justified. The plan must revisit this only if the detailed audit finds a concrete incompatibility.

## Edge cases and failure modes

- Mission selects zero, one, or several capable agents.
- Mission has no explicit subtask plan.
- Duplicate routing request or worker invocation.
- Concurrent workers contend for the same or different work items.
- Worker crashes before inference, during inference, or after provider success but before persistence.
- One child work item succeeds while another fails, blocks, or remains queued.
- Lease expires while an inference request is ambiguous.
- Agent becomes inactive after routing but before claim.
- A mission is cancelled or paused while work is queued or running.

## Success criteria

- **SC-001**: Every selected operational contributor has a traceable work item or is explicitly classified as standby/non-assigned.
- **SC-002**: Two independent work items can be claimed concurrently without duplicate claims or duplicate paid dispatch.
- **SC-003**: A run cannot become successful while any required work item is unfinished or unsuccessful.
- **SC-004**: Regression tests cover multi-agent routing, concurrent claims, partial outcomes, and ambiguous inference recovery.
- **SC-005**: The fix reuses the current schema and runtime, with zero new dependencies and zero new services.
- **SC-006**: Existing `npm run check` and `npm test` pass.

## Assumptions and unresolved questions

- The existing parent/child work-item relationship is intended to support decomposition; confirm through repository history and callers before relying on it.
- **[NEEDS CLARIFICATION]** Which existing component or approved workflow is responsible for producing distinct subtasks from a mission objective? The current routing service only receives one mission title/objective and does not contain a decomposition step. Until this is established, the system must not fabricate multiple agent tasks by copying the same objective.
- **[NEEDS CLARIFICATION]** Should the first correction limit routing to one active lead until real subtasks exist, or should it persist a reviewed decomposition before dispatching contributors? This is a product/operational decision, not a reason to introduce a new service.
