# 013 — Mission creation, provider selection and real execution

## Status
Approved product direction — implementation must pass the existing Spec Kit review and verification gates.

## Problem
The current Missions UI can persist a proposed mission, but it cannot configure a live provider/model or launch the reasoning runtime. A separate routing action is not the requested user experience, and a success message must never imply that an agent is running when only a database row was created.

## User outcome
The President creates a mission, chooses the responsible pole, chooses a connected AI provider and model, and launches it from one flow. Chapeau de Paille then starts a durable execution, reports real progress, and returns the result. The President does not select individual ECC profiles or agents one by one.

## Functional requirements
- FR-001: The mission form collects title, objective, context/instructions, priority, optional project, required capabilities and optional deadline.
- FR-002: The President selects a pole from active organizational poles. If the product later permits automatic routing, that must be an explicit separate choice; it must not silently override a selected pole.
- FR-003: The President selects a connected provider and a model available for that provider. The UI must not show disconnected providers or models not allowlisted by the backend.
- FR-004: Provider/model selection is mission-scoped execution configuration; it must not overwrite an integration connection's global settings.
- FR-005: On “Lancer la mission”, the backend validates mission ownership, pole status, provider connection, encrypted secret availability, model allowlist, user permissions, usage budget and execution limits before creating a run.
- FR-006: The launch operation persists the mission and a durable execution/run record with an idempotency key. Repeated clicks/retries must not create duplicate runs.
- FR-007: A successful launch response means a durable run was accepted, not that the work is complete. The UI must show queued/running/blocked/completed/failed/cancelled states based on backend state.
- FR-008: The Prime Minister/pole director selects suitable active agents and ECC specialist profiles from capabilities, availability, workload and permissions. The President does not manually select individual agents.
- FR-008a: Within the authority already delegated by the President, the pole director may activate the required standby ECC profiles for the mission without requesting a separate Presidential approval for each specialist. This does not grant new provider/tool permissions, expand the director's mandate, or bypass budget and risk policies. Any action outside the existing delegation remains approval-gated.
- FR-009: The selected provider/model is used by the execution gateway for all reasoning steps unless a governed fallback policy is explicitly configured. No silent provider substitution.
- FR-010: The UI displays actual run events/progress, current phase, assigned pole, selected provider/model, bounded usage/cost, output and blockers. No invented percentages or simulated progress.
- FR-011: The President can stop an active run. Stop requests and terminal states must be confirmed by the backend.
- FR-012: All provider calls use existing encrypted integration secrets and server-side grants. Secrets never reach the browser, prompts, logs or run traces.
- FR-013: Enforce max steps, duration, input/output tokens, per-run and organization budgets, concurrency, timeout and retry ceilings before/during execution.
- FR-014: External, financial, irreversible, account-changing or public-facing actions remain approval-gated. A mission launch does not bypass tool permissions or approvals.
- FR-015: Failed provider tests, missing secrets, insufficient budget, unsupported models or inactive poles block launch with actionable errors and no false success.
- FR-016: Existing missions can be inspected and their run history/results reopened.

## Acceptance criteria
- AC-001: An authorized President can create a mission and choose an active pole, connected provider and allowed model in one form.
- AC-002: Clicking launch creates exactly one durable run and returns its real run identifier/status.
- AC-003: The run uses the selected provider/model; tests prove that no other provider is silently called.
- AC-004: The UI refreshes actual backend run state and displays real events/results.
- AC-005: Stop, timeout, provider failure, budget rejection and duplicate launch are tested.
- AC-006: No individual agent picker is required.
- AC-007: No secrets are exposed to the browser or persisted in mission payloads.
- AC-008: Production migrations, feature activation and real billable provider calls require separate explicit approval.

## Out of scope
- Selecting individual agents in the mission form.
- Silent fallback to another provider/model.
- Unbounded multi-agent spawning or autonomous external actions.
- Pretending that a proposed mission or queued run is already completed.
