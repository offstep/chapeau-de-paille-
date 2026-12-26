# Tasks: Instagram OAuth Callback Diagnostics

## P1 — Safe stage diagnostics

- [ ] T001 Add RED tests for token-exchange, account-discovery, and persistence failure stages.
- [ ] T002 Assert diagnostic events exclude state, authorization code, app secret, access token, raw provider message, and request URL.
- [ ] T003 Add bounded allowlisted provider error metadata to the shared JSON fetch error.
- [ ] T004 Track callback stage transitions without changing successful OAuth behavior.
- [ ] T005 Emit one structured `social.oauth.callback.failed` event in the callback catch boundary.
- [ ] T006 Document event fields and Vercel log inspection.

## P2 — Verification and delivery

- [ ] T007 Run focused OAuth tests, syntax checks, and full test suite; record exact results.
- [ ] T008 Review diff for secret leakage, generic redirect preservation, and unrelated changes.
- [ ] T009 Open an isolated draft PR against `main`; do not merge or deploy.

## Approval boundary

- [ ] T010 President separately approves any merge, production deployment, secret change, or live OAuth retry.
