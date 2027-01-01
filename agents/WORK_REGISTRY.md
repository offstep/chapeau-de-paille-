# Agent work registry

Shared coordination ledger for all contributors to `offstep/chapeau-de-paille-`.

**Rules:** Read the root `AGENTS.md` before starting. Reserve a task before editing. One owner per task/branch. A stale entry is not permission to take over. Update this file as work progresses.

## Registry format for new work

Add one entry per task with:

- `task_id`: unique stable identifier (e.g. `CDP-2026-0126-001`)
- `agent_id`: unique session/contributor identity; do not use only the shared GitHub author `offstep`
- `status`: `reserved`, `in_progress`, `blocked`, `in_review`, `completed` or `cancelled`
- `branch`, `pr`, `base_branch`, `head_sha`
- `scope`: exact paths/directories; use `TBD — inspect PR diff` for legacy work not yet mapped
- `depends_on`: task IDs or PR numbers
- `updated_at_utc`: ISO-8601 UTC timestamp
- `heartbeat_at_utc`: most recent owner confirmation, not inferred from commits
- `validation` and `handoff_notes`

## Existing open work discovered during initialisation

These entries are a snapshot of open PRs observed on 2026-12-26. The GitHub account is shared and does not identify the actual AI session. Existing work is therefore recorded as `owner-unidentified`; do not assume it is abandoned or take it over without checking with the user/contributor.

