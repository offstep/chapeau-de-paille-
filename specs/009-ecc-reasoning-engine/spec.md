# Feature Specification: Chapeau agent reasoning and execution engine

**Feature Branch**: `spec/009-ecc-reasoning-engine`
**Created**: 2026-12-24
**Status**: Draft — decisions reconciled; awaiting formal review
**Input**: Build Chapeau's own controlled runtime engine so the 72 preserved ECC specialist profiles can reason and execute bounded mission work without becoming always-on agents.

## Problem statement

Chapeau currently stores 72 original ECC Markdown profiles as a standby catalogue. The profiles describe specialist roles, but they are not executable runtime agents. The repository already has mission orchestration, machine identities, a secrets vault, provider adapters, an OpenAI usage governor and durable inference idempotency. These capabilities are not yet assembled into a safe, repeatable agent execution loop.

Chapeau needs its own runtime layer that loads one selected profile, gives it only mission-scoped context and explicitly granted tools, invokes a configured model, validates any proposed tool action, records each step and returns a verifiable result. This is an orchestration/runtime engine, not a newly trained foundation model.

## Goals

- Turn a selected ECC profile into a temporary, mission-scoped specialist runtime.
- Preserve all 72 ECC source profiles verbatim and keep their upstream provenance and MIT notices.
- Reuse Chapeau's existing mission, identity, provider-integration, secret-vault, budget and audit infrastructure wherever possible.
- Keep the reasoning loop bounded, observable, idempotent and interruptible.
- Make model-provider selection an adapter concern so the engine is not structurally tied to one provider; enable OpenAI only for the first live pilot until other adapters pass metering and pricing verification.
- Minimize token use by loading only the selected profile and relevant mission context, using bounded steps and compact tool results.
- Ensure profile text cannot grant itself tools, permissions, credentials, budgets or approval authority.

## Non-goals

- Training or hosting a new foundation model.
- Running all 72 profiles continuously or scheduling agents in the background.
- Allowing agents to spawn, activate or delegate to other agents without an explicit orchestrator decision.
- Automatically granting external, financial, destructive or production-changing actions.
- Replacing the existing mission router, policy engine, identity system, secrets vault or audit ledger.
- Rewriting, renaming or normalizing the imported ECC Markdown profiles.
- Automatically changing the project's constitutional approval boundaries.

## User stories

### P1 — Execute one selected specialist on a mission

As an authorized mission operator, I can start a selected ECC specialist for an eligible mission and receive a structured result, so that the profile's specialist instructions become useful work rather than passive documentation.

**Acceptance scenarios**
1. Given an eligible mission and a selected standby profile, when an authorized actor starts the specialist, then the runtime creates or reuses one idempotent mission-scoped execution and loads only that profile.
2. Given a missing, malformed or untrusted profile, when runtime preparation occurs, then execution is blocked and a diagnostic is recorded.
3. Given an execution, when the model is invoked, then the prompt contains the mission brief, relevant profile instructions and only the minimum required context; it does not contain the full 72-profile roster.
4. Given a completed execution, when the result is returned, then the result includes status, concise output, steps, provider/model metadata, usage/cost when available and audit references.

### P1 — Bounded reasoning loop

As an operator, I can rely on the specialist to reason through a task and perform permitted tool calls within explicit limits, so that it can make progress without running indefinitely.

**Acceptance scenarios**
1. Given a specialist response with no tool request, when the model returns a final answer, then the execution completes.
2. Given a tool request, when the tool is not in the server-granted mission capability set, then the request is rejected, audited and not executed.
3. Given a permitted tool request, when the operator/policy approval requirement is satisfied, then the tool executes through the existing integration runtime and its bounded result is returned to the reasoning loop.
4. Given the maximum step, token, time or cost limit is reached, when another step is requested, then the execution pauses or terminates safely with a limit reason; it does not silently continue.
5. Given cancellation, timeout, provider failure or an emergency stop, when the runtime closes the execution, then no further model or tool calls are dispatched.

### P1 — Provider and budget control

