# Tasks: YouTube Google OAuth Error Diagnostics

**Task**: CDP-2026-1227-001  
**Spec**: spec.md  
**Plan**: plan.md

## P1 — Safe Google diagnostics

- [x] **T001** Add a deterministic YouTube callback regression test for a structured Google 403. File: test/social-oauth.test.mjs. Depends on: none. Verify: node --test test/social-oauth.test.mjs.
- [x] **T002** Extend jsonFetch to extract only bounded Google status, first errors[].reason, and errors[].domain, while preserving Meta fields. File: src/application/social-oauth-service.mjs. Depends on: T001. Verify: T001 and existing Instagram diagnostic tests pass.
- [x] **T003** Add the three safe fields to the fixed callback failure event allowlist. File: src/application/social-oauth-service.mjs. Depends on: T002. Verify: regression test confirms values and rejects raw message/credentials.
- [x] **T004** Document provider-neutral and Google-specific diagnostic fields and their interpretation. File: docs/social-studio-backend.md. Depends on: T003. Verify: documentation matches emitted event keys.
- [x] **T005** Run focused tests, npm run check, and npm test; record exact results. Files: test suite and task evidence. Depends on: T001–T004.

## Approval-gated actions — not part of this task

No production OAuth attempt, environment-variable or secret change, Google Cloud configuration, merge, or deployment is authorized by this task. These require separate explicit approval.

## Rollback

Revert this isolated branch/PR. No database migration or external state change is involved.


## Convergence review — 2026-12-27

- [x] SC-001 / FR-001–FR-003: structured Google 403 metadata appears in the existing callback failure event; exact-head regression test passed.
- [x] SC-002 / FR-004–FR-006: provider message, OAuth state/code, access token, client ID/secret and request URL are absent from event/redirect; fixed allowlist and generic redirect retained.
- [x] SC-003 / FR-007: all existing Meta OAuth regression tests pass.
- [x] SC-004: no scopes, token handling, persistence, schema or production settings changed.
- No convergence gaps identified. No live Google OAuth call, merge or deployment performed.
- Validation evidence: GitHub Actions run 52023687342, commit 53e8bd24be74926f0f6cd9d5f62905c7727ea1f2 — CI success; 148 tests passed, 0 failed; syntax check and city dashboard build passed.
