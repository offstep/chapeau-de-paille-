# Feature Specification: ECC reserve integration with mission orchestration

**Feature Branch**: `spec/008-ecc-runtime-bridge`
**Created**: 2026-12-24
**Status**: Draft — awaiting Presidential review
**Input**: Connect the 72 imported ECC specialist profiles to Chapeau de Paille's existing pole and mission routing without turning the reserve into always-on agents.

## Problem statement

Chapeau de Paille already has a deterministic mission router. It selects an active pole and ranks active agents stored in Neon by capability fit, experience and workload. The 72 ECC profiles are currently Markdown files listed in `agents/registry.json`, with `status=standby`, `enabled=false`, `executionEnabled=false` and `automaticScheduling=false`.

The router does not read this registry. As a result, ECC specialists cannot currently be proposed for a mission by the existing routing flow. Copying the profiles did not make them executable agents and must not be treated as activation.

## Goals

- Make the ECC reserve discoverable by the existing mission/pole staffing workflow.
- Let the authorized pole director / État-major recommend the smallest suitable specialist set for an approved mission.
- Preserve the President's approval authority for new staffing/deployment.
- Keep every unselected profile in standby and avoid creating always-on agent processes.
- Preserve a traceable link from imported profile and source revision to any later deployed agent identity.

## Non-goals

- Running all 72 profiles or scheduling them continuously.
- Granting tools, secrets, permissions, budgets or external access based on Markdown frontmatter.
- Automatically approving staffing or creating production service identities.
- Changing provider credentials, quotas, pricing, production secrets or deployment configuration.
- Executing external actions, payments, contracts, destructive operations or production migrations.
- Replacing the existing pole-ranking, mission-routing or AI usage-governor architecture.
- Training a new foundation model.

## User stories

### P1 — Discover and recommend reserve specialists

As an authorized pole director / État-major, I can request candidate specialists for a mission and receive a ranked, explainable shortlist from the ECC reserve, so the organization can use the imported profiles without activating the entire roster.

**Acceptance scenarios**
1. Given a mission with required capabilities and an eligible active pole, when candidate matching runs, then only standby ECC profiles with a matching capability are returned, ranked with a human-readable rationale.
2. Given a mission with no matching ECC profile, when candidate matching runs, then the result is an explicit no-match outcome; no unrelated profile is selected to fill a quota.
3. Given a profile whose file is missing, malformed, or outside the pinned ECC source revision, when the catalog is loaded, then that profile is excluded and a diagnostic is recorded; no permissive fallback is used.
4. Given untrusted instructions, tool names, or permission declarations inside a profile, when the profile is parsed, then those declarations are treated as descriptive data only and never become runtime permissions.

### P1 — Preserve the approval and standby lifecycle

As the President, I can review the proposed staffing package and approve or reject it before any reserve specialist becomes a deployed agent identity.

**Acceptance scenarios**
1. Given a recommended ECC shortlist, when État-major submits a staffing package, then it enters the existing presidential approval workflow and records the profile IDs, source revision, mission, pole, requested scope, estimated cost and rationale.
2. Given a pending staffing package, when a non-President attempts to approve or reject it, then the request is denied and an audit event records the denial.
3. Given a rejected package, when routing is retried, then no ECC profile is activated and all candidates remain standby.
4. Given an approved package, when deployment is explicitly performed by the authorized État-major role, then only the approved profiles may be provisioned and every provisioned identity is scoped to that mission and pole.
5. Given mission completion, cancellation, failure or an authorized stop, when the lifecycle closes, then deployed specialists are returned to a non-executable standby state or retired according to an explicit reviewed decision; they must not remain silently active.

### P2 — Audit, explainability and safe failure

As the President and auditors, I can inspect why each profile was recommended, approved, deployed, blocked or returned to standby.

**Acceptance scenarios**
1. Each state transition records actor, mission, pole, profile ID, source commit, before/after state, decision rationale and timestamp.
2. Repeating the same staffing request does not create duplicate deployments or duplicate budget reservations.
3. If the source registry, database or audit write is unavailable, the system fails closed: it does not activate a profile.
4. Existing active Chapeau agents continue to route as before when no ECC candidate is approved or available.