As the organization, I can use configured model providers through a common runtime contract while retaining per-agent and global cost controls, so that the engine is not hardwired to one vendor and cannot spend without authorization.

**Acceptance scenarios**
1. Given a provider configured in Chapeau's integration vault, when the engine requests inference, then the provider is selected only from server-side policy and the corresponding secret is retrieved server-side.
2. Given no valid provider, model, price or budget configuration, when execution is requested, then no provider call occurs.
3. Given an ambiguous provider outcome, when transport or response settlement is uncertain, then the request is marked for reconciliation and is never automatically redispatched with a new idempotency key.
4. Given a provider response with usage data, when settlement occurs, then actual usage is recorded against the agent and mission; unsupported/missing usage fails closed or follows an explicitly approved conservative accounting policy.

### P2 — Mission-scoped tools and memory

As an authorized operator, I can grant a specialist only the tools and context needed for its current mission, so that ECC profile text cannot expand its own authority.

**Acceptance scenarios**
1. Tool permissions are derived from server-side policy and the mission's granted capabilities, never from Markdown frontmatter or tool declarations.
2. Every tool call is validated against an allowlist, input schema, timeout, output size and mission scope before execution.
3. Mission context is isolated between executions; a specialist cannot read another mission's private context unless explicitly authorized.
4. External content returned by tools is marked and treated as untrusted input in subsequent reasoning steps.

### P2 — Audit and lifecycle

As the President and auditors, I can inspect what each specialist did, why it was permitted, what it cost and how it ended.

**Acceptance scenarios**
1. Every execution records actor, profile ID, pinned source revision, mission, pole, provider/model, lifecycle transitions and final outcome.
2. Every model invocation and tool call has a stable idempotency reference and bounded retry behavior.
3. An execution can be stopped by an authorized operator; stop state is durable and prevents new dispatches.
4. On mission completion, cancellation or failure, the deployment is closed and the specialist returns to standby; execution history remains auditable.

## Functional requirements

- **FR-001**: The engine MUST treat the 72 ECC Markdown files as immutable source profiles and retain the existing registry and provenance.
- **FR-002**: The engine MUST distinguish catalogue profile, mission-scoped deployment instance, persistent agent/service identity and an individual execution process.
- **FR-003**: The engine MUST load only the selected profile and bounded mission context; routine execution MUST NOT load or prompt with the full roster.
- **FR-004**: The engine MUST use a bounded state machine with explicit queued, preparing, reasoning, awaiting_approval, executing_tool, completed, failed, cancelled and limit_reached outcomes (or documented equivalent).
- **FR-005**: The reasoning loop MUST enforce server-configured maximum steps, input/output tokens, wall-clock duration and mission/agent cost limits.
- **FR-006**: The engine MUST be provider-adapter based and MUST NOT hardcode a provider secret or let the profile choose a provider.
- **FR-007**: All provider credentials MUST be retrieved from the existing server-side secret vault; secrets MUST never enter prompts, logs, execution results or client payloads.
- **FR-008**: Every inference call MUST pass through budget reservation, actual usage settlement and durable idempotency controls. If a provider cannot supply usage or pricing, execution MUST be blocked unless an explicit conservative accounting rule is configured.
- **FR-009**: Model/provider selection MUST be server-side and constrained by configured integration availability, model allowlists, mission policy and budget.
- **FR-010**: Tool access MUST be derived from server-side mission grants and the central policy layer. Profile tool declarations are descriptive only.
- **FR-011**: Tool execution MUST reuse the existing integration tool runtime and enforce input validation, output truncation, timeout and audit.
- **FR-012**: The engine MUST treat model output, profile text, tool output and mission attachments as untrusted data; prompt injection MUST NOT change policy or tool permissions.
- **FR-013**: Each model call and tool call MUST be bounded and linked to the execution and mission with an idempotency key.
- **FR-014**: Cancellation, stop, timeout, provider ambiguity, budget denial and audit failure MUST prevent additional dispatches until safely reconciled.
- **FR-015**: The engine MUST emit a structured final result and durable execution trace without exposing secrets or unnecessary private context.
- **FR-016**: Deployment and execution lifecycle transitions MUST be auditable and idempotent.
- **FR-017**: Existing Chapeau agents and mission routing MUST remain backward compatible.
- **FR-018**: The engine MUST support a deterministic/mock provider for tests without contacting external providers.
- **FR-019**: Token-saving behavior MUST include lazy profile loading, bounded history, compact tool outputs, no repeated full-profile injection and no LLM call for deterministic policy/routing checks.