| Task ID | PR | Branch → base | Status | Owner | Scope / dependency | Last GitHub update (UTC) |
|---|---:|---|---|---|---|---|
| LEGACY-PR-47 | [#47](https://github.com/offstep/chapeau-de-paille-/pull/47) | `feat/mcp-native-runtime` → `feat/009-ecc-reasoning-engine` | in_progress | owner-unidentified | Native governed MCP client; depends on PR #34. Inspect PR diff for exact paths. | 2026-12-26 10:42 |
| LEGACY-PR-46 | [#46](https://github.com/offstep/chapeau-de-paille-/pull/46) | `feat/skill-execution-engine` → `feat/holding-skills-generation-2` | in_progress | owner-unidentified | Governed skill execution runtime; depends on PR #45. Inspect PR diff for exact paths. | 2026-12-25 13:00 |
| LEGACY-PR-45 | [#45](https://github.com/offstep/chapeau-de-paille-/pull/45) | `feat/holding-skills-generation-2` → `feat/skills-foundation` | in_progress | owner-unidentified | Second-generation holding skills and registry; inspect PR diff for exact paths. | 2026-12-25 10:30 |
| LEGACY-PR-40 | [#40](https://github.com/offstep/chapeau-de-paille-/pull/40) | `feat/market-intelligence-skill` → `feat/skills-foundation` | in_progress | owner-unidentified | Market-intelligence skill; shares skills foundation dependency. Inspect PR diff for exact paths. | 2026-12-24 19:52 |
| LEGACY-PR-35 | [#35](https://github.com/offstep/chapeau-de-paille-/pull/35) | `feat/missions-page-create-flow` → `main` | in_progress | owner-unidentified | Missions page create flow; dashboard UI and mission API integration. Inspect PR diff for exact paths. | 2026-12-24 15:41 |
| LEGACY-PR-34 | [#34](https://github.com/offstep/chapeau-de-paille-/pull/34) | `feat/009-ecc-reasoning-engine` → `main` | in_progress | owner-unidentified | Governed ECC reasoning engine; dependency of PR #47. Inspect PR diff for exact paths. | 2026-12-24 15:23 |
| LEGACY-PR-21 | [#21](https://github.com/offstep/chapeau-de-paille-/pull/21) | `feat/supabase-auth-migration` → `main` | in_progress | owner-unidentified | Supabase Auth migration; verify actual branch name and inspect PR diff before touching. | 2026-12-22 14:06 |
| LEGACY-PR-18 | [#18](https://github.com/offstep/chapeau-de-paille-/pull/18) | `feat/command-center-city-3d` → `main` | blocked | owner-unidentified | 3D command center integration; depends on PR #17. Inspect PR diff for exact paths. | 2026-12-22 13:22 |
| LEGACY-PR-13 | [#13](https://github.com/offstep/chapeau-de-paille-/pull/13) | `feat/model-evaluation-lab` → `main` | in_progress | owner-unidentified | Model evaluation lab; stacked dependencies #12 and #9. Inspect PR diff for exact paths. | 2026-12-22 05:13 |
| LEGACY-PR-11 | [#11](https://github.com/offstep/chapeau-de-paille-/pull/11) | `docs/product-launch-low-budget-playbook` → `main` | in_review | owner-unidentified | Low-budget product launch playbook; documentation. Inspect PR diff for exact paths. | 2026-12-24 00:29 |
| LEGACY-PR-04 | [#4](https://github.com/offstep/chapeau-de-paille-/pull/4) | `install-ui-ux-pro-max-skill` → `install-github-spec-kit` | blocked | owner-unidentified | UI/UX Pro Max skill; dependency PR #3 is closed, so verify dependency before retargeting or merging. Inspect PR diff for exact paths. | 2026-12-21 23:18 |

> Important: PR status above is a coordination snapshot, not a claim that the underlying agent is currently online. GitHub PR timestamps are not heartbeats. PR #47 was updated on 2026-12-26; treat it as especially active until its owner confirms otherwise.

## New task reservations

No new task reservations have been made by this initialisation PR. Contributors must add a reservation here before beginning new work.

## Coordination policy

- Never merge or retarget legacy PRs as part of registry initialisation.
- Never take over an `owner-unidentified` task based solely on age.
- Before changing a file, compare your intended scope with every open PR's changed-file list.
- If two tasks overlap, stop and agree on ownership or split the scope explicitly.
- If the registry itself conflicts, stop, fetch the latest version, reconcile both reservations and only then continue.
- This ledger cannot provide an atomic lock across independent workspaces. The first committed reservation plus GitHub branch/PR inspection is the coordination checkpoint; unresolved races must be escalated rather than overwritten.


## Authorized repair reservations — 2026-12-26

| Task ID | Agent ID | Status | Repair branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---:|---|---|---|---|---|
| CDP-2026-1226-001 | gpt6-session-2026-12-26-a | in_review | `fix/pr35-mission-types-gpt6-20261226` → `feat/missions-page-create-flow` | follow-up to #35 | starts at `a7758b338b8616ea7eed102235b767bbc9ebab80` | `dashboard-integration/overrides/src/pages/ConnectedSections.tsx` only | #35 | 2026-12-26T12:00:00Z | Fix Mission[] typing and unknown ReactNode rendering without unsafe casts; preserve original PR branch; no production changes. Validation pending. President authorized documented repair takeover; original owner branch will not be modified. |
| CDP-2026-1226-002 | gpt6-session-2026-12-26-a | in_review | `fix/pr18-pages-production-trigger-gpt6-20261226` → `feat/command-center-ui-integration` | [#51](https://github.com/offstep/chapeau-de-paille-/pull/51), follow-up to #18 | `90b3a852360846062a6c417feb104a05378e3f61` | `.github/workflows/pages.yml`, `specs/019-pages-deploy-safety/{spec.md,plan.md,tasks.md}` | #18, #21, #17, CDP-2026-1226-003 | 2026-12-26T19:15:00Z | Draft PR #51; mergeable=true. Workflow validation commit `1c9fe51fcb55f9e5d57cf764724f5675d94dcfdc`: Pages run 51995158828 success, general CI run 51995158824 success; deploy/verify skipped for PR. Optional diagnostic checks skipped because PR #18 manifest has no test/check scripts. Latest head adds documentation/task status only. Original branches unchanged. |
| CDP-2026-1226-003 | gpt6-session-2026-12-26-a | in_review | `fix/pr21-pages-main-only-gpt6-20261226` → `feat/supabase-auth` | [#52](https://github.com/offstep/chapeau-de-paille-/pull/52), follow-up to #21 | `d908893c2fba7405d1c64e3b97d783fa0160a31e` | `.github/workflows/pages.yml`, `specs/019-pages-deploy-safety/{spec.md,plan.md,tasks.md}` | #21, #51, CDP-2026-1226-002 | 2026-12-26T19:15:00Z | Draft PR #52; mergeable=true. Workflow validation commit `b96251be5e433522017f2b169a4647bde83acf2f`: Pages run 51995192958 success; diagnostic tests, syntax check, build, homepage verification and artifact upload passed; deploy/verify skipped for PR. Latest head adds task evidence only. Original PR #21 branch unchanged. |

**Authorization and rationale:** The President authorized this session to work on the two legacy PR tasks provided every action and its rationale is recorded. Repairs are isolated on new branches because the original PRs are marked owner-unidentified and may still be active. No merge, production deployment, database mutation, secret change, provider call or paid model call is authorized by this reservation.


## Repair progress update — 2026-12-26T12:03:00Z

- **CDP-2026-1226-001 / PR #49:** in_review. Repair branch `fix/pr35-mission-types-gpt6-20261226`; head `671ee816b21ddbea2d0c0eec4633f6b47594ec24`; draft PR #49 targets the original #35 head branch. Changed only `dashboard-integration/overrides/src/pages/ConnectedSections.tsx`. Rationale: infer the mission type from the existing list API contract; avoid the unsafe Mission-to-DataRecord cast; use Mission for edit/routing callbacks; convert nullable/unknown pole name to a checked string at render time. Static source review done; CI run not yet visible. No runtime/backend/production actions.
- **CDP-2026-1226-002:** blocked before editing. Open PR #21 also changes `.github/workflows/pages.yml` (Supabase Auth build configuration), so the intended file scope overlaps an owner-unidentified active task. Do not edit or create a repair branch until the PR #21 owner coordinates or the President explicitly resolves the overlap. The risk remains: PR #18's Pages workflow includes its feature branch in the same `github-pages` deployment environment and concurrency group as `main`, so it is not an isolated preview despite its comment. No workflow changes made.


## Validation update — 2026-12-26T14:15:00Z

- **CDP-2026-1226-001 / PR #49:** CI completed successfully. Workflow run `51944800172` (Chapeau de Paille CI), job `test`: `success`. PR #49 remains open and draft, mergeable=true, head `671ee816b21ddbea2d0c0eec4633f6b47594ec24`, base is original PR #35 head `a7758b338b8616ea7eed102235b767bbc9ebab80`. No merge performed; awaiting review/approval.
- **CDP-2026-1226-002 / PR #18:** remains blocked before editing. Rechecked PR #21 comments on 2026-12-26T14:15Z; no owner coordination response is present. PR #21 remains open and draft. The overlap on `.github/workflows/pages.yml` is unresolved; do not edit until ownership is explicitly coordinated.
- **Reason for this update:** record actual CI evidence and the current coordination state so the next contributor can safely continue without assuming a merge or a workflow change occurred.


## Coordination authorization — 2026-12-26T19:05:00Z

- President explicitly authorized resolving the overlapping `.github/workflows/pages.yml` changes across PR #18 and PR #21.
- Strategy: preserve the original PR #18 branch untouched; create the reserved isolated repair branch from its exact head SHA `bd90d5af284a8372b554171b39beaeeda84e3fcf`. Carry forward the PR #21 Pages build requirements (Node 22, diagnostic tests/check, Supabase public Vite configuration, generated homepage verification) while restricting production deploy and live-site verification to push events on `main`. Pull-request events build/validate only; no PR preview deploy is claimed unless an isolated Pages environment is actually provisioned.
- PR #21 owner branch will not be edited or force-pushed. The follow-up will document the shared final workflow so either PR can be reviewed without silently dropping the other's build configuration.
- Spec Kit workflow: read project constitution and relevant `speckit-specify`, `speckit-plan`, `speckit-tasks`, `speckit-implement`, `speckit-converge`, `speckit-analyze` skills; add traceable feature artifacts before implementation. No production deployment or merge authorized.


## PR #51 opened — 2026-12-26T19:08:00Z

- Task `CDP-2026-1226-002` now in_review on draft PR [#51](https://github.com/offstep/chapeau-de-paille-/pull/51), branch `fix/pr18-pages-production-trigger-gpt6-20261226`, based on the unchanged PR #18 head `bd90d5af284a8372b554171b39beaeeda84e3fcf`.
- Repair head at PR creation: `38bebe26bf24b1bb62877afa2568aa880d535d7a`. PR #51 initially returned mergeable=false, then a fresh GitHub check returned mergeable=true; compare reports 5 commits ahead, 0 behind, no conflicting files.
- Combined workflow preserves PR #21's Node 22, npm test/check, public Supabase Vite build variables, API base URL, homepage check and Pages artifact upload. Pull requests build only; deploy/live verify are guarded to main non-PR runs; PR concurrency is isolated; Pages write/OIDC permissions are limited to deploy.
- Spec Kit artifacts added: `specs/019-pages-deploy-safety/spec.md`, `plan.md`, `tasks.md`. Read project constitution and relevant Spec Kit skills. Open Agent Skills `github-actions-generator` reviewed and applied.
- Coordination comments posted on PR #18 and PR #21. Neither original branch was modified.
- CI runs `51994665027` (Pages workflow) and `51994664928` (Chapeau de Paille CI) were in progress at last poll. Static workflow conditions/permissions/concurrency reviewed; city test/check/build and final CI evidence pending.
- Important residual dependency: PR #18 itself still targets `feat/mvp-operational-core`, not `main`, and remains significantly behind main as already noted in its audit comment. PR #51 only repairs Pages deployment behavior; it does not reconcile that branch divergence. No merge, deployment or production change performed.


## PR #51 head refresh — 2026-12-26T19:09:00Z

- PR #51 latest head after clarifying task evidence: `8a8a98b8ef7b8da8a2034bdb6743850356056141`; base remains exact PR #18 head `bd90d5af284a8372b554171b39beaeeda84e3fcf`; GitHub reports `mergeable=true`.
- Workflow run `51994737141` (Pages workflow) and CI run `51994737149` were queued for the latest head. Static workflow review is complete; test/check/build and exact-head CI remain pending.


## Compatibility and latest CI update — 2026-12-26T19:10:00Z

- Inspection found PR #18's `city-3d/package.json` has only `dev`, `build`, `preview` scripts and no package lock; PR #21 adds `test` and `check` scripts plus Supabase JS. To avoid importing auth changes or breaking the legacy branch, workflow uses `npm run test --if-present` and `npm run check --if-present`. These scripts execute on branches where defined (including PR #21) and skip cleanly where absent (PR #18).
- PR #51 latest head: `0f8ee4e7c6f28e768c830d9615c6243b279920df`; mergeable=true. Spec/plan/tasks and PR description now document this compatibility behavior.
- Exact-head Actions runs `51994872235` (Pages build workflow) and `51994872220` (Chapeau de Paille CI) were in progress; the Pages build was at dependency installation and the general CI was building dashboard dependencies. No conclusion claimed yet.


## Split coordination for PR #21 — 2026-12-26T19:12:00Z

- The President's authorization to coordinate the overlapping Pages workflow now has two explicit, isolated repair tracks: CDP-2026-1226-002 / PR #51 based on PR #18, and CDP-2026-1226-003 / planned PR #52 based on PR #21.
- Both branches will carry the same final `.github/workflows/pages.yml` content. This avoids leaving PR #21's manual-dispatch path able to deploy from a feature ref, while keeping both original contributor branches untouched.
- The supported pull-request base filters include `main`, `feat/mvp-operational-core`, `feat/command-center-ui-integration`, and `feat/supabase-auth`. The latter allows the PR #21 follow-up itself to run the same build/test validation.
- No original branch is edited, no merge/deployment is performed, and no production environment or secret is changed.


## Final validation — coordinated Pages repairs — 2026-12-26T19:15:00Z

- **PR #51 / CDP-2026-1226-002:** latest head `90b3a852360846062a6c417feb104a05378e3f61`, mergeable=true, draft. Workflow code was validated at `1c9fe51fcb55f9e5d57cf764724f5675d94dcfdc`: Pages run `51995158828` succeeded; general CI run `51995158824` succeeded. Deploy and live-site verification were skipped on the PR event. Optional test/check scripts were absent in PR #18's legacy package manifest, so `--if-present` skipped them cleanly.
- **PR #52 / CDP-2026-1226-003:** latest head `d908893c2fba7405d1c64e3b97d783fa0160a31e`, mergeable=true, draft. Workflow code was validated at `b96251be5e433522017f2b169a4647bde83acf2f`: Pages run `51995192958` succeeded, including the diagnostic tests, syntax check, city build, homepage check, Pages configuration and artifact upload. Deploy and live-site verification were skipped on the PR event.
- Both branches contain byte-for-byte identical `.github/workflows/pages.yml`: PR build-only path, main-only deploy and live verify, manual dispatch on non-main build-only, PR-specific concurrency, and Pages write/OIDC permissions limited to deploy.
- Both original PR heads remain unchanged: #18 `bd90d5af284a8372b554171b39beaeeda84e3fcf`; #21 `a377c50ac727776c9b9d3577c2347248c68c4125`. Both follow-ups remain draft and no merge, production deploy, Pages settings change, secret change or database mutation occurred.
- Residual independent blocker: PR #18 still targets `feat/mvp-operational-core` and remains behind current `main`; PR #51 repairs the Pages workflow only and does not resolve that branch divergence.


## PR #18 reconciliation — reservation — 2026-12-28T17:05:00Z

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---:|---|---|---|---|---|
| CDP-2026-1228-001 | gpt6-session-2026-12-28-a | in_review | `fix/pr18-reconciliation-gpt6-20261228` → `main` | [#56](https://github.com/offstep/chapeau-de-paille-/pull/56) draft | `e6304756b128676e78cbabe37c1d0ee6c7d4599d` | `city-3d/index.html`, `city-3d/src/main.js`, `city-3d/src/style.css`, `specs/022-pr18-main-reconciliation/{spec.md,plan.md,tasks.md}`, `agents/WORK_REGISTRY.md` | PR #18, PR #17 history, #51/#52 Pages workflow repairs | 2026-12-28T17:12:00Z | CI runs 52343908377 (3D City Build), 52343908433 (Pages build; deploy/verify skipped on PR), and 52343908461 (general CI) all succeeded on final tested code SHA e6304756b128676e78cbabe37c1d0ee6c7d4599d. Diff against main: 9 commits ahead, 0 behind, 7 files; no backend, migrations, auth, or Pages workflow changes. PR #56 mergeable=true, remains draft pending coordination replies on shared files (#21 auth-only hunk, #13 AI-lab CSS selectors, #55 appended registry section). Original PR branches untouched. No merge or production deploy authorized. |

**Reconciliation guardrails:** PR #18's base is `feat/mvp-operational-core`, itself 8 commits ahead and 106 behind current `main`; PR #18 head is 21 ahead and 106 behind `main`. PR #17 was merged into `feat/ai-usage-mainline`, not `main`. The new task is therefore an independent selective port onto current `main`, not a blind rebase or merge of the old base. Verify all required API routes and access controls on `main` before enabling the two UI panels. Keep the original PR #18, #17 and #51/#52 branches untouched.


## YouTube Google OAuth diagnostics — reservation — 2026-12-27

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---:|---|---|---|---|---|
| CDP-2026-1227-001 | gpt6-session-2026-12-27-a | in_review | `fix/youtube-google-oauth-diagnostics-gpt6-20261227` → `main` | [#54](https://github.com/offstep/chapeau-de-paille-/pull/54) draft | `53e8bd24be74926f0f6cd9d5f62905c7727ea1f2` tested; final docs commit pending | `src/application/social-oauth-service.mjs`, `test/social-oauth.test.mjs`, `docs/social-studio-backend.md`, `specs/021-youtube-google-oauth-diagnostics/{spec.md,plan.md,tasks.md}` | none | 2026-12-27T00:22:00Z | CI run 52023687342 succeeded on tested code SHA 53e8bd24be74926f0f6cd9d5f62905c7727ea1f2: 148/148 tests passed, syntax check and city dashboard build passed. Convergence review found no gaps. All 14 open PR changed-file lists inspected; no scope overlap. No merge, deployment, live Google OAuth, secrets, DB or provider configuration changes. |


## Public city entry — reservation — 2026-12-28

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---|---|---|---|---|---|
| CDP-2026-1228-002 | gpt6-session-2026-12-28-b | in_review | `feat/public-city-entry-gpt6-20261228` → `main` | [#58](https://github.com/offstep/chapeau-de-paille-/pull/58) draft | `181f6358b3647464884660d467e5a5230957f1d1` tested | `city-3d/index.html`, `city-3d/src/main.js`, `city-3d/src/access-policy.js`, `city-3d/test/access-policy.test.js`, `specs/023-public-city-entry/{spec.md,plan.md,tasks.md}`, `agents/WORK_REGISTRY.md` | none | 2026-12-28T17:45:00Z | User authorized direct entry to the public 3D City without a login wall. CI on tested code head `78e6ac83c293473682c423ada02deb7ef835fec9`: CI run `52349462061` success (152/152 tests); 3D City Build `52349462059` success; Pages build `52349462088` success (city diagnostic 5/5, dashboard tests 10/10, both builds/artifact upload). Initial test attempt caught an over-escaped regex; corrected before the final green run. Documentation-only Spec-Kit/registry updates followed the tested code head. `apiRequest` still requires a token; backend permissions unchanged. File overlap with active PR #21 (`city-3d/src/main.js`) and legacy PR #18 acknowledged; original branches untouched. Coordination comments posted; no owner response at last check. PR #58 remains draft; no merge or production deployment. |

**Authorization and rationale:** The President requested that the Cité centrale open directly without requiring sign-in. The change is limited to the public city shell and optional sign-in entry point. It does not grant public access to account administration, financial data, wallet, decisions, AI governance or other protected APIs. Keep server-side identity and permission checks authoritative. Do not merge or deploy without separate explicit authorization.


## Custom OpenAI-compatible API — reservation — 2027-01-01

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---|---|---|---|---|---|
| CDP-2027-0101-001 | gpt6-session-2027-01-01-custom-api | in_review | `feat/custom-openai-compatible-api-gpt6-20270101` → `main` | [#70](https://github.com/offstep/chapeau-de-paille-/pull/70) draft | `06992c4d15019dc01a3d60e1953e7424fc5c5b2f` | `src/integrations/custom-openai-adapter.mjs`, `test/custom-openai-adapter.test.mjs`, `specs/025-custom-openai-compatible-api/{spec.md,plan.md,tasks.md}`, this registry entry; planned next scope includes backend routes and UI | integration review against PRs #47/#68 before shared runtime changes | 2027-01-01T14:07:00Z | Draft PR #70 created. Adapter/spec added; tests authored but not executed. Backend routes, UI wiring, mission runtime integration and DNS-rebinding hardening remain incomplete. No provider calls, secrets, DB writes, merge or deployment. |


## Mission composer simplification — reservation — 2027-01-01

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---|---|---|---|---|---|
| CDP-2027-0101-002 | gpt6-session-2027-01-01-mission-composer | in_review | `feat/simple-mission-composer-gpt6-20270101` → `main` | [#74](https://github.com/offstep/chapeau-de-paille-/pull/74) draft | head `065ce5f07a9d77e0354b1d6309ce97b385c8f420` | `dashboard-integration/overrides/src/pages/Missions.tsx`, `dashboard-integration/overrides/src/pages/Missions.test.tsx`, `dashboard-integration/overrides/src/services/http.ts`, `src/application/command-center-service.mjs`, `src/application/mission-worker-service.mjs`, `src/ai/connected-provider-runtime.mjs`, `src/server.mjs`, `migrations/025_mission_provider_selection.sql`, `test/mission-provider-runtime.test.mjs`, `test/mission-provider-selection-migration.test.mjs`, `test/mission-worker-service.test.mjs`, `specs/027-simple-mission-composer/*`, this registry entry | none; kept separate from legacy PR #35/#49 (`ConnectedSections.tsx`) | 2027-01-01T16:57:00Z | Expanded PR #74: objective + connected provider + priced model selectors; API validates and persists selection; worker dispatches through the selected built-in/custom provider adapter, revalidates model, preserves server-side vault, rate limits, idempotency, agent/runtime/mission budgets and provider-specific settlement. Migration 025 pending production application. Code validation at `91c50700...` passed: dashboard typecheck/tests/build and static secret-boundary verification; backend tests/syntax/city build; GitHub Pages artifact build (deploy/verify skipped for PR). Docs/registry head `065ce5f...` has final CI in progress. No provider calls, production DB writes, merge or deployment. |

## APInex-only + PR #68 selective reconciliation — reservation — 2027-01-01

| Task ID | Agent ID | Status | Branch → base | PR | Head SHA | Exact scope | Depends on | Updated / heartbeat UTC | Validation / handoff |
|---|---|---|---|---|---|---|---|---|---|
| CDP-2027-0101-004 | gpt6-session-2027-01-01-reconcile | in_review | `reconcile/068-ecc-mcp-on-main` → `main` | [#90](https://github.com/offstep/chapeau-de-paille-/pull/90) draft | `a39e133c03b1f12495538274c249b61a20104e2d` (tested code head) | ECC/MCP modules, tests, docs/specs, migrations 031–035, APInex adapter/policy/service/routes, `src/server.mjs`, `src/ai/connected-provider-runtime.mjs`, `src/application/mission-worker-service.mjs`, `src/integrations/provider-adapters.mjs`, `src/integrations/tool-runtime.mjs`, Tarifs UI, related tests and package dependencies | #68, #74 (merged), #88, #89 | 2027-01-01T22:40:00Z | New branch from current `main`; PR #68 original branch untouched. PR #74 already merged to main. PR #90 is draft. CI on tested code head a39e133c03b1f12495538274c249b61a20104e2d passed: 292 tests passed, 0 failed, 2 skipped; dashboard checks passed. Pages artifact built on PR event; no deployment job ran. PR #89 was closed as superseded by #90. Paid APInex inference remains fail-closed until wallet, budget, RPM/quota and settlement gates exist. No merge, production migration, deployment, provider secret change or paid API call. |
