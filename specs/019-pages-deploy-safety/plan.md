# Implementation Plan: GitHub Pages deployment safety

**Branch**: `fix/pr18-pages-production-trigger-gpt6-20261226`  
**Spec**: [spec.md](./spec.md)

## Summary

Replace the feature-branch production deployment trigger with a build-only pull-request path and a main-only publication gate. Preserve the Pages build requirements introduced by PR #21. Apply the same final workflow contract through isolated follow-ups based on PR #18 and PR #21; neither original branch is edited.

## Technical context

- Runtime / language: GitHub Actions YAML; Node.js 22 for the city frontend.
- Existing persistence: none changed.
- HTTP layer: none changed.
- Tests: existing `city-3d/npm test`, `city-3d/npm run check`, and `city-3d/npm run build`.
- Existing architecture: GitHub Pages artifact built from `city-3d/dist`; deploy uses `actions/deploy-pages@v4`.
- External dependencies: existing GitHub Actions checkout/setup-node/configure-pages/upload-pages-artifact/deploy-pages actions only.

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`.
- [x] Permissions and approval boundaries documented.
- [x] No new secrets or privileged credentials added to source control.
- [x] Audit evidence is the PR, registry entry and Actions run.
- [x] Production deployment remains behind the main-ref gate and separate user authorization.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| How to preserve PR #21 without breaking PR #18? | PR #18's package manifest has only dev/build/preview scripts and uses the older Neon dependency; PR #21 adds test/check scripts and Supabase dependency/config. | Keep Node 22 and the public build config; invoke test/check via `npm run ... --if-present`. | Checks run on branches that define them and do not break the older PR #18 branch or import unrelated auth code. |
| How to validate PRs safely? | PR events can build an artifact without calling deploy-pages. | Run build/test on PRs; gate deploy and live verification to main only. | A preview is not claimed without an isolated Pages target. |
| How to avoid cancellation races? | Existing single `github-pages` concurrency group is shared by all events. | Use a PR-number concurrency key for PRs and a ref-based key otherwise. | PR checks cannot cancel the main deployment. |
| What base branches need PR checks? | PR #21 targets `main`; PR #18 targets `feat/mvp-operational-core`; PR #51 targets the PR #18 head; PR #52 targets the PR #21 head. | Include `main`, `feat/mvp-operational-core`, `feat/command-center-ui-integration`, and `feat/supabase-auth`. | Ensure both original PRs and both stacked repairs are validated. |

## Architecture and data model

No application architecture or data model changes. The workflow has one build job with read-only Pages access, a main-only deploy job with Pages write/OIDC permissions, and a main-only live-site verification job.

## API / contracts

No API contract changes. Build-time Vite variables remain the existing public values from PR #21. They are compiled into client assets by design and are not server secrets.

## Files affected

- `.github/workflows/pages.yml` — preserve PR #21's frontend build checks/configuration; add supported PR base filters, isolate concurrency, and gate deployment/verification to main.
- `specs/019-pages-deploy-safety/spec.md` — acceptance requirements.
- `specs/019-pages-deploy-safety/plan.md` — design and decisions.
- `specs/019-pages-deploy-safety/tasks.md` — traceable implementation/verification checklist.

## Testing and verification

- [ ] Parse/review workflow YAML and all event/job conditions.
- [ ] `npm test` in `city-3d`.
- [ ] `npm run check` in `city-3d`.
- [ ] `npm run build` in `city-3d` with the existing public Vite build variables.
- [ ] GitHub Actions CI on the repair pull request.
- [ ] Confirm deploy and verify conditions are main-only; do not trigger a production deployment as a test.

## Rollout, migration and rollback

No migration. Keep PR in draft until CI and review pass. Do not merge or deploy. If validation fails, keep original PR #18 and #21 branches untouched and revise or close only the isolated repair PR.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| PR #21 changes the same workflow | Lost Supabase build config or merge conflict | Copy its required build steps into the repair and keep its owner branch untouched. |
| Manual dispatch on a feature ref | Accidental public site replacement | Explicit main-ref condition on deploy and verify jobs. |
| PR concurrency cancels production | Interrupted release | Per-PR concurrency group separate from main. |
| Public key mistaken for a secret | Incorrect security handling | Keep only the existing publishable key and label it as public client configuration. |
