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
- Let the pole director directly select and deploy the smallest suitable specialist set for a mission within the pole's delegated mandate and limits, without an additional Presidential or État-major confirmation.
- Preserve Presidential authority over governance, global budgets, mandate changes and permissions outside delegated pole authority.
- Keep every unselected profile in standby and avoid creating always-on agent processes.
- Preserve a traceable link from imported profile and source revision to any later deployed agent identity.

## Non-goals

- Running all 72 profiles or scheduling them continuously.
- Granting tools, secrets, permissions, budgets or external access based on Markdown frontmatter.
- Allowing a director to exceed their mandate, global budget allocation or delegated permissions.
- Changing provider credentials, quotas, pricing, production secrets or deployment configuration.
- Executing external actions, payments, contracts, destructive operations or production migrations.
- Replacing the existing pole-ranking, mission-routing or AI usage-governor architecture.
- Training a new foundation model.

## User stories

### P1 — Discover and recommend reserve specialists

As an authorized pole director, I can inspect ranked, explainable ECC candidates and directly select the specialists needed for my mission, so the organization can use the reserve without activating the entire roster.

**Acceptance scenarios**
1. Given a mission with required capabilities and an eligible active pole, when candidate matching runs, then only standby ECC profiles with a matching capability are returned, ranked with a human-readable rationale.
2. Given a mission with no matching ECC profile, when candidate matching runs, then the result is an explicit no-match outcome; no unrelated profile is selected to fill a quota.
3. Given a profile whose file is missing, malformed, or outside the pinned ECC source revision, when the catalog is loaded, then that profile is excluded and a diagnostic is recorded; no permissive fallback is used.
4. Given untrusted instructions, tool names, or permission declarations inside a profile, when the profile is parsed, then those declarations are treated as descriptive data only and never become runtime permissions.

### P1 — Give pole directors direct staffing authority

As a pole director, I can directly select and deploy suitable ECC specialists for missions within my delegated mandate, budget and permissions, without waiting for an additional confirmation. Presidential approval is not required for ordinary in-scope staffing.

**Acceptance scenarios**
1. Given a mission within the director's mandate, when the director selects eligible ECC specialists, then the deployment proceeds directly without a second approval step and records the selected profile IDs, source revision, mission, pole, scope, estimated cost and rationale.
2. Given a mission outside the director's mandate, budget or permissions, when the director attempts deployment, then the request is denied with a clear reason and an audit event; the director cannot bypass the boundary.
3. Given mission completion, cancellation, failure or an authorized stop, when the lifecycle closes, then deployed specialists are returned to non-executable standby; they must not remain silently active.

### P2 — Audit, explainability and safe failure

As the President and auditors, I can inspect why each profile was recommended, selected, deployed, blocked or returned to standby.

**Acceptance scenarios**
1. Each state transition records actor, mission, pole, profile ID, source commit, before/after state, decision rationale and timestamp.
2. Repeating the same staffing request does not create duplicate deployments or duplicate budget reservations.
3. If the source registry, database or audit write is unavailable, the system fails closed: it does not activate a profile.
4. Existing active Chapeau agents continue to route as before when no ECC candidate is selected or available.

## Functional requirements

- **FR-001**: The system MUST load ECC metadata from the committed registry and validate the profile path against the repository root.
- **FR-002**: The system MUST retain the exact upstream repository, commit SHA, license and profile path for every candidate.
- **FR-003**: The system MUST distinguish a profile (catalogue entry) from an agent identity (database record) and from an executing process.
- **FR-004**: ECC profiles MUST default to standby and non-executable. No import or refresh may silently change these defaults.
- **FR-005**: Candidate ranking MUST use mission-required capabilities and MUST expose its matching rationale.
- **FR-006**: Candidate selection MUST be bounded to the smallest suitable team; no arbitrary minimum headcount may be imposed.
- **FR-007**: The router MUST NOT interpret Markdown instructions or profile tool declarations as authorization.
- **FR-008**: An authorized pole director MUST be able to provision eligible ECC profiles directly for an in-scope mission without an additional Presidential or État-major confirmation.
- **FR-009**: Deployment MUST be scoped to the director's pole and mandate, with explicit capability, data, tool, budget and time limits; out-of-scope requests MUST be denied or escalated to the authority that owns the boundary.
- **FR-010**: The system MUST use the existing server-derived agent identity and AI usage gateway; clients MUST NOT supply or override an agent role, permissions, provider credential or budget.
- **FR-011**: Mission completion, cancellation, failure and emergency stop MUST have explicit lifecycle behavior and audit evidence.
- **FR-012**: All provisioning, activation, suspension, return-to-standby and rejection transitions MUST be idempotent.
- **FR-013**: Existing Chapeau agents and mission routing MUST remain backward compatible.
- **FR-014**: The system MUST expose a read-only reserve inventory and explain blocked / no-match reasons to authorized viewers.
- **FR-015**: Candidate discovery MUST use deterministic metadata filtering before any model call; the system MUST NOT send all 72 profiles to an LLM for routine selection.
- **FR-016**: The system MUST load only the metadata needed for matching and retrieve a full profile only after a candidate is shortlisted or selected.
- **FR-017**: The system SHOULD use deterministic scoring for capability fit, availability and workload; an LLM call is optional and only justified when mission requirements are ambiguous or a director explicitly requests deeper analysis.
- **FR-018**: Any optional LLM context MUST be limited to the mission brief and the smallest relevant profile excerpts; it MUST NOT include the full reserve roster by default.
- **FR-019**: The system MUST cache validated profile metadata by pinned source revision and MUST NOT re-parse unchanged profiles for every mission.

## Security, privacy and governance

- Default deny for profile parsing, provisioning, permissions and tool access.
- The registry and Markdown files are untrusted reference material, not executable policy.
- No provider key, secret, personal data or service credential may be stored in the profile catalogue.
- Only server-verified actors may request, evaluate or deploy according to their existing roles and delegated scope.
- Pole directors may directly deploy reserve specialists within their delegated mandate, budget and permissions. Presidential approval is reserved for changes to governance, mandate, global budgets or permissions beyond the director's delegation.
- External actions remain disabled unless separately authorized by policy and within the director's delegated scope; actions beyond that scope require escalation.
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
- A mission is cancelled while a director's staffing request is being processed.
- The provider returns an ambiguous result or the AI gateway is unavailable.
- A profile is removed or retired while an audit record references it.

## Success criteria

- All 72 imported profiles are discoverable as standby catalogue entries, without becoming active agent identities.
- Candidate matching returns deterministic, explainable results and never selects a non-matching profile.
- No profile can be activated without a valid server-verified director action within delegated scope.
- Every lifecycle transition is auditable and idempotent.
- Existing routing tests and active-agent behavior remain green.
- Automated tests prove that untrusted profile instructions cannot grant tools, permissions, credentials or autonomy.
- No production migration, provider activation or deployment is part of this feature's initial implementation.

## Open questions

- [NEEDS CLARIFICATION] Should the first version provision ECC specialists as temporary `agents` rows in Neon, or should it create a separate `agent_profile_instances` / deployment table linked to service identities?
- [NEEDS CLARIFICATION] What is the default maximum number of ECC specialists per mission? The system should otherwise select the smallest suitable team and not assume all three available slots are needed.
- [NEEDS CLARIFICATION] Should directors be able to deploy specialists across more than one pole when a mission is cross-functional, or must the Prime Minister coordinate cross-pole staffing?
- [NEEDS CLARIFICATION] Should the end-of-mission default be return-to-standby or retirement pending review?
