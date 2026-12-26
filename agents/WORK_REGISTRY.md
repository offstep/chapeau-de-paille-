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
| CDP-2026-1226-001 | gpt6-session-2026-12-26-a | reserved | `fix/pr35-mission-types-gpt6-20261226` → `feat/missions-page-create-flow` | follow-up to #35 | starts at `a7758b338b8616ea7eed102235b767bbc9ebab80` | `dashboard-integration/overrides/src/pages/ConnectedSections.tsx` only | #35 | 2026-12-26T12:00:00Z | Fix Mission[] typing and unknown ReactNode rendering without unsafe casts; preserve original PR branch; no production changes. Validation pending. President authorized documented repair takeover; original owner branch will not be modified. |
| CDP-2026-1226-002 | gpt6-session-2026-12-26-a | reserved | `fix/pr18-pages-production-trigger-gpt6-20261226` → `feat/command-center-ui-integration` | follow-up to #18 | starts at `bd90d5af284a8372b554171b39beaeeda84e3fcf` | `.github/workflows/pages.yml` only | #18, #17 | 2026-12-26T12:00:00Z | Remove feature-branch access to the production GitHub Pages environment; retain production deployment from main only. Original owner branch will not be modified. Validation pending. |

**Authorization and rationale:** The President authorized this session to work on the two legacy PR tasks provided every action and its rationale is recorded. Repairs are isolated on new branches because the original PRs are marked owner-unidentified and may still be active. No merge, production deployment, database mutation, secret change, provider call or paid model call is authorized by this reservation.
