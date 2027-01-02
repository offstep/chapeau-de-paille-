# Feature Specification: AI consumption management assistant

**Branch**: `feat/037-ai-consumption-manager`  
**Date**: 2027-01-02  
**Status**: Draft — architecture audit and implementation pending  
**Owner / approving authority**: President

## Problem and desired outcome

Chapeau de Paille needs continuous visibility into AI consumption without hard spend ceilings. The former centralized Tarifs experience is to be replaced by a management assistant that detects wasteful or abnormal activity, pauses only the affected execution, preserves its state and useful work, and explains the intervention. The assistant must never resume a paused activity without explicit user authorization.

## Scope

### In scope
- Remove the centralized Tarifs tab and global, per-agent and per-mission spend-cap controls and enforcement.
- Retain provider/model pricing metadata, actual token usage, cost calculation, usage ledger, idempotency and ambiguous-request reconciliation.
- Reuse the existing mission worker, run/work-item states, audit trail, notifications and authorization mechanisms.
- Detect suspicious consumption patterns using evidence such as repeated equivalent calls, retry/loop frequency, rising tokens/cost without progress, abnormal cost velocity, and model/task mismatch.
- Pause the smallest safe unit of work (activity/work item, or mission only when required), preserving checkpoints, outputs, reservations and provider request identifiers.
- Notify the user with the affected scope, evidence, estimated/actual impact, reason and safe next step.
- Resume only after an explicit, authenticated user command; record who authorized it and when.
- Keep external actions (payments, purchases, publishing, sending messages, irreversible changes) under their existing independent permissions.

### Out of scope
- Hard global, per-agent or per-mission spend ceilings.
- Automatic model switching, automatic retry, automatic resume or automatic provider redispatch.
- Automatic top-ups, purchases, payments or changes to provider subscriptions.
- Deleting historical usage, reservation, audit or pricing data.
- A parallel governance service/agent if current application services can host the capability.

## User stories and acceptance scenarios

### US1 — Observe real consumption (P1)
As President, I can inspect actual AI usage and costs without a spend ceiling.

- Given a completed provider call with authoritative usage, when it is settled, then actual input/output tokens, model, provider, mission/agent attribution and cost remain recorded.
- Given missing or ambiguous provider usage, when a call outcome is uncertain, then its existing reconciliation protections remain intact and no fabricated cost is shown.
- Given a global, agent or mission budget value, when execution is evaluated, then that value cannot block an otherwise authorized inference.

### US2 — Detect wasteful execution (P1)
As President, I want abnormal or inefficient consumption detected with explainable evidence.

- Given repeated equivalent requests or a loop with no meaningful progress, when evidence crosses a reviewed detection rule, then the assistant creates an anomaly finding linked to the relevant execution.
- Given a high-cost model used for a simple task, when the system has sufficient task/model evidence, then it may flag a recommendation; it must not silently change the model.
- Given incomplete evidence or a false-positive risk, then the assistant reports uncertainty and does not pause automatically.

### US3 — Safely pause only the affected work (P1)
As President, I authorize the management assistant to interrupt wasteful execution while preserving its work.

- Given a confirmed high-confidence anomaly in a running work item, when the pause is committed, then only that work item/run is paused where supported; unrelated missions continue.
- Given a mission with multiple dependent work items where item-level pause is unsafe, then the assistant pauses the smallest safe enclosing mission scope and records why.
- Given a pause, then useful outputs, checkpoints, usage records, idempotency keys, reservations and provider references are preserved.
- Given an ambiguous paid provider request, then the assistant must not redispatch it; the existing reconciliation path remains authoritative.

### US4 — Explain and notify (P1)
As President, I receive a clear explanation for every automatic pause.

- Given an assistant intervention, then a durable notification and audit event include the target, detection reason, evidence window, relevant usage/cost facts, timestamp and resume requirement.
- Given notification delivery failure, then the intervention remains auditable and visible in the application notification/inbox path; it is not silently discarded.

### US5 — Resume only on explicit authorization (P1)
As President, I can explicitly authorize a paused activity to continue.

- Given an assistant-paused activity, when an authenticated authorized user explicitly requests resume, then the system validates that the pause is resumable, records the authorization and queues continuation.
- Given no explicit resume command, when workers poll or recover expired leases, then the activity remains paused.
- Given a resume request for an unrelated, manually blocked, failed or ambiguous activity, then the assistant pause mechanism cannot override the existing blocker or reconciliation requirements.

