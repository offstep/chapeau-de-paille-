# Tasks: accès public à la Cité centrale

**Prerequisites**: spec and plan reviewed; implementation is limited to the public entry shell.

## Phase 1 — Setup
- [x] T001 Read repository rules, operational constitution, Spec Kit templates, Neon Auth skill and Open Agent UI/UX skill.
- [x] T002 Inspect current main SHA, auth flow, existing server-backed access checks, and open PR overlap.
- [x] T003 Reserve an isolated branch and record the PR #21 / #18 overlap in the work registry.

## Phase 2 — User Story 1: public entry
- [ ] T004 Add regression tests for the UI administrative-access policy.
- [ ] T005 Implement public-by-default city entry and optional sign-in entry point in `city-3d/src/main.js`.
- [ ] T006 Keep account sign-out available without reinstating the blocking gate.

## Phase 3 — User Story 2: least privilege
- [ ] T007 Verify only active admin/president identities expose the existing account-management controls.
- [ ] T008 Verify anonymous API calls still fail locally without a token and remain subject to server authorization.

## Phase 4 — Final verification
- [ ] T009 Run `node --test`, `node --check src/main.js`, and `npm run build` in `city-3d`.
- [ ] T010 Review final diff for accidental backend, migration, auth-provider, secret or workflow changes.
- [ ] T011 Update the registry with exact head SHA, CI evidence, PR and remaining coordination notes.

## Dependencies and completion
- No backend or database dependency.
- The feature PR remains draft until the active PR #21 owner has a chance to coordinate the shared `main.js` scope.
- No merge or production deployment is included.
