# Tasks: Instagram Meta Unified Login

## P1 — President can initiate Unified Login

- [ ] T001 [P1] Add RED test for Unified Login authorization URL parameters and omission of `scope` in `test/social-oauth.test.mjs`; verify the test fails before implementation.
- [ ] T002 [P1] Add `SOCIAL_META_INSTAGRAM_CONFIG_ID` configuration validation and Unified Login authorization URL construction in `src/application/social-oauth-service.mjs`; verify with T001.
- [ ] T003 [P1] Add platform configuration-status coverage for Unified Login config ID in `test/social-oauth.test.mjs`; verify the dashboard reports configured only when required backend values exist.

## P1 — Callback exchanges token and discovers assigned accounts

- [ ] T004 [P1] Add RED tests for Unified Login GET token exchange, no `fb_exchange_token` exchange, and no `scope` parameter in `test/social-oauth.test.mjs`.
- [ ] T005 [P1] Add Unified Login token exchange in `src/application/social-oauth-service.mjs`; honor Meta-returned expiry and skip legacy token extension.
- [ ] T006 [P1] Add RED tests for `/me` business identity and `/assigned_instagram_accounts` multi-account discovery in `test/social-oauth.test.mjs`.
- [ ] T007 [P1] Implement assigned Instagram account discovery and business metadata persistence in `src/application/social-oauth-service.mjs`.
- [ ] T008 [P1] Add callback tests for empty assigned-account response, invalid state, provider mismatch, and token secrecy in `test/social-oauth.test.mjs`.

## P2 — Compatibility and documentation

- [ ] T009 [P2] Add regression assertions proving legacy Facebook OAuth and non-Meta providers retain their existing scopes and PKCE behavior in `test/social-oauth.test.mjs`.
- [ ] T010 [P2] Update `docs/social-studio-backend.md` with the new backend-only environment variable, Meta setup prerequisites, and remaining non-implemented webhook/App Review work.
- [ ] T011 [P2] Run `node --test test/social-oauth.test.mjs`, `npm run check`, and `npm test`; record exact results and investigate all failures.
- [ ] T012 [P2] Review diff for secrets, scope leakage, authorization regressions, and unrelated file changes; open a draft PR against `main` without merging or deploying.

## Approval boundary

- [ ] T013 [P1] President configures the Meta configuration ID and App Secret in Vercel and explicitly approves a live connection test; this task is outside the code PR.
- [ ] T014 [P2] President separately approves deployment/merge after reviewing CI and PR; no production mutation is authorized by this task list.
