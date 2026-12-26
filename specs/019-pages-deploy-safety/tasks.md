# Tasks: GitHub Pages deployment safety — PR #21 follow-up

**Branch**: `fix/pr21-pages-main-only-gpt6-20261226`  
**Prerequisites**: President-approved coordination scope; shared acceptance criteria in [PR #51](https://github.com/offstep/chapeau-de-paille-/pull/51).

## Phase 1 — Setup and baseline

- [x] T001 Confirm PR #21 head SHA, base branch, overlapping PR #18 workflow changes, and package scripts — GitHub PR metadata and branch files — recorded in `agents/WORK_REGISTRY.md`.
- [x] T002 Read project constitution, relevant Spec Kit skills and Open Agent Skill `github-actions-generator` — governance/skill review — decisions recorded in the shared plan.
- [x] T003 Reuse the reviewed shared specification and plan — `specs/019-pages-deploy-safety/{spec.md,plan.md}` — branch-specific copy for this follow-up.

## Phase 2 — Implementation

- [x] T004 Apply the same final Pages workflow contract to an isolated branch based on PR #21 — `.github/workflows/pages.yml` — retain Node 22, Supabase public Vite config, tests/checks, build verification and main-only deploy/verify.
- [x] T005 Review workflow trigger filters, job conditions, permissions and concurrency — `.github/workflows/pages.yml` — static source review.

## Phase 3 — Build verification

- [x] T006 Run diagnostic tests — `city-3d` — `npm run test --if-present` passed in Pages run `51995192958`.
- [x] T007 Run syntax check — `city-3d` — `npm run check --if-present` passed in Pages run `51995192958`.
- [x] T008 Run city production build with existing public Vite variables — `city-3d` — `npm run build` passed in Pages run `51995192958`.
- [x] T009 Verify GitHub Actions Pages workflow on PR #52 head `b96251be5e433522017f2b169a4647bde83acf2f` — Pages run `51995192958` succeeded; deploy and verify were skipped as required for a PR event.

## Phase 4 — Handoff and governance

- [x] T010 Update registry and PR #18/#21 coordination comments with final head SHA and CI evidence — `agents/WORK_REGISTRY.md` and PR comments.
- [x] T011 Keep PR #52 in draft; no merge or production deployment performed — human review/approval boundary.

## Dependencies and completion

T004 depends on T001–T003. T005–T008 depend on T004. T009 depends on the committed workflow and PR creation. T010 depends on actual CI results. Merge and production deployment are explicitly outside this task and require separate approval.
