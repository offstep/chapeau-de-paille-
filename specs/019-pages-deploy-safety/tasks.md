# Tasks: GitHub Pages deployment safety

**Prerequisites**: President-approved repair scope; reviewed `spec.md` and `plan.md`.

## Phase 1 — Setup and baseline

- [x] T001 Confirm PR #18 head SHA, base branch, PR #21 overlap, and original workflow behavior — GitHub PR metadata and workflow files — recorded in `agents/WORK_REGISTRY.md`.
- [x] T002 Read project constitution, Spec Kit workflow and Open Agent Skill `github-actions-generator` — skill and governance review — decisions recorded in `plan.md`.

## Phase 2 — Specification and implementation

- [x] T003 Write acceptance criteria and technical plan — `specs/019-pages-deploy-safety/{spec.md,plan.md}` — reviewed against both constitutions.
- [x] T004 Update the isolated Pages workflow — `.github/workflows/pages.yml` — retain PR #21 build configuration and enforce main-only deploy/verify.
- [x] T005 Review workflow trigger filters, job conditions, permissions and concurrency — `.github/workflows/pages.yml` — static source review; runtime validation is tracked separately in T009.

## Phase 3 — Build verification

- [ ] T006 Run city diagnostic tests when the script exists — `city-3d` — `npm run test --if-present`.
- [ ] T007 Run city module syntax checks when the script exists — `city-3d` — `npm run check --if-present`.
- [ ] T008 Run city production build with existing public Vite variables — `city-3d` — `npm run build`.
- [ ] T009 Verify GitHub Actions CI for the exact repair head SHA — PR follow-up — all required jobs successful.

## Phase 4 — Handoff and governance

- [ ] T010 Update registry and PR #21 coordination note with final head SHA, test evidence and remaining review requirements — `agents/WORK_REGISTRY.md` and PR comments.
- [ ] T011 Keep the PR in draft; do not merge or deploy — human review/approval boundary.

## Dependencies and completion

T004 depends on T001–T003. T005–T008 depend on T004. T009 depends on the committed workflow and PR creation. T010 depends on actual CI results. Merge and production deployment are explicitly outside this task and require separate approval.
