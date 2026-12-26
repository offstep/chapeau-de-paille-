# Tasks: YouTube Google OAuth Error Diagnostics

**Task**: CDP-2026-1227-001  
**Spec**: spec.md  
**Plan**: plan.md

## P1 — Safe Google diagnostics

- [ ] **T001** Add a deterministic YouTube callback regression test for a structured Google 403. File: test/social-oauth.test.mjs. Depends on: none. Verify: node --test test/social-oauth.test.mjs.
- [ ] **T002** Extend jsonFetch to extract only bounded Google status, first errors[].reason, and errors[].domain, while preserving Meta fields. File: src/application/social-oauth-service.mjs. Depends on: T001. Verify: T001 and existing Instagram diagnostic tests pass.
- [ ] **T003** Add the three safe fields to the fixed callback failure event allowlist. File: src/application/social-oauth-service.mjs. Depends on: T002. Verify: regression test confirms values and rejects raw message/credentials.
- [ ] **T004** Document provider-neutral and Google-specific diagnostic fields and their interpretation. File: docs/social-studio-backend.md. Depends on: T003. Verify: documentation matches emitted event keys.
- [ ] **T005** Run focused tests, npm run check, and npm test; record exact results. Files: test suite and task evidence. Depends on: T001–T004.

## Approval-gated actions — not part of this task

No production OAuth attempt, environment-variable or secret change, Google Cloud configuration, merge, or deployment is authorized by this task. These require separate explicit approval.

## Rollback

Revert this isolated branch/PR. No database migration or external state change is involved.