## Functional requirements

- **FR-001**: The application MUST remove the Tarifs navigation entry and its centralized spend-cap management UI.
- **FR-002**: Runtime execution MUST NOT enforce global, per-agent or per-mission monetary/token ceilings.
- **FR-003**: Pricing metadata and actual usage/cost accounting MUST remain available; removing a spend cap MUST NOT disable cost calculation.
- **FR-004**: Existing reservation idempotency, settlement, release rules, provider identity validation and ambiguous-outcome protections MUST be preserved unless a reviewed migration proves a component is obsolete.
- **FR-005**: Detection MUST be based on persisted, attributable evidence and configurable/versioned rules; a single high cost alone MUST NOT be treated as proof of waste.
- **FR-006**: Detection MUST distinguish observation/recommendation from intervention and expose a confidence/reason code.
- **FR-007**: An automatic intervention MUST pause only the smallest safe execution scope and MUST preserve work state and accounting references.
- **FR-008**: Every intervention MUST be transactionally auditable and idempotent.
- **FR-009**: The assistant MUST notify the user with a human-readable explanation and supporting evidence.
- **FR-010**: Assistant-paused work MUST NOT resume automatically, including on worker restart, lease expiry, deployment or recovery.
- **FR-011**: Resume MUST require an explicit authenticated authorization and MUST be audited before work is re-queued.
- **FR-012**: Resume MUST NOT bypass manual blocks, failed provider configuration, ambiguous billing reconciliation, revoked permissions or other independent safety gates.
- **FR-013**: The assistant MUST NOT gain authority to purchase credits, pay invoices, top up accounts, publish, send messages or perform other external actions.
- **FR-014**: The system MUST preserve historical usage, reservation, pricing and audit data; schema changes MUST be additive or safely reversible.
- **FR-015**: Existing architecture MUST be audited and reused; no new service/agent or abstraction is introduced without evidence that existing components cannot support the requirement.

## Security, permissions and governance

- Detection and pause authority is limited to the explicitly delegated management-assistant capability.
- User resume authorization is explicit, authenticated, scoped to the exact paused execution, and recorded.
- The assistant cannot grant itself permissions or expand its authority.
- External/financial actions retain their existing independent approval requirements.
- All interventions, dismissals, overrides and resumes are audited with actor, reason, target and timestamp.
- Provider credentials remain server-side; user-facing evidence must not expose secrets or sensitive request content.

## Data and integrations

- Reuse AI usage ledger, pricing configuration, provider request/idempotency records, mission/run/work-item tables, audit events and existing notification infrastructure.
- Inspect existing migration dependencies before changing SQL functions or removing budget columns/tables.
- Historical records MUST NOT be deleted. Retire obsolete APIs/UI safely and document compatibility for clients.
- Production database migrations and deployment are not part of this specification's initial PR approval.

## Edge cases and failure modes

- False positive: report or request review; do not pause on low confidence.
- Concurrent worker claim: use existing transaction locks/leases and ensure a pause cannot race into a second provider dispatch.
- Provider timeout or ambiguous response: retain existing quarantine/reconciliation behavior; never redispatch on resume until resolved.
- Partial mission progress: preserve completed outputs and pause only remaining work.
- Notification outage: persist intervention and surface it through the existing inbox on next availability.
- Assistant failure: fail open for observation only; never fabricate a pause or silently resume.
- Manual/user pause: assistant must not overwrite the pause reason or claim ownership of it.
- Already completed/failed work: no pause or resume mutation.

## Success criteria

- **SC-001**: No global, per-agent or per-mission spend ceiling can reject an otherwise authorized inference.
- **SC-002**: Actual token usage and cost remain attributable and queryable after Tarifs removal.
- **SC-003**: Automated tests prove targeted pause, state preservation, idempotency and no automatic resume.
- **SC-004**: Every intervention has a durable explanation and audit record.
- **SC-005**: Existing provider, mission-worker and accounting regression suites pass without weakening existing safety tests.

## Assumptions and unresolved questions

- The prior paid-model authorization toggle is distinct from spend caps. Its final location/removal is not decided by this feature; do not silently delete or relocate it. Keep this decision isolated from the removal of spend ceilings.
- Detection thresholds must be evidence-based and reviewed against current telemetry before automatic pause is enabled.
- The current mission worker serializes execution and blocks expired leases; the implementation must determine whether it can safely support item-level pause without adding a parallel worker.
