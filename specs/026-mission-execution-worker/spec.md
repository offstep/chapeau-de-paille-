# Feature Specification: Controlled Mission Execution Worker

**Feature Branch**: `feat/custom-openai-compatible-api-gpt6-20270101`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Add a durable worker that executes already-routed missions without bypassing identity, authorization, idempotency, audit, or AI budget controls.

## User Scenarios & Testing

### User Story 1 - Execute an approved and routed mission (Priority: P1)

A President routes an approved mission to an active pole and capable agent. A trusted worker claims one queued work item, asks the configured AI model to produce a result, records usage and marks the mission complete.

**Acceptance Scenarios**
1. Given a queued run, a work item assigned to an active agent, an active runtime identity or service credential, enabled global AI usage, an enabled agent budget, an allowed model and server-side pricing, when the worker is invoked, then it claims exactly one item and delegates the paid call to the existing AI gateway.
2. Given no queued eligible work, when the worker is invoked, then it returns idle without dispatching a provider request.
3. Given a budget denial or unavailable runtime, when execution fails, then the run and mission become blocked or failed with a safe summary and an audit event.
4. Given an ambiguous provider outcome, when execution fails, then the run is blocked for reconciliation and no automatic second dispatch is made.

### User Story 2 - Prevent unauthorized worker invocation (Priority: P1)

Only a caller holding the dedicated high-entropy worker token may invoke the worker endpoint. User bearer tokens and agent credentials are not accepted as worker credentials.

**Acceptance Scenarios**
1. Missing, short, or incorrect worker tokens receive HTTP 401.
2. Token comparison is constant-time for equal-length values.
3. The worker token is never returned or logged.

### User Story 3 - Keep mission execution bounded (Priority: P1)

The initial worker performs one text-generation step per invocation and does not execute external tools, autonomous loops, or retries.

**Acceptance Scenarios**
1. Each invocation processes at most one work item.
2. The worker uses a stable work-item idempotency key.
3. The model must have server-side pricing and be allowed by the agent budget.
4. The AI gateway remains the authority for reservation, usage settlement, and per-agent budget enforcement.

## Requirements

- **FR-001**: The worker MUST claim work transactionally using row locks and `SKIP LOCKED`.
- **FR-002**: The worker MUST require an active agent and active runtime identity or unrevoked, unexpired service credential; the reservation transaction MUST revalidate both before paid dispatch.
- **FR-003**: The worker MUST require enabled global usage and an enabled agent budget allowing the configured model.
- **FR-004**: The worker MUST call the existing idempotent AI gateway; it MUST NOT call a provider directly.
- **FR-005**: The worker MUST NOT retry ambiguous paid calls automatically.
- **FR-006**: The worker MUST record success/failure in the mission, run, work item, and audit ledger, preserving six-decimal USD cost precision for micro-USD usage.
- **FR-007**: The first release MUST be text-only. A provider MUST be explicitly selected in server configuration; no provider is selected by default. OpenAI is supported only when explicitly configured. Custom-provider mission execution remains disabled until its provider-specific pricing and settlement are implemented.
- **FR-008**: The worker endpoint MUST use a dedicated secret of at least 32 characters and constant-time comparison.
- **FR-009**: One invocation MUST process at most one work item, and the first release MUST serialize paid mission execution to one active mission at a time.

## Explicit Non-Goals

- External tool execution, MCP calls, web browsing or irreversible actions.
- Multi-step agent loops, delegation, or automatic retries.
- Custom-provider paid mission execution.
- Automatic scheduling or deployment configuration.
