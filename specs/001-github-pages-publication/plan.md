# Implementation Plan: Reliable GitHub Pages publication

## Technical context

- Existing frontend: Vite + vanilla JavaScript + Three.js in `city-3d/`.
- Project Pages URL: `https://offstep.github.io/chapeau-de-paille-/`.
- Vite base path: `/chapeau-de-paille-/`.
- Existing pipeline: `.github/workflows/pages.yml`.
- Existing constitution: `.specify/memory/constitution.md`.

## Evidence-led diagnosis

The previous artifact was inspected directly and contains the correct root-level city `index.html` and built assets. The deploy log confirms GitHub accepted that artifact. Therefore, rebuilding the frontend or changing the Vite base path without new evidence is not justified.

The next diagnostic boundary is the GitHub Pages site configuration and publication history:
1. Confirm the repository's configured Pages source and canonical domain.
2. Enumerate all workflows and recent deployments that can publish Pages.
3. Compare the deployed commit/artifact with the content returned by the public endpoint.
4. Check whether an alternate branch-based publisher or later deployment superseded the correct artifact.
5. Only then make the smallest configuration/workflow correction.

## Proposed implementation

- Keep the production deployment gated to the default branch.
- Keep pull requests build/test-only.
- Validate the generated artifact before upload: root `index.html`, expected title, `.nojekyll`, and referenced assets.
- Use a single concurrency group for production Pages to prevent overlapping deployments.
- After deployment, smoke-test the canonical URL and referenced assets.
- Print actionable diagnostics (response title, HTTP status, deployment SHA) on failure.
- Document the required Pages source as GitHub Actions and the exact canonical URL.

## Safety and compatibility

- No backend, database, auth, secrets, or production data changes.
- Do not merge unrelated PRs.
- Do not claim the Pages setting has been changed unless the GitHub API or a successful public verification proves it.
- Do not treat a deploy action's success as proof that the expected content is live.

## Verification

- Existing frontend tests and Vite production build pass.
- Inspect the exact uploaded artifact archive and assert the city entrypoint is at its root.
- Verify public HTML title and app root.
- Verify at least one JS and CSS asset returns HTTP 200.
- Repeat public smoke test after cache-busting query and after a short propagation interval.