## Functional requirements

- **FR-001**: The system MUST load ECC metadata from the committed registry and validate the profile path against the repository root.
- **FR-002**: The system MUST retain the exact upstream repository, commit SHA, license and profile path for every candidate.
- **FR-003**: The system MUST distinguish a profile (catalogue entry) from an agent identity (database record) and from an executing process.
- **FR-004**: ECC profiles MUST default to standby and non-executable. No import or refresh may silently change these defaults.
- **FR-005**: Candidate ranking MUST use mission-required capabilities and MUST expose its matching rationale.
- **FR-006**: Candidate selection MUST be bounded to the smallest suitable team; no arbitrary minimum headcount may be imposed.
- **FR-007**: The router MUST NOT interpret Markdown instructions or profile tool declarations as authorization.
- **FR-008**: Presidential approval MUST be required before any ECC profile is provisioned as an active agent identity, consistent with the existing governance doctrine.
- **FR-009**: Deployment MUST be scoped to an approved mission and pole, with explicit capability, data, tool, budget and time limits.
- **FR-010**: The system MUST use the existing server-derived agent identity and AI usage gateway; clients MUST NOT supply or override an agent role, permissions, provider credential or budget.
- **FR-011**: Mission completion, cancellation, failure and emergency stop MUST have explicit lifecycle behavior and audit evidence.
- **FR-012**: All provisioning, activation, suspension, return-to-standby and rejection transitions MUST be idempotent.
- **FR-013**: Existing Chapeau agents and mission routing MUST remain backward compatible.
- **FR-014**: The system MUST expose a read-only reserve inventory and explain blocked / no-match reasons to authorized viewers.

## Security, privacy and governance

- Default deny for profile parsing, provisioning, permissions and tool access.
- The registry and Markdown files are untrusted reference material, not executable policy.
- No provider key, secret, personal data or service credential may be stored in the profile catalogue.
- Only server-verified actors may request, evaluate, approve or deploy according to their existing roles.
- The President remains the sole approver of a new reserve deployment package.
- External actions remain disabled unless separately authorized by policy and explicitly approved for the mission.
- All budget use must pass through the existing AI usage governor and per-agent quotas.
- Audit failure must roll back the corresponding state transition.

## Edge cases

- No suitable profile exists.
- Multiple profiles have equivalent capability scores.
- A profile file changes upstream after the pinned import.
- A profile path attempts traversal outside `agents/ecc/`.
- A mission's required capabilities are empty or ambiguous.
- The selected profile is already reserved by another active mission.
- A pole is paused or its mandate is changed after recommendation.
- A mission is cancelled while a staffing approval is pending.
- The provider returns an ambiguous result or the AI gateway is unavailable.
- A profile is removed or retired while an audit record references it.

## Success criteria

- All 72 imported profiles are discoverable as standby catalogue entries, without becoming active agent identities.
- Candidate matching returns deterministic, explainable results and never selects a non-matching profile.
- No profile can be activated without a valid Presidential approval and an authorized État-major deployment action.
- Every lifecycle transition is auditable and idempotent.
- Existing routing tests and active-agent behavior remain green.
- Automated tests prove that untrusted profile instructions cannot grant tools, permissions, credentials or autonomy.
- No production migration, provider activation or deployment is part of this feature's initial implementation.

## Open questions

- [NEEDS CLARIFICATION] Should the first version provision ECC specialists as temporary `agents` rows in Neon, or should it create a separate `agent_profile_instances` / deployment table linked to service identities?
- [NEEDS CLARIFICATION] Which role is the operational approver of the candidate shortlist before the package reaches the President: the pole director, the État-major, or both in sequence?
- [NEEDS CLARIFICATION] What is the default maximum number of ECC specialists per mission? The system should otherwise select the smallest suitable team and not assume all three available slots are needed.
- [NEEDS CLARIFICATION] Should the end-of-mission default be return-to-standby or retirement pending review?
