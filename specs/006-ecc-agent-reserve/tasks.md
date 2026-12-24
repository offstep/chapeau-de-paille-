# Tasks: ECC 72-agent standby reserve

## Import and provenance
- [x] T001 Confirm the pinned ECC source commit and MIT license.
- [x] T002 Verify exactly 72 ECC profile Markdown files in the source library.
- [x] T003 Copy the 72 source profiles verbatim into `agents/ecc/`.
- [x] T004 Add the 72-entry standby registry and MIT license.
- [x] T005 Document the distinction between ECC reserve profiles and 14 Codex-native VoltAgent subagents.
- [x] T006 Document the 83-profile canonical roster and the standby/on-demand activation policy.

## Verification
- [x] T007 Add automated registry integrity and file-presence tests.
- [ ] T008 Run GitHub Actions CI and inspect the test result.
- [ ] T009 Review the PR diff for complete source preservation and unintended runtime changes.

## Explicitly deferred
- Runtime activation, Neon agent registration, service credentials, tool grants, provider budgets, migrations, background scheduling and production deployment.
