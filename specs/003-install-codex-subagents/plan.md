# Implementation Plan: Curated Codex Subagents

**Branch**: `003-install-codex-subagents`  
**Spec**: [spec.md](./spec.md)

## Summary

Install 13 upstream VoltAgent Codex subagents as project-local agents under `.codex/agents/`. Preserve their task-specific instructions, omit upstream model routing fields so the parent session controls model selection, retain the MIT license, and document why only a curated subset is active.

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules
- Persistence: Neon PostgreSQL (unchanged)
- Codex agent format: project-local TOML under `.codex/agents/`
- Existing skills: `.agents/skills/` (separate from subagent definitions)
- Tests: Node.js built-in test runner (no application behavior is changed)
- External source: VoltAgent/awesome-codex-subagents at commit `89cb1ca1e22d3576f0e995d223c18d40126e2dbc`

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`
- [x] Permissions and approval boundaries documented
- [x] No secrets or privileged credentials added
- [x] No runtime or financial side effects
- [x] No deployment or merge performed

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Install location | Upstream README specifies `.codex/agents/` for project-local Codex agents | Use `.codex/agents/` | Correct Codex-native location; distinct from skills |
| Number of agents | Upstream contains 179 TOML agents across 13 categories | Install 13 curated roles | Avoid unnecessary overlap and respect lightweight architecture |
| Model routing | Upstream uses model identifiers that may not match the parent session | Omit `model` and `model_reasoning_effort` | Parent session remains authoritative; avoid unsupported model assumptions |
| Permissions | Upstream describes sandbox hints, but parent session enforces actual capabilities | Keep only role instructions and read-only/write intent in documentation | No subagent may elevate parent permissions |
| Runtime validation | GitHub connector cannot execute Codex or parse TOML in the repository runtime | Verify file structure and document unrun local validation | Do not claim tests that were not run |

## Architecture and data model

No application architecture or data model changes. Add project-local TOML files and documentation only.

Selected roles:
1. frontend-developer
2. node-specialist
3. devops-engineer
4. security-auditor
5. reviewer
6. test-automator
7. debugger
8. postgres-pro
9. llm-architect
10. mcp-developer
11. agent-organizer
12. codebase-orchestrator
13. ai-governance-auditor
14. eval-engineer

## API / contracts

No API changes. Each TOML uses Codex subagent fields `name`, `description`, and `developer_instructions`. The parent Codex session remains responsible for tool availability, approvals and sandbox policy.

## Files affected

- `.codex/agents/*.toml` — selected upstream definitions adapted for model inheritance.
- `.codex/agents/README.md` — roster, use, safety and provenance.
- `.codex/agents/LICENSE.txt` — upstream MIT license.
- `README.md` — installation reference.
- `specs/003-install-codex-subagents/*` — feature specification, plan and tasks.

## Testing and verification

- [ ] Verify selected file count and unique agent names.
- [ ] Verify each TOML has required core fields and no forced model identifier.
- [ ] Verify upstream license and source attribution.
- [ ] Run local TOML parsing and Codex discovery checks if a project runtime is available.
- [ ] `npm run check` and `npm test` are not required for a docs/config-only change, but may be run if available.

## Rollout, migration and rollback

No migration or runtime rollout. Codex discovers project-local definitions from `.codex/agents/`; a Codex session may need to be refreshed. Remove the added directory and README references to roll back.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Too many agents create overlap | High cognitive overhead | Keep roster to 14 and document future additions require demonstrated need |
| Upstream instructions conflict with governance | Unsafe recommendations | Review each selected role and preserve project approval boundaries |
| Model ID incompatibility | Agent fails to initialize | Omit model routing; inherit parent configuration |
| Parent sandbox misunderstood | Excessive perceived authority | Explicitly state parent session enforces actual permissions |
