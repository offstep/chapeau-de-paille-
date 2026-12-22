# Feature Specification: AI execution audit chain

**Branch**: `006-ai-execution-audit-chain`  
**Date**: 2026-12-22  
**Status**: Draft — awaiting review  
**Owner / approving authority**: President

## Problem and desired outcome

Chapeau de Paille already records agents, missions, provider attempts, AI usage events, budget reservations, idempotency claims, decisions, revenue entries and generic audit events. These records are not yet connected through one durable, queryable identity. In particular, legacy AI usage records store agent and mission identifiers as text, while the newer reservation system uses UUID foreign keys. A reviewer cannot reliably follow one inference from its authenticated agent and mission through provider dispatch, actual usage, cost settlement and final outcome.

Create a verifiable execution chain for every paid AI inference. Operators must be able to answer: which agent acted, for which mission, using which provider/model, under which idempotency claim and reservation, what the provider actually processed and charged, what happened, and where the evidence is stored.

The system must distinguish technical execution success from mission/business success. It must never infer revenue or profit from model output, estimated value, mission completion labels or unverified attribution.

## Scope

### In scope
- One durable execution trace for each idempotency claim that reaches the inference runtime.
- Typed, referentially valid agent and mission identity for new gateway executions.
- Explicit links among execution trace, idempotency claim, budget reservation, provider attempt and settled usage ledger event.
- Lifecycle and outcome recording for dispatch, success, definitive rejection, ambiguous result, settlement failure and operator reconciliation.
- Evidence-backed, append-only trace events for material state transitions.
- Read models that report AI cost by agent, mission, provider and model without double counting.
- Separation of AI cost, confirmed revenue, operating expense, contribution margin and net profit.
- Backward-compatible treatment of legacy usage rows that cannot be safely linked.

### Out of scope
- Activating OpenAI, Anthropic or xAI credentials or making live provider calls.
- Production database migrations, deployment, merging or changing production budgets.
- Automatically executing business decisions or authorizing financial actions.
- Treating model evaluation scores, estimated opportunity value or unconfirmed revenue as realized profit.
- Rebuilding the multi-provider evaluation laboratory; it remains a separate dependent feature.

## User stories and acceptance scenarios

### US1 — Follow one inference end to end (Priority: P1)

As President or an authorized operator, I want to inspect a single AI execution and follow its agent, mission, provider/model, reservation, provider attempt, actual usage, cost and outcome, so that every paid inference is accountable.

**Independent test:** Create a synthetic gateway execution on an isolated PostgreSQL branch and prove every linked record resolves to exactly one execution trace.

- Given an authenticated agent and a valid mission, when a paid inference claim is created, then a trace is created with server-derived agent identity and the supplied, validated mission reference.
- Given a successful provider response, when actual usage is settled, then the trace, reservation and usage ledger event share stable references and the recorded token counts/cost match the authoritative provider usage.
- Given a definitive provider rejection, when the reservation is released, then the trace records a definitive failure and the release evidence is linked.
- Given an ambiguous provider outcome, when the runtime cannot establish whether the provider processed the request, then the trace is marked ambiguous and the reservation remains held for operator reconciliation.
- Given a trace identifier, when an authorized operator reads it, then the API returns linked records and evidence without exposing provider secrets, request payloads, authorization headers or private chain-of-thought.

### US2 — Preserve immutable execution evidence (Priority: P1)

As an auditor, I want material execution transitions recorded as append-only events, so that later changes to a current-state projection cannot erase the history.

**Independent test:** Attempt to update and delete an execution event and prove the database rejects both operations; force an event insert failure and prove the corresponding state transition rolls back.

- Given a trace lifecycle transition, when the state change is committed, then its event is written in the same transaction.
- Given an attempt to mutate or delete an existing execution event, then the database rejects it.
- Given an audit-event write failure, when a protected state transition is attempted, then the whole transaction rolls back.
- Given concurrent duplicate transitions, then row locking and uniqueness constraints prevent duplicate settlement or contradictory terminal outcomes.

### US3 — Measure cost and business results without false profit (Priority: P1)

As President, I want trustworthy cost and revenue aggregation by agent and mission, so that I can compare the economic performance of agents without confusing costs, revenue and profit.

**Independent test:** Seed isolated synthetic missions with multiple AI calls, confirmed and pending revenue, and operating expenses; assert exact aggregates and currency separation.

