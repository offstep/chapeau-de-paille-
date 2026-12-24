# Feature Specification: Reliable GitHub Pages publication

**Status:** In progress  
**Feature:** 001-github-pages-publication

## Problem

The public project URL `https://offstep.github.io/chapeau-de-paille-/` has returned the repository README instead of the Chapeau de Paille 3D city, despite successful GitHub Actions build and deploy jobs.

## Verified evidence

- The Pages workflow run `51068261907` completed its build and deploy jobs successfully.
- Its uploaded `github-pages` artifact (`17549653811`) was downloaded and inspected.
- The artifact contains a top-level `index.html`, `assets/`, and the expected title `Chapeau de paille — Cité centrale`.
- The deploy job log confirms that GitHub Pages deployment was created for commit `bd90d5af284a8372b554171b39beaeeda84e3fcf` and reported success.
- The public verification step nevertheless received HTML titled `CHAPEAU DE PAILLE | chapeau-de-paille-`, matching the README page rather than the built city.

## User stories

### US1 — Open the city at the canonical Pages URL (P1)

As a visitor, I want the canonical Pages URL to load the interactive 3D city, so that I can use the product instead of seeing repository documentation.

**Acceptance scenarios**
1. Given a successful Pages deployment, when a visitor opens the canonical URL, then the response contains the exact city title and the city app root.
2. Given a successful deployment, when a visitor loads the referenced JS and CSS assets, then they return successfully rather than 404.
3. Given a failed or stale deployment, the verification job fails and reports the response title and deployment commit.

### US2 — Prevent a false green deployment (P1)

As the maintainer, I want the pipeline to verify both the uploaded artifact and the public response, so that a successful deploy job alone is not treated as proof of a working site.

**Acceptance scenarios**
1. The build fails before upload if `dist/index.html` is absent or has the wrong title.
2. The uploaded artifact contains the entry HTML at its root.
3. The post-deploy smoke test validates the public title and at least one referenced asset.

### US3 — Keep publication ownership unambiguous (P1)

As the maintainer, I want exactly one authoritative Pages publishing path, so that a branch-based README deployment cannot silently replace the city artifact.

**Acceptance scenarios**
1. The documented publishing source is GitHub Actions.
2. Only the default branch can publish production Pages.
3. Pull-request builds may validate the site but do not publish production.

## Out of scope

- Changing the 3D city UI, authentication, backend, Neon, or Vercel deployments.
- Merging unrelated pull requests.
- Changing repository README content to imitate the city app.
- Claiming success based only on a green build or deploy job.

## Open diagnostic question

The artifact is proven correct, so the failure is downstream of Vite build output: Pages publishing-source configuration, a competing publisher/deployment, or the public endpoint serving a stale/alternate site. The implementation must gather evidence to distinguish these causes before declaring resolution.
