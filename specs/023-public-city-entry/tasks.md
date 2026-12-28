# Tasks: accès public à la Cité centrale

**Prerequisites**: spec and plan reviewed; implementation is limited to the public entry shell.

## Phase 1 — Setup
- [x] T001 Read repository rules, operational constitution, Spec Kit templates, Neon Auth skill and Open Agent UI/UX skill.
- [x] T002 Inspect current main SHA, auth flow, existing server-backed access checks, and open PR overlap.
- [x] T003 Reserve an isolated branch and record the PR #21 / #18 overlap in the work registry.

## Phase 2 — User Story 1: public entry
- [x] T004 Add regression tests for the UI administrative-access policy (3 policy cases; CI city diagnostic suite passed).
- [x] T005 Hide the auth gate in the initial `city-3d/index.html` and implement public-by-default entry plus optional sign-in in `city-3d/src/main.js`.
- [x] T006 Keep account sign-out available without reinstating the blocking gate.

## Phase 3 — User Story 2: least privilege
- [x] T007 Verify only active admin/president identities expose the existing account-management controls (policy tests 3/3).
- [x] T008 Verify `apiRequest` still rejects requests without a token; server-side authorization and backend routes were not changed.

## Phase 4 — Final verification
- [x] T009 CI validation: Chapeau de Paille CI run `52348695197` success (151/151 root tests, city build and syntax check); 3D City Build run `52348695227` success; Pages run `52348695214` success (city diagnostic 5/5, dashboard tests 10/10, city and dashboard builds).
- [x] T010 Review final diff: only registry, city HTML/JS entry behavior, UI access policy/tests, and Spec-Kit docs changed; no backend, migration, auth-provider, secret or workflow changes.
- [x] T011 Update the registry with tested head SHA, CI evidence, PR #58 and remaining coordination notes.

## Dependencies and completion
- No backend or database dependency.
- The feature PR remains draft until the active PR #21 owner has a chance to coordinate the shared `main.js` scope.
- No merge or production deployment is included.


## Validation evidence

- Initial HTML now marks `#auth-gate` as `hidden`; a regression test checks that this is true before JavaScript loads, preventing a flash of the login page.

- Tested code commit: `181f6358b3647464884660d467e5a5230957f1d1`.
- Chapeau de Paille CI: run [52349462061](https://github.com/offstep/chapeau-de-paille-/actions/runs/52349462061) — success; 152/152 tests passed, city frontend build and repository syntax check passed.
- 3D City Build: run [52349462059](https://github.com/offstep/chapeau-de-paille-/actions/runs/52349462059) — success.
- Pages build: run [52349462088](https://github.com/offstep/chapeau-de-paille-/actions/runs/52349462088) — success; city diagnostic tests 5/5, dashboard tests 10/10, city build, dashboard build and artifact upload passed. Deploy and live verification were skipped because this was a pull-request event.
- An initial CI attempt caught an over-escaped word-boundary regex in the new HTML regression test; it was corrected in `181f6358b3647464884660d467e5a5230957f1d1`, then the final CI passed.
- Manual browser interaction was not performed. The PR remains draft because PR #21 also has an active, owner-unidentified change to `city-3d/src/main.js`; coordination comments were posted, with no owner response at last check.
