# Implementation Plan: Internal service identities

**Branch**: `feat/agent-service-identities`  
**Spec**: [spec.md](./spec.md)

## Summary
Extend HTTP authentication to accept scoped service bearer tokens for agents, and add President-only create/revoke endpoints. Preserve human Neon Auth identity mappings for compatibility.

## Technical context
Node.js ES modules; existing HTTP auth in `src/http/auth.mjs`; server endpoints in `src/server.mjs`; Neon PostgreSQL migration; built-in Node test runner.

## Governance gate
- [x] Technical identity is separate from email identity.
- [x] Secret generated with secure randomness and hashed before persistence.
- [x] President-only issuance/revocation.
- [x] Expiry and revocation checked on authentication.
- [ ] Audit/log review and isolated migration validation before production.

## Architecture and data model
Migration `007_agent_service_identities.sql` adds credential UUID, agent UUID, token hash, visible prefix, label, creator, creation/expiry/last-used/revoked timestamps. Auth hashes the supplied bearer token and resolves an active credential joined to an active agent. Server endpoints issue one-time `cpa_` token and revoke by credential UUID.

## API contracts
- `POST /api/ai/credentials`: President issues a credential for an active agent with optional label and expiry (1–365 days; 90 default); returns raw token once.
- `GET /api/ai/credentials`: President lists up to 500 credentials with non-secret metadata only.
- `POST /api/ai/credentials/revoke`: President revokes by credential ID.
- `POST /api/ai/responses`: accepts service bearer identity or existing Neon Auth mapping.

## Files affected
- `migrations/013_agent_service_identities.sql`
- `src/http/auth.mjs`
- `src/server.mjs`
- `docs/openai-usage-gateway.md`

## Testing and verification
- [x] Database integration tests cover valid, expired, revoked, unknown tokens and inactive agents.
- [x] President-only issue/revoke/list authorization tests and malformed-ID tests are present.
- [x] Raw tokens are never stored or logged; inventory returns metadata only.
- [ ] Re-run full suite and isolated migration validation after hardening.

## Rollout and rollback
Apply migration after PR #9 gateway migration. Issue credentials only after deployment and secure runtime secret storage are ready. Revoke compromised tokens immediately. Rollback by disabling service-token auth; retain credential rows for audit and incident review.

## Risks and mitigations
| Risk | Mitigation |
|---|---|
| Token exposure | One-time response, hash-at-rest, secret manager, redacted logs |
| Agent impersonation | Identity resolved from credential, not body |
| Credential survives agent deactivation | Join active agent on each auth |
| Migration ordering | PR depends on #9; apply only after parent migration |
