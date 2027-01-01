# Feature Specification: Provider-Neutral Mission Inference

**Feature Branch**: `feat/custom-openai-compatible-api-gpt6-20270101`
**Created**: 2027-01-01
**Status**: Draft
**Input**: Enable an explicitly selected integration connection and model to execute a mission, with provider-aware budget reservation, settlement, idempotency and audit.

## User Scenarios & Testing

### User Story 1 - Select a provider for a mission (P1)
A President or authorized mission manager chooses a previously tested integration connection and a model when creating or configuring a mission. No provider or model is silently selected.

**Acceptance Scenarios**
1. A mission with no provider selection remains queued but cannot dispatch paid inference.
2. A mission stores an immutable execution selection: connection ID, provider ID, model ID and pricing version/snapshot reference.
3. The worker verifies that the connection is still active, tested, belongs to the selected provider, and has a decryptable server-side secret before dispatch.
4. The browser receives neither ciphertext nor decrypted credentials.

### User Story 2 - Enforce provider-aware budgets (P1)
A mission uses the same global enable switch, per-agent monthly budget, model allow-list and optional mission budget regardless of provider.

**Acceptance Scenarios**
1. Pricing is configured server-side by provider ID and model ID; missing, zero-only or invalid rates block before dispatch.
2. Reservations atomically include provider, model, mission, agent and the pricing snapshot used for the estimate.
3. Settlement uses provider-reported token usage normalized into canonical input/output token counts and the stored pricing snapshot.
4. Missing usage, ambiguous transport outcomes or settlement failures quarantine the idempotency key and reservation; no automatic redispatch occurs.
5. The global spending ceiling remains unlimited; per-agent and positive mission budgets remain enforced.

### User Story 3 - Preserve provider isolation and auditability (P1)
Each mission dispatch uses only the connection explicitly selected for that mission.

**Acceptance Scenarios**
1. A connection ID supplied by a browser or task payload is never trusted without a server-side lookup and authorization check.
2. A changed/deactivated connection, revoked secret or provider mismatch blocks execution before paid dispatch.
3. Idempotency hashes include provider ID, connection ID, model, mission, input and output limit.
4. Audit records identify provider/model/connection reference and costs without storing prompts, API keys or secret material.

## Requirements

- **FR-001**: Provider selection MUST be explicit and persisted per mission; there MUST be no OpenAI or other provider default.
- **FR-002**: Only active, tested integration connections with server-side encrypted credentials may be used.
- **FR-003**: Provider and model identity MUST be included in budget reservations, settlement and audit records.
- **FR-004**: The pricing configuration MUST be server-side, validated, provider/model scoped and snapshotted at reservation time.
- **FR-005**: Reservation MUST atomically enforce global enablement, active agent identity, agent monthly budget/model allow-list and any positive mission budget.
- **FR-006**: Settlement MUST use canonical token usage and the exact pricing snapshot used for the reservation; missing or malformed usage MUST NOT be treated as zero-cost success.
- **FR-007**: Provider dispatch MUST use a durable idempotency claim and a stable work-item key. Ambiguous outcomes MUST never be automatically retried.
- **FR-008**: Credentials MUST remain encrypted at rest and must never be returned to the browser, logs, audit metadata or error responses.
- **FR-009**: The first provider-neutral release remains one text-generation step per invocation. MCP/tools, browsing, autonomous loops and external side effects remain out of scope.
- **FR-010**: Existing OpenAI missions and custom OpenAI-compatible missions MUST use the same budget and settlement invariants.

## Security and release gates

- Migration tests for provider-aware reservations, locking, rollback, settlement and budget boundaries.
- Adapter contract tests for OpenAI-compatible response usage variants and safe error handling.
- Integration tests for inactive/revoked connections, provider mismatch, missing pricing, missing usage, ambiguous transport and idempotent replay.
- Independent review of provider connection authorization and the custom HTTPS/DNS pinning layer.
- No production migration, secret provisioning, merge or deployment without explicit approval.