- Given multiple provider attempts for one execution, when cost is aggregated, then only the authoritative settled usage event is counted once; failed or retried attempts do not create duplicate usage cost.
- Given an unconfirmed revenue entry, when profit is calculated, then it contributes zero confirmed revenue.
- Given revenue, AI cost and operating expenses in different currencies, then the ledger preserves each original currency and amount; the primary financial reporting view is USD, with conversion into USD allowed only through a verified, timestamped exchange rate. A secondary FCFA (XOF) estimate is displayed beneath USD and is clearly labelled as an estimate, with its rate/source timestamp; it is never treated as the authoritative ledger amount.
- Given a mission with AI cost but no confirmed revenue, then its report shows cost and unknown/zero confirmed revenue without inventing a positive profit.
- Given historical usage rows with text identifiers or missing links, then they remain visible as legacy/unlinked records and are not silently assigned to a guessed agent or mission.

### US4 — Inspect execution evidence safely (Priority: P2)

As an authorized operator, I want a bounded, permission-controlled read API and dashboard-ready query model, so that I can investigate failures without accessing secrets or sensitive prompts.

**Independent test:** Exercise the API with President, permitted operator, agent and unauthenticated actors; verify bounded pagination and sensitive-field exclusion.

- Given an unauthorized actor, when execution traces are requested, then access is denied.
- Given an authorized actor, when a trace is requested, then the response is bounded, paginated and excludes secrets and raw prompts.
- Given filters for mission, agent, provider, model, status and date range, then results are deterministic and backed by indexed fields.

## Functional requirements

- **FR-001**: Every gateway inference claim MUST have exactly one durable execution trace, created before provider dispatch.
- **FR-002**: Agent identity MUST be derived from the authenticated server-side service identity; client-supplied agent IDs MUST NOT override it.
- **FR-003**: A mission reference MUST be validated against an existing mission before it is attached to a new execution trace.
- **FR-004**: New trace identity fields MUST use UUID foreign keys to canonical agent and mission records; legacy text fields MUST remain backward compatible.
- **FR-005**: A trace MUST link to its idempotency claim, budget reservation, provider attempt records and authoritative settled usage event where those records exist.
- **FR-006**: A provider attempt MUST be recorded before dispatch and finalized with the provider result or an explicit ambiguous status; provider request IDs MUST be stored when available.
- **FR-007**: Actual token counts and costs MUST come from authoritative provider usage and server-side pricing; estimated reservation values MUST never be reported as actual cost.
- **FR-008**: Material trace state transitions MUST be persisted with append-only execution events in the same transaction as the corresponding state change.
- **FR-009**: Execution event records MUST reject UPDATE and DELETE operations; corrections MUST be represented by a new compensating event.
- **FR-010**: Settlement and release MUST remain idempotent and concurrency-safe; one reservation MUST produce at most one authoritative usage event.
- **FR-011**: Ambiguous provider outcomes MUST remain quarantined and MUST NOT be retried or released automatically.
- **FR-012**: Reconciliation MUST retain operator evidence, actor identity, timestamps and links to the original execution trace.
- **FR-013**: Trace reads MUST enforce server-side authorization, bounded pagination and allowlisted response fields; prompts, secrets and raw credentials MUST NOT be exposed.
- **FR-014**: AI cost aggregation MUST count settled ledger events once and MUST distinguish reservation estimates, actual settled cost and released reservations.
- **FR-015**: Revenue aggregation MUST include only confirmed revenue; pending and voided revenue MUST remain separately visible.
- **FR-016**: The ledger MUST preserve original transaction currency and amount. USD MUST be the sole primary reporting currency. Non-USD amounts may be included in USD totals only through a verified, timestamped FX rate with recorded source and conversion metadata; otherwise they remain separately visible and are excluded from USD totals. A secondary FCFA (XOF) estimate MUST be displayed beneath USD totals, explicitly labelled approximate/indicative and calculated from a timestamped rate. The FCFA estimate MUST NOT replace ledger values or drive authoritative profit, budget, settlement or approval decisions.
- **FR-017**: Legacy events without reliable UUID links MUST be retained and labelled unlinked; no inferred identity backfill is permitted.
- **FR-018**: New indexes MUST support trace lookup by agent, mission, status, provider/model and time without unbounded scans.
- **FR-019**: The implementation MUST include migration, API, transaction, concurrency, privacy and aggregate tests on an isolated database branch.
- **FR-020**: The feature MUST remain inactive with respect to production until separately approved migration, provider configuration and deployment operations.

## Security, permissions and governance

- Roles and permissions: inference traces and the financial audit chain are readable by the President and one explicitly designated accounting agent identity/role only. The accounting agent receives read-only, least-privilege access to the records needed for reconciliation and reporting; it cannot alter traces, ledger entries, budgets, reservations, approvals or other agents' permissions. No other agent may inspect traces or financial records unless separately authorized by the President.
- Approval boundary: no change to institutional authority, budget limits, model permissions or deployment powers.
- Sensitive data: never persist raw prompts, full model responses, API keys, authorization headers, credentials or chain-of-thought in audit events. Store bounded error codes, safe summaries, provider request IDs and optional response digests only.
- Audit evidence: state transition event, actor identity, source record IDs, provider/model, timestamps, token counts and settled cost where authoritative.
- Stop / rollback behavior: if trace creation, attempt creation or required audit persistence fails, do not dispatch a paid provider call. If a provider outcome is ambiguous, preserve the reservation and quarantine the execution. Schema rollback must not erase financial ledger records.

## Data and integrations

- Canonical identity: `agents.id` and `missions.id` UUID references.
- Existing records: `ai_inference_idempotency`, `ai_usage_reservations`, `ai_provider_attempts`, `ai_usage_events`, `audit_events`, `revenue_entries`.
- New records: one execution trace per idempotency claim and an append-only execution event stream.
- External integration: existing provider adapters only; no live provider access is enabled by this feature.
- Migration: additive, versioned and compatible with existing legacy rows. Integration inventory: PR #9 owns 008_ai_usage_reconciliation.sql and 010_ai_inference_idempotency.sql; PR #13 currently proposes colliding 008–011 filenames from a stale base. After PR #13 is rebuilt on the current gateway branch, its migrations must be renumbered by dependency as 009_ai_model_evaluation_lab.sql, 011_ai_layered_budgets.sql, 012_mission_finance_linkage.sql and 013_ai_mission_routing_policies.sql. This feature then uses 014_ai_execution_audit_chain.sql. Do not implement until the PR #13 branch is rebased/rebuilt and this inventory is rechecked.

## Edge cases and failure modes

- Mission is deleted or invalid before trace creation.
- Duplicate idempotency claim or trace creation under concurrent requests.
- Database failure between claim, trace, reservation and attempt creation.
- Provider dispatch begins but the network outcome is ambiguous.
- Provider success followed by usage settlement failure.
- Settlement succeeds but response replay persistence fails.
- Duplicate provider request IDs or repeated provider callbacks.
- Multiple provider attempts for one logical execution.
- Legacy usage rows contain non-UUID or orphaned text references.
- Confirmed revenue is later voided or corrected.
- Currency mismatch between revenue, operating expense and AI usage.
- Audit-event insertion or append-only trigger failure.
- Authorized operator requests an oversized date range or page size.

## Success criteria

- **SC-001**: 100% of new paid gateway claims have one and only one execution trace before provider dispatch.
- **SC-002**: Every settled gateway usage event links to exactly one trace, reservation and idempotency claim.
- **SC-003**: Concurrent settlement tests prove exactly one financial usage event and one terminal reservation resolution.
- **SC-004**: UPDATE/DELETE attempts against execution events are rejected and audit failure rolls back the state transition.
- **SC-005**: Aggregates match seeded expected values exactly and never count reservations or provider retries as actual usage cost.
- **SC-006**: No legacy record is silently assigned to an agent or mission without reliable evidence.
- **SC-007**: API tests prove unauthorized access and secret/prompt leakage are prevented.
- **SC-008**: Full automated tests, syntax checks and dashboard build pass without any production mutation or live provider call.

## Assumptions and unresolved questions

- The gateway's existing idempotency claim is the logical root of one paid inference execution; provider retries, if later supported, are child attempts under the same trace and remain subject to the existing no-retry-on-ambiguous rule.
- **DECIDED**: Read access is limited to the President and one designated accounting agent with read-only, least-privilege permissions.
- **DECIDED**: USD is the primary reporting currency. Preserve original transaction currencies; convert to USD only with a verified, timestamped FX rate. Show an indicative FCFA (XOF) estimate beneath USD totals, clearly labelled with its rate timestamp/source; never use this estimate as the authoritative accounting value.
- The multi-provider evaluation branch currently contains overlapping migration numbering and decision-trace work; migration sequencing and any optional decision-trace FK must be reconciled before implementation.