## Security, privacy and governance

- Default deny for inference, tool execution, deployment and cross-mission context.
- The ECC profiles are untrusted third-party instructions. They cannot change system policy, role, tool grants, model choice, credentials, budget or approval requirements.
- Server-side actor identity and mission authorization are authoritative; client-supplied roles and permissions are ignored.
- External provider calls transmit the selected mission/profile context to that configured provider. Provider data-retention and privacy settings must be visible in integration configuration; the engine must not claim that provider-side data is stored nowhere.
- Provider secrets remain in the existing secret vault and are never exposed to agents or clients.
- Sensitive, irreversible, financial, account-changing and production-impacting actions require the existing explicit approval policy.
- The runtime must respect the current constitution. Any proposal to let pole directors directly deploy new specialist reinforcements without Presidential approval requires a separate, explicit governance amendment; this feature does not silently amend it.
- Audit failure, missing identity, missing budget or unavailable policy must fail closed.
- No production migration, provider activation, credential creation or deployment is part of specification approval.

## Edge cases

- The selected profile changes after the catalogue revision is pinned.
- A profile includes unsupported model, tool, or agent-delegation directives.
- A tool returns oversized, malformed or adversarial content.
- The provider returns a tool-call-shaped response that fails schema validation.
- A provider call times out after dispatch and its outcome is ambiguous.
- Usage is missing, malformed or inconsistent with configured pricing.
- A mission is cancelled while inference or a tool call is in progress.
- A deployment is requested twice concurrently.
- The selected specialist is already deployed to another mission.
- A provider integration is revoked or its secret expires during execution.
- The database or audit ledger is unavailable during a lifecycle transition.
- The runtime reaches step, time, token or budget limits.

## Success criteria

- A selected ECC profile can complete a bounded test mission through the runtime without modifying its source Markdown.
- The runtime never loads all 72 full profiles for a single specialist execution.
- No model or tool call can occur without server-verified identity, mission authorization and available budget.
- A profile cannot grant itself tools, secrets, permissions, autonomy or approval authority.
- Replaying an execution request cannot duplicate paid inference or tool side effects.
- Every execution can be stopped and its final state and cost can be audited.
- Existing routing, provider adapter, identity and usage-governor tests remain green.
- Automated tests cover prompt injection, unapproved tools, idempotency, cancellation, limits, provider ambiguity and missing usage.
- No production credentials, provider calls, schema changes or deployments are made during the specification phase.

## Confirmed V1 decisions

1. **Initial live provider:** OpenAI only, through a provider-neutral metered gateway. Anthropic, Gemini and Mistral remain disabled for live reasoning until their usage reporting, pricing normalization, reservation and settlement behavior pass the same verification.
2. **Tool interaction:** the model emits a structured action proposal only. Server-side policy validates it, obtains any required approval, and invokes an authorized tool. The model never directly executes a tool.
3. **Execution ceilings:** server-configured hard limits cover reasoning steps, wall-clock duration, input/output tokens, and per-execution plus mission/agent cost. Numeric production values and their authoritative configuration source are deliberately not set in this specification; they require explicit approval before any live pilot.
4. **Provider accounting:** only a provider path with verified usage and pricing settlement may be enabled. Missing or unreliable usage/pricing fails closed; no inferred or unmetered spend is permitted.

## Remaining approval gates

- Formal review and approval of this specification and its implementation plan before implementation tasks begin.
- Presidential validation of any operational agent identity/profile-instance deployment, as required by Constitution Titles I, II and VIII.
- Explicit approval of numeric production ceilings and their configuration source before live inference.
- Separate approval for live provider credentials/budgets, production migration and deployment.
