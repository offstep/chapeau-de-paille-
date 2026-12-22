# Tasks: Internal service identities

**Prerequisites**: PR #9 gateway branch and reviewed [spec.md](./spec.md).

## Phase 1 — Schema
- [x] T001 Add credential table, active lookup index and agent FK.

## Phase 2 — Authentication (US2)
- [x] T002 Parse service bearer tokens and hash for lookup.
- [x] T003 Reject expired/revoked/unknown credentials and inactive agents.
- [x] T004 Bind actor identity to credential's agent UUID.

## Phase 3 — Lifecycle (US1, US3)
- [x] T005 Add President-only credential issuance with one-time secret return.
- [x] T006 Add President-only revocation endpoint.
- [x] T007 Preserve existing Neon Auth agent mapping compatibility.

## Phase 4 — Verification
- [x] T008 Add API tests for President-only issuance/revocation, agent denial and malformed identifier rejection; database-backed valid/expired/revoked token cases remain open.
- [x] T009 Verify raw token is returned only once, the database stores SHA-256 only, and no server log path prints the Authorization header or raw token.
- [x] T010 Run full backend suite and isolated migration test — latest GitHub Actions CI passed (54 tests, 0 failures); migration 007 table exists on `ai-usage-governor-validation`; read-only check found zero credentials issued.
- [x] T011 Review endpoint authorization; issuance and revocation now write audit events in the same database transaction as the credential change.
- [x] T012 Propagate service-identity database failures to the server's 503 path instead of disguising outages as invalid credentials; pass the injected environment to database initialization.
- [x] T013 Enforce strict UUID shape for credential revocation.

## Completion notes
Implementation is present in the PR. The checklist deliberately leaves tests, secret-redaction review, isolated migration verification and audit review open until evidence is recorded.

## Review notes — 2026-12-22

- CI workflow `Chapeau de Paille CI` completed successfully on the PR head.
- Migration 007 is present on the isolated Neon branch `ai-usage-governor-validation`; the credential table and unique token-hash index were confirmed.
- Issuance and revocation write audit events in the same database transaction as the credential mutation.
- Remaining gap: database-backed authentication tests for valid, expired, revoked, unknown credentials and deactivated agents. Do not treat this as fully verified until those cases are exercised.

- [ ] T014 Add and execute database-backed service credential integration tests for valid, expired, revoked, unknown tokens and inactive agents. A PostgreSQL integration test file now exists at `test/agent-service-identities.integration.test.mjs` and requires `TEST_DATABASE_URL`; its Node test has not yet been executed against Neon. On the isolated Neon validation branch, a temporary SQL integration exercise using the same authentication lookup/update predicate passed for valid, expired, revoked, unknown and paused-agent credentials; fixtures were deleted and cleanup verified (0 test agents, 0 test credentials).
