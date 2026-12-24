# Tasks: Curated Codex Subagents

**Prerequisites**: approved `spec.md` and reviewed `plan.md`.

## Phase 1 — Setup
- [x] T001 Confirm main baseline, upstream source commit, project constitution and existing skills/agent paths.

## Phase 2 — Foundation
- [x] T002 Create project-local Codex agent directory plan and select bounded roles.

## Phase 3 — User Story 1 (P1)
- [x] T003 Add the selected Codex TOML definitions under `.codex/agents/`.
- [x] T004 Omit upstream model routing fields and review agent scopes for role overlap.
- [x] T005 Add a roster README describing explicit delegation and parent-session permissions.

## Phase 4 — Security and provenance
- [x] T006 Include upstream MIT license and source commit attribution.
- [x] T007 Document approval boundaries, non-autonomous operation and rollback.

## Phase 5 — Final verification
- [x] T008 Verify the branch tree contains all selected agent files and no missing paths.
- [ ] T009 Run TOML parsing and Codex discovery checks in a local Codex runtime (not available through GitHub connector).
- [x] T010 Document validation limitations and residual risks.
