# Feature Specification: ECC specialist reserve (72 profiles)

**Branch**: `feat/ecc-72-agent-standby-roster`  
**Status**: Approved for repository integration as a standby catalogue  
**Authority**: President / repository owner

## Problem and desired outcome
Chapeau de Paille needs a broad reserve of specialist profiles without running every agent continuously or asking the President to choose an individual for each mission. The 72 ECC profiles must be preserved as a discoverable, auditable source catalogue. An authorized pole director will later select the smallest suitable specialist team for a mission and return those specialists to standby when the work ends.

## Scope
### In scope
- Preserve all 72 ECC Markdown agent profiles under `agents/ecc/`.
- Preserve MIT attribution and a pinned source revision.
- Add a machine-readable registry with stable IDs, source paths, provenance and standby status.
- Keep the reserve separate from the 14 Codex-native VoltAgent TOML subagents.
- Document the canonical 83-profile roster and the three role consolidations.
- Add automated tests for profile count, registry integrity and disabled-by-default policy.

### Out of scope
- Executing or scheduling any ECC profile.
- Converting the Markdown profiles into Codex TOML or granting their declared tools.
- Creating/updating Neon agent rows, service credentials, budgets, provider grants or database migrations.
- Enabling background polling, autonomous spawning or agent self-activation.
- Changing the mission router or deploying production behavior.

## User stories
### US1 — Keep specialists available in reserve
As President, I want the 72 profiles preserved so a pole director can select a specialist when a mission requires that expertise.
### US2 — Keep all agents dormant by default
As President, I want every imported profile in standby until an authorized director explicitly assigns it to a mission.
### US3 — Preserve provenance and governance
As maintainer, I want exact upstream provenance and license information, while ensuring imported instructions cannot grant authority.

## Functional requirements
- **FR-001**: The repository MUST contain exactly 72 ECC Markdown profiles under `agents/ecc/`.
- **FR-002**: The registry MUST contain 72 unique IDs and point to every imported profile.
- **FR-003**: Every profile MUST have `status: "standby"` and `enabled: false` in the registry.
- **FR-004**: Registry policy MUST set `executionEnabled: false` and `automaticScheduling: false`.
- **FR-005**: The source MUST be pinned to ECC commit `88e768f5966094ce7ee163d205ce61c0a566ae31` and the MIT license MUST be retained.
- **FR-006**: Imported tool declarations and instructions MUST NOT be treated as effective permissions.
- **FR-007**: The 72-profile ECC reserve MUST remain separate from the 14 Codex-native TOML subagents.
- **FR-008**: A future activation MUST be director-controlled, mission-scoped, auditable and followed by return-to-standby.
- **FR-009**: The canonical roster count MUST be documented as 83 distinct profiles after role consolidation, not as 86 or 72 active agents.

## Acceptance criteria
- All 72 source files exist at their registry paths.
- Registry IDs are unique and all entries are standby/disabled.
- Automated tests fail if a file is missing, a duplicate ID appears, or activation defaults change.
- No application runtime, database schema, credentials, permissions or deployment settings are changed by this import.
