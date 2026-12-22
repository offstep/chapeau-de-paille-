# Feature Specification: Internal service identities for AI agents

**Branch**: `feat/agent-service-identities`  
**Status**: Implemented in PR #12; review required  
**Approving authority**: President

## Problem and desired outcome
Software agents should not need personal email, Gmail or human Neon Auth accounts to authenticate. Each agent needs a revocable technical identity bound to one active agent record and compatible with the central AI gateway.

## Scope
### In scope
- President-issued agent service credentials.
- One-time secret display, hashed-at-rest storage, expiry and revocation.
- Bearer authentication that resolves the agent identity from the credential.
- Compatibility with existing human Neon Auth mappings.
### Out of scope
- Creating Gmail or email inboxes for agents.
- Storing plaintext service credentials in the database, browser or repository.
- Autonomous authority expansion, budget changes or payment permission.

## User stories and acceptance scenarios
### US1 — Issue an agent credential (P1)
As President, I can issue a credential for an existing active agent.
- Given an active agent UUID and valid expiry, when I create a credential, then a random secret is returned once and only its SHA-256 hash is stored.
- Given an invalid or inactive agent, when I request a credential, then issuance is rejected.

### US2 — Authenticate a service agent (P1)
As a runtime, I can authenticate using a bearer service token.
- Given a valid, active, unexpired credential, when it is used, then the authenticated actor is the credential's linked agent.
- Given an expired, revoked, unknown or malformed credential, when it is used, then access is denied.
- Given a client-supplied agent ID, when the request is processed, then identity remains determined by the credential.

### US3 — Revoke a credential (P1)
As President, I can revoke a compromised or obsolete credential.
- Given a credential ID, when President revokes it, then the next authentication attempt is denied.
- Given a non-President actor, when issue/revoke is attempted, then the endpoint returns forbidden.

## Functional requirements
- **FR-001**: Credentials MUST be generated with cryptographically secure randomness and a non-ambiguous prefix.
- **FR-002**: Only a one-way SHA-256 hash and non-secret metadata MUST be persisted.
- **FR-003**: The raw secret MUST be returned only at creation and never logged.
- **FR-004**: Credentials MUST be scoped to one active agent and expire within 1–365 days (90-day default).
- **FR-005**: Authentication MUST reject expired, revoked, unknown and inactive-agent credentials.
- **FR-006**: Only the President MAY issue or revoke credentials.
- **FR-007**: Credential use SHOULD update last-used metadata without exposing the secret.
- **FR-008**: Existing human Neon Auth agent mappings MUST remain compatible.

## Security, permissions and governance
President-only lifecycle management; least privilege; credential secret goes directly to runtime secret manager after one-time display. Store hash only. Revocation is immediate for subsequent requests. Credential does not itself grant budget, model governance, wallet or payment privileges. Audit issue/revoke events and never log Authorization header or raw token.

## Data and integrations
Neon migration adds `agent_service_credentials` linked to active agent UUID. Authentication integrates with existing HTTP auth and `/api/ai/responses` gateway. Runtime stores credential in an external secret manager.

## Edge cases and failure modes
Credential expired between requests; revoked credential; agent deactivated; duplicate tokens; hash collision (unique constraint); database unavailable during auth; last-used update failure; malformed bearer header; secret accidentally copied to logs.

## Success criteria
- **SC-001**: Valid token authenticates only its linked agent.
- **SC-002**: Expired/revoked/unknown tokens are rejected.
- **SC-003**: Database contains no plaintext credential.
- **SC-004**: Non-President cannot issue or revoke.
- **SC-005**: No email account is required for agent runtime authentication.

## Assumptions and unresolved questions
- Credentials are stored in a proper runtime secret manager; no credential has been issued as part of this PR.
- Expiration is mandatory; legacy NULL values are backfilled to `created_at + 90 days`.
- The President can list non-secret credential metadata; token hashes and raw secrets are never returned.