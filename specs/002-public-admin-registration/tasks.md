# Tasks: Public Registration and Admin Activation

- [x] T001 [P1] Add registration UI fields and mode toggle in `city-3d/index.html`.
- [x] T002 [P1] Implement Neon Auth email signup and pending-activation handling in `city-3d/src/main.js`.
- [x] T003 [P1] Add responsive registration styles in `city-3d/src/style.css`.
- [x] T004 [P1] Add technical `admin` role and limited grants in `src/domain/policy.mjs`.
- [x] T005 [P1] Add authorization regression tests in `test/policy.test.mjs`.
- [ ] T006 [P1] Run backend test and syntax checks (not yet executed).
- [ ] T007 [P1] Run frontend production build (GitHub Actions run #54 failed; job logs were unavailable, so cause is not yet confirmed).
- [ ] T008 [P1] Review changes for privilege escalation and hard-coded former identity.
- [ ] T009 [P1] After the user creates the account, assign `admin` / `active` to that exact new auth user ID through a trusted administrative operation; verify `/api/me`.
