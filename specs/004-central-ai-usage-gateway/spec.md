# Feature Specification: Central AI usage gateway

**Branch**: `feat/ai-usage-mainline`  
**Status**: Implemented in PR #9; review required  
**Approving authority**: President

## Problem and desired outcome
Agents need controlled access to paid model inference without holding provider secrets or independently setting identity, model, or spend limits. The backend must enforce one central gateway with auditable per-agent and global budgets.

## Scope
### In scope
- Authenticated agent-to-runtime identity mapping.
- Server-side OpenAI Responses API access with secrets held only by the server.
- Global and per-agent monthly budgets, atomic reservations, settlement and release.
- President-only budget and identity administration APIs and dashboard.
- Usage ledger and explicit cost reporting.
### Out of scope
- Anthropic/xAI adapters and multi-provider routing (tracked separately).
- Live payments, account top-ups, card issuance or custody of funds.
- Automatic production migration or activation of budgets.

## User stories and acceptance scenarios
### US1 — Controlled agent inference (P1)
As an active agent, I can request model inference through the backend without receiving the provider key.
- Given an authenticated active agent mapped by the server, when it submits a valid request, then the backend resolves its identity and invokes only an allowed model.
- Given a client-supplied agent ID that differs from the authenticated mapping, when a request is submitted, then the client value is ignored.
- Given an inactive or unmapped actor, when it requests inference, then access is denied before any provider call.

### US2 — Spend governance (P1)
As President, I can set global and per-agent monthly limits and allowed models.
- Given a request whose reservation exceeds an enabled limit, when it is submitted, then it is rejected before provider invocation.
- Given a successful provider response, when actual token usage is received, then the reservation is settled against actual cost.
- Given a definitive provider rejection (4xx other than timeout), when the request ends, then the reservation is released.
- Given a transport error, timeout, provider 5xx, unreadable success body, or settlement failure, then the reservation remains open and is returned as a reconciliation reference.
- Given an old open reservation, when the President lists reconciliation candidates, then the API returns read-only metadata and never resolves it automatically.
- Given authoritative provider usage and written evidence, when the President settles a reservation, then usage, reservation state and audit evidence commit atomically.
- Given evidence that the provider did not process or bill a request, when the President releases a reservation, then the release and audit evidence commit atomically; age or timeout alone MUST NOT authorize release.
- Given an already-resolved reservation or a non-President actor, when a resolution is attempted, then no accounting mutation occurs.

### US3 — Auditable administration (P1)
As President, I can inspect and update budgets and identity mappings.
- Given a non-President actor, when an admin endpoint is called, then it returns forbidden.
- Given a President update, when it succeeds, then an audit event is recorded.

## Functional requirements
- **FR-001**: Provider credentials MUST remain server-side and never be returned to agents or browsers.
- **FR-002**: Agent identity MUST be derived from authenticated server-side mapping, not request body fields.
- **FR-003**: Model IDs and pricing MUST be validated against server-side configuration.
- **FR-004**: Enabled global and agent budgets MUST be checked atomically before provider calls.
- **FR-005**: Actual provider token usage MUST settle reservations and update the usage ledger.
- **FR-006**: Failed calls MUST release reservations when failure is definitive; ambiguous outcomes MUST remain visible for reconciliation.
- **FR-007**: Only the President MAY manage budgets and identity mappings.
- **FR-008**: Budget and identity changes MUST be audited in the same database transaction as the change.
- **FR-009**: Provider requests MUST have a bounded timeout; ambiguous outcomes MUST never release reservations automatically.
- **FR-010**: Only the President MAY inspect and resolve open reservations; settlement requires authoritative usage and provider reference.
- **FR-011**: Reservation resolution, evidence persistence and audit logging MUST be atomic and concurrency-safe.
- **FR-012**: Releasing an ambiguous reservation MUST require explicit evidence of no provider processing or charge; age and timeout are insufficient.\n- **FR-013**: Every paid inference MUST require a durable per-agent idempotency key and request fingerprint before provider dispatch. Reuse with different content MUST be rejected.\n- **FR-014**: A completed idempotent request MUST replay its stored response without provider dispatch. Processing and ambiguous requests MUST never be automatically redispatched.\n- **FR-015**: Definitive failures MUST be recorded; a new provider attempt MUST require a new idempotency key.
- **FR-016**: Stale processing claims MUST be recoverable only by an active President; rows with no reservation may be marked failed, while rows with reservations MUST be quarantined as ambiguous.
- **FR-017**: Recovery MUST use row locks with SKIP LOCKED and commit state transitions with audit evidence in one transaction; it MUST NOT dispatch providers or release budget.

## Security, permissions and governance
Least privilege; active agent only for inference; President-only administration; secrets in hosting secret manager; no secret in source control or logs. Budgets default disabled until explicit configuration. No automatic payment or top-up. Stop requests when identity, quota, price or audit integrity cannot be established.

## Data and integrations
Neon PostgreSQL migrations add runtime identities, budget configuration, reservations and usage accounting. OpenAI Responses API is the only provider in this feature. Prices are configured server-side and must be verified before production use.

## Edge cases and failure modes
Quota exhaustion; invalid model; inactive agent; duplicate/concurrent reservation; month rollover with outstanding reservation; provider 4xx/408/5xx; network timeout; unreadable provider response; provider success with database settlement failure; missing price; oversized input/output; audit write failure.

## Success criteria
- **SC-001**: Automated tests prove unauthorized actors and over-budget requests cause zero provider calls.
- **SC-002**: Successful calls reconcile reserved cost with authoritative usage.
- **SC-003**: Failed and ambiguous calls have deterministic release/reconciliation behavior.
- **SC-004**: No provider secret is present in client-facing responses or committed source.

## Assumptions and unresolved questions
- OpenAI account billing and funding are managed outside this application.
- Production migration, secrets, model pricing and budget activation require separate explicit operations.