# Feature Specification: GitHub Pages deployment safety

**Branch**: `fix/pr18-pages-production-trigger-gpt6-20261226`  
**Date**: 2026-12-26  
**Status**: Draft — implementation authorized for isolated review  
**Owner / approving authority**: President authorized the coordinated repair; merge and production deployment remain separately gated.

## Problem and desired outcome

The Pages workflow on the command-center feature branch can deploy a feature-branch push into the same `github-pages` environment used by production. This makes a purported preview capable of replacing the public site. A concurrent Supabase Auth PR also adds required build configuration to the same workflow file.

The desired outcome is one compatible workflow that preserves the Supabase-enabled city build and validates pull requests without allowing them to publish to the production Pages environment.

## Scope

### In scope
- Build and validate pull requests targeting any of these base branches: `main`, `feat/mvp-operational-core`, `feat/command-center-ui-integration`, and `feat/supabase-auth`.
- Preserve Node.js 22, run diagnostic test/check scripts when the checked-out branch defines them, and retain the Supabase publishable Vite configuration, API base URL and generated-homepage verification from PR #21.
- Permit the production Pages deployment and live-site verification only for a push or manual dispatch on `main`.
- Isolate concurrency groups so pull-request builds cannot cancel a production Pages run.
- Record the combined workflow contract and verification tasks.

### Out of scope
- Editing or force-pushing PR #21's owner branch.
- Creating a separate preview Pages site or changing domains/environments.
- Changing Supabase credentials, redirect allowlists, auth behavior, production secrets, or backend configuration.
- Merging PR #18/#21, deploying production, or changing repository Pages settings.

## User stories and acceptance scenarios

### US1 — Safe pull-request validation (Priority: P1)

As a contributor, I want pull requests to build and run checks without deploying to the public Pages site, so that review cannot replace production.

**Independent test:** Trigger a pull-request workflow targeting each supported base branch and inspect job conditions and permissions.

- Given a pull request targeting `main`, when the workflow runs, then build/tests execute and the deploy/live-verify jobs are skipped.
- Given a pull request targeting `feat/mvp-operational-core`, `feat/command-center-ui-integration`, or `feat/supabase-auth`, when the workflow runs, then the same build-only behavior applies.
- Given a pull request, when its workflow runs, then it does not acquire the `github-pages` deployment environment or `pages:write` / `id-token:write` permissions.

### US2 — Main-only publication (Priority: P1)

As the site owner, I want only the main branch to publish the public Pages site, so that feature work cannot replace production.

**Independent test:** Inspect trigger filters and deploy/verify job conditions for push and manual-dispatch events.

- Given a push to `main`, when build succeeds, then deploy and live-site verification may run.
- Given a manual dispatch on `main`, when build succeeds, then deploy and live-site verification may run.
- Given a manual dispatch on any non-main branch, when build succeeds, then deploy and live-site verification are skipped.
- Given a push to a feature branch, when a Pages workflow file exists there, then it does not trigger this workflow's production deployment path.

### US3 — Preserve the shared build contract (Priority: P1)

As a maintainer, I want the Supabase Auth PR's build configuration retained in the combined workflow, so that deployment hardening does not regress its frontend build.

**Independent test:** Inspect the workflow and confirm Node 22, `npm test`, `npm run check`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_API_BASE_URL`, and generated homepage checks remain present.

- Given a PR build with diagnostic scripts present, when the workflow runs, then tests and syntax checks execute before the frontend build.
- Given a legacy branch without those scripts, when the workflow runs, then the optional checks skip cleanly and the frontend build still runs.
- Given a PR build, when the frontend is built, then the existing public Vite configuration is available to the build.
- Given the workflow runs, when a PR and main build execute concurrently, then the PR concurrency group cannot cancel the main deployment run.

## Functional requirements

- **FR-001**: The workflow MUST trigger pull-request validation for the four explicitly supported base branches: `main`, `feat/mvp-operational-core`, `feat/command-center-ui-integration`, and `feat/supabase-auth`.
- **FR-002**: Push-triggered Pages runs MUST be limited to `main`.
- **FR-003**: The deploy job MUST require `github.ref == 'refs/heads/main'` and a non-pull-request event.
- **FR-004**: The live-site verification job MUST use the same main-only event guard and depend on successful deployment.
- **FR-005**: Pull-request builds MUST NOT receive deployment-environment access or write/id-token permissions.
- **FR-006**: The build MUST retain Node.js 22, dependency installation, run diagnostic test/check scripts when defined, Supabase public Vite config, API base URL, static build, homepage verification and Pages artifact upload.
- **FR-007**: Pull-request concurrency groups MUST be isolated from the main deployment concurrency group.
- **FR-008**: A manual dispatch on a non-main ref MUST be build-only.
- **FR-009**: No private key, server secret, or credential may be introduced into the workflow. The Supabase publishable key is public client configuration already present in PR #21.

## Security, permissions and governance

- Roles and permissions: build job is read-only; deploy job alone receives Pages write and OIDC permissions.
- Approval boundary: this repair is authorized for code review and CI only. Merge, Pages settings changes, and production deployment remain separately authorized actions.
- Sensitive data and secrets: retain only the existing public Supabase publishable client configuration; do not add server secrets.
- Audit evidence: registry entry, PR description, commit SHA and GitHub Actions run.
- Stop / rollback behavior: keep the original PR branches unchanged; close/revert the isolated follow-up if validation fails or a required build contract is missing.

## Data and integrations

- Entities and ownership: GitHub Actions workflow; GitHub Pages production environment.
- External systems: GitHub Actions, GitHub Pages, Supabase public client configuration and the existing Vercel API base URL.
- Migration / compatibility: no database or application API migration.

## Edge cases and failure modes

- Manual dispatch from a feature branch must not deploy.
- A PR build must not contend with or cancel the production concurrency group.
- A missing or failing frontend test/build must prevent deployment through the `needs: build` dependency.
- A failed live-site check must fail the main deployment workflow rather than silently pass.
- A future PR with a different base branch is not automatically covered; its owner must add it deliberately after review.

## Success criteria

- **SC-001**: PR #18 follow-up and PR #21 builds use the same preserved Supabase-enabled frontend build contract.
- **SC-002**: Only a main-ref non-PR run can execute the Pages deploy and live-site verification jobs.
- **SC-003**: GitHub Actions CI passes on the repair PR.
- **SC-004**: Neither original contributor branch is modified by this repair.

## Assumptions and unresolved questions

- The four listed PR base branches are the intended review targets for this stacked repair and the two overlapping PRs.
- No isolated preview Pages environment currently exists; therefore pull requests are build-validated but are not described as deployed previews.
