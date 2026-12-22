# Feature Specification: Install a curated Codex subagent team

**Branch**: `003-install-codex-subagents`  
**Date**: 2026-12-22  
**Status**: Approved for implementation by the user request  
**Owner / approving authority**: President / repository owner

## Problem and desired outcome

Chapeau de Paille needs a small, useful set of specialized Codex subagents that can be explicitly delegated bounded engineering, review, security, AI-governance and orchestration tasks. The upstream VoltAgent collection contains 179 Codex-native agent definitions across 13 categories, but enabling every agent would create unnecessary role overlap and conflict with the project's lightweight-agent principle.

## Scope

### In scope
- Add a curated set of project-specific Codex subagents in the official `.codex/agents/` directory.
- Preserve upstream author attribution and MIT license.
- Document the upstream source, selection rationale, local adaptations and how to invoke agents.
- Adapt model routing conservatively by omitting upstream model identifiers so the parent Codex session's configured model remains authoritative.
- Keep agent instructions bounded and respect the project's approval, least-privilege and no-autonomous-production-mutation rules.

### Out of scope
- Importing or activating all 179 upstream agents.
- Installing agents globally in the user's home directory.
- Adding MCP servers, credentials, tools, dependencies, or runtime services.
- Enabling automatic spawning or changing the institutional authority of Chapeau de Paille.
- Merging or deploying this change.

## User stories and acceptance scenarios

### US1 — Delegate specialized development work (Priority: P1)

As a project operator, I want a small set of Codex-native specialists so that tasks can be delegated by expertise without creating an oversized agent roster.

**Independent test:** The repository contains the selected `.toml` definitions under `.codex/agents/`, with unique names and clear task-shaped descriptions.

- Given a backend or frontend task, when the corresponding subagent is selected, then its instructions focus on a bounded implementation scope and verification.
- Given a code review or security task, when a read-only reviewer is selected, then its instructions prohibit broad edits and return evidence-backed findings.

### US2 — Preserve governance and safety (Priority: P1)

As the repository owner, I want every installed subagent to remain subordinate to the parent session and project constitution.

**Independent test:** The catalog documentation and each selected definition avoid granting authority, secrets, production credentials, or autonomous external-operation permissions.

- Given a financial, irreversible, production or externally visible operation, when an agent reaches the approval boundary, then it must stop and request the required authorization.
- Given a task outside the selected agent's scope, when delegated, then it must not broaden into unrelated work.

### US3 — Trace upstream provenance (Priority: P2)

As a maintainer, I want the upstream source, commit, license and adaptations documented so that updates can be reviewed responsibly.

**Independent test:** The repository includes the upstream MIT license and a catalog README recording the exact source commit and selected files.

## Functional requirements

- **FR-001**: The system MUST place active project-specific subagents in `.codex/agents/`.
- **FR-002**: The initial active roster MUST remain curated and limited to the selected engineering, quality, infrastructure, AI governance and orchestration roles.
- **FR-003**: Each installed agent MUST have a unique name, a clear description and bounded developer instructions.
- **FR-004**: Upstream model identifiers MUST NOT be forced; agent model selection MUST inherit from the parent Codex session unless explicitly configured later.
- **FR-005**: The installation MUST include upstream attribution and the MIT license.
- **FR-006**: The documentation MUST state that Codex subagents are invoked explicitly and do not automatically spawn.
- **FR-007**: The parent session and project governance remain authoritative for tools, permissions, sandboxing and approvals.
- **FR-008**: The installation MUST NOT add secrets, credentials, MCP server configuration or production actions.

## Security, permissions and governance

- Roles and permissions: subagents operate only within parent-session permissions; read-only roles are designated for reviewers and auditors.
- Approval boundary: the President / repository owner retains all reserved approvals; no subagent can approve its own proposal.
- Sensitive data and secrets: no credentials or secrets are copied from upstream.
- Audit evidence: source commit, selected upstream paths, license and adaptation notes are documented.
- Stop / rollback behavior: removing `.codex/agents/` and its documentation reverts this installation; no runtime data migration is involved.

## Data and integrations

- Entities and ownership: local TOML definitions owned by this repository.
- External systems: upstream VoltAgent repository is untrusted source material and must be reviewed before updates.
- Migration / compatibility: no database or application runtime changes.

## Edge cases and failure modes

- A Codex version may not support an optional TOML field; keep definitions to documented core fields and avoid forcing a model.
- Duplicate names must be detected before adding definitions.
- A selected upstream agent may conflict with the project's governance; adapt or omit it rather than copying blindly.
- Missing local execution environment prevents runtime TOML validation; report this limitation.

## Success criteria

- **SC-001**: All selected TOML files are present under `.codex/agents/` and have unique names.
- **SC-002**: Each definition omits a forced model identifier and contains a bounded task description.
- **SC-003**: The upstream MIT license and provenance are present.
- **SC-004**: No application runtime, database, secret or deployment configuration is changed.

## Assumptions and unresolved questions

- The user's request to install the repository authorizes a curated project-local subset rather than activating all 179 agents; this follows the existing project principle to avoid unnecessary agents.
- Codex subagents require explicit delegation; installation does not guarantee automatic spawning.
