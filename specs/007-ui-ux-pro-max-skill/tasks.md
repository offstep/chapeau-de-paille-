# Tasks: UI/UX Pro Max skill

**Prerequisites**: reviewed [spec.md](./spec.md).

## Phase 1 — Vendor
- [x] T001 Add skill entry point and usage instructions.
- [x] T002 Add upstream license and attribution.
- [x] T003 Add local search scripts, references and design datasets.

## Phase 2 — Verification
- [ ] T004 Verify exact upstream commit/version and provenance.
- [x] T005 Validate skill metadata and referenced file paths.
- [x] T006 Run the README UX, React stack and design-system search examples with Python 3 in GitHub Actions (all passed).
- [ ] T007 Audit data-family licenses and generated dataset snapshots.
- [x] T008 Review size/performance impact of the vendored skill — 51 files / 3.49 MB; it is stored under `.agents/` and is not bundled into the application runtime.

## Phase 3 — Adoption
- [ ] T009 Confirm skill discovery by the target agent runtime.
- [ ] T010 Obtain review before merge.

## Completion notes
The skill files are present in the PR, but local execution and licensing/provenance checks have not yet been demonstrated.

## Audit notes
- The 40 bundled data files match upstream main commit `80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14`; this is a comparison reference, not proof of the original import commit.
- Google Fonts license metadata was checked (OFL, Apache-2.0 and UFL); Phosphor Icons 2.1.1 upstream package is MIT. Other data families still require license/provenance review.
- The skill is installed under `.agents/skills/` for Codex-style repository discovery. It has not been integrated into Chapeau's hosted agent runtime.
