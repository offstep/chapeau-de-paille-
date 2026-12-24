# Implementation Plan: Chapeau ECC Reasoning Engine

**Branch**: spec/009-ecc-reasoning-engine  
**Spec**: [spec.md](./spec.md)  
**Status**: Draft — V1 decisions reconciled; implementation not authorized

## Summary

Build a bounded, provider-adapted reasoning loop for one selected ECC specialist at a time. The runtime loads one pinned ECC profile, combines it with compact mission context, invokes a server-selected model through a metered inference gateway, validates the response, and either finishes or proposes a mission-scoped tool action. The first version uses a conservative propose/authorize/execute cycle rather than giving the model direct tool execution. Existing mission orchestration, policy, secrets, integrations, audit, idempotency and usage accounting remain authoritative.

The 72 ECC Markdown files remain unchanged and are never treated as executable code or authority declarations.

## Technical context

- Node.js 20+, JavaScript ES modules; Neon PostgreSQL; versioned SQL migrations.
- Existing AI path: src/ai/openai-runtime.mjs meters OpenAI, reserves quota, settles authoritative token usage and blocks ambiguous redispatch.
- Existing provider adapters: src/integrations/provider-adapters.mjs supports text generation for OpenAI, Anthropic, Gemini and Mistral, plus search/scrape. These adapters do not yet share the OpenAI usage settlement path.
- Existing orchestration: orchestration_runs, orchestration_work_items, mission routing and active-agent selection.
- Existing tool endpoint is restricted to President / technical administrator and checks integration grants, permissions and connected secrets.
- Tests: Node built-in runner (node --test); npm run check.
- No new dependency planned.

## Constitution and governance gate

- [x] The reasoning engine itself does not change institutional powers.
- [x] Profile content cannot create permissions, credentials, budget, role or approval authority.
- [x] Provider secrets remain server-side.
- [x] Paid inference and external actions remain budgeted, idempotent and auditable.
- [x] Stop/cancel prevents further dispatch.
- [ ] Governance dependency: docs/constitution.md Titles I, II and VIII reserve new-agent reinforcement deployment for Presidential validation after General Staff review. This feature must not bypass that rule. Direct deployment authority for pole directors requires a separate constitutional amendment and approval.
- [ ] The spec and this plan are drafts. No implementation, production migration, live provider call or deployment is authorized here.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Provider neutrality | Adapter registry normalizes text, but only OpenAI has complete metered inference. | Create a provider-neutral metered gateway; initially enable only providers with verified usage and pricing settlement. | Prevent unmetered reasoning calls. |
| Tool invocation | Current adapters return text and do not normalize native function calls. | V1 uses structured action proposals; server validates policy and approval before execution. No native auto-tool loop initially. | Safer common contract across providers. |
| Tool execution | Public endpoint is President/admin-only and checks grants. | Reuse/extract an internal server-side tool service with verified actor, agent, mission and policy context. Keep HTTP authorization intact. | Avoid internal HTTP recursion and policy bypass. |
| Temporary specialist identity | ECC Markdown is not an agents row; budgets and idempotency use agent_id. | Keep a separate profile-instance/deployment row linked to profile, mission, pole and operational agent_id. Any agents row provisioning and service credential creation remain governed actions. | Preserve profile/identity/process separation and reuse accounting. |
| Execution history | No dedicated execution transcript store was identified in reviewed schema. | Add execution and append-only step records with bounded, redacted summaries. | Auditable progress without unbounded prompt storage. |
| Initial live provider | OpenAI currently has the complete usage gateway. | OpenAI only for the first live pilot; keep the gateway provider-neutral and disable other providers until their metering and pricing settlement are verified. | Reuse verified quota/idempotency safeguards without enabling unmetered adapters. |
| Default ceilings | No approved production limits were found. | Enforce server-configured hard ceilings for steps, duration, input/output tokens and execution/mission-agent cost; keep live activation blocked until numeric values and their configuration source are explicitly approved. | Avoid inventing budget or autonomy settings. |

## Architecture and data model

### Execution flow

1. Authenticated request identifies mission and catalogue profile ID. It cannot supply role, operational identity, provider secret, model allowlist, tool grants or budget.
2. Application service verifies mission status, actor authorization, existing staffing/deployment approval and stop state.
3. Profile repository resolves profile ID through agents/registry.json, verifies the path is inside agents/ecc/, loads only that profile and pins source revision/hash.
4. Runtime loads compact mission context and creates/reuses an idempotent execution record.
5. Server-side provider policy resolves provider/model. Metered gateway reserves usage before dispatch.
6. Model returns a final structured result or bounded action proposal. Parser validates schema and rejects unknown action types.
7. For a proposal, server checks mission grants, tool schema, provider connection, risk/approval policy and stop state. If human approval is required, execution enters awaiting_approval. Only explicitly pre-authorized low-risk tools may run without further approval.
8. Tool output is truncated and marked untrusted. The next model call receives only a compact summary and relevant result.
9. Execution ends on final result, cancellation, error or any step/time/token/cost ceiling. Final status and audit references are persisted; mission completion closes the profile instance and returns it to standby.

### Proposed persistence

Add a versioned migration (number confirmed against main during implementation):

- agent_profile_instances: mission-scoped use of a catalogue profile, linked to profile_id, pinned source revision/hash, mission, pole, operational agent_id, status, authorized scope, actor and lifecycle timestamps. Enforce concurrency/active-instance constraints in the database.
- agent_executions: execution ID, instance ID, mission ID, idempotency key, status, provider/model, step count, token/cost totals, start/end timestamps, stop reason, structured final result and error code.
- agent_execution_steps: ordered step records with type, status, bounded/redacted summaries, provider/tool references, usage/cost, timestamps and idempotency reference.

Validate exact foreign keys and lifecycle against current migrations before writing SQL. Reuse ai_usage_reservations, ai_usage_events and ai_inference_idempotency; do not create a parallel usage ledger.

### Proposed modules

- src/agents/ecc-profile-repository.mjs — safe registry/profile lookup, path containment, hash and source revision pinning.
- src/ai/inference-gateway.mjs — provider-neutral metered inference interface; initial OpenAI implementation delegates to existing usage/idempotency logic.
- src/ai/agent-reasoning-engine.mjs — bounded state machine and prompt/context assembly; no direct database secrets.
- src/application/agent-execution-service.mjs — authorization, lifecycle, mission/deployment checks, orchestration and stop/cancel.
- src/repositories/agent-execution-repository.mjs — transactional persistence.
- src/domain/agent-execution.mjs — deterministic transitions, limits and action-proposal validation.
- Internal tool execution service extracted from existing integration runtime if needed, preserving public HTTP authorization.

These are proposed boundaries; reuse existing repository conventions and avoid duplicating services discovered during implementation.

## API / contracts

Exact route prefix must follow src/server.mjs conventions during implementation. Proposed contract:

- POST /api/missions/:missionId/agent-executions — body { profileId, idempotencyKey }; server derives actor, operational agent identity, provider/model, budget, limits and tools; returns { executionId, instanceId, status }.
- GET /api/agent-executions/:executionId — safe status, result, usage and step summaries; no secrets or unrestricted raw prompts.
- POST /api/agent-executions/:executionId/stop — requires existing stop authority and durably blocks new model/tool dispatches.
- Approval uses existing decision/approval mechanism; it must not bypass Presidential approval.

Errors: authorization denied, mission not executable, profile missing/hash mismatch, instance already deployed, provider/budget unavailable, idempotency conflict, limit reached, approval required, stopped/cancelled and ambiguous provider outcome.

## Files affected

### Expected new files

- src/agents/ecc-profile-repository.mjs
- src/ai/inference-gateway.mjs
- src/ai/agent-reasoning-engine.mjs
- src/application/agent-execution-service.mjs
- src/repositories/agent-execution-repository.mjs
- src/domain/agent-execution.mjs
- migrations/NNN_agent_reasoning_engine.sql
- test/ecc-profile-repository.test.mjs
- test/agent-execution-domain.test.mjs
- test/agent-reasoning-engine.test.mjs
- test/agent-execution-service.test.mjs
- test/agent-execution-api.test.mjs
- docs/agent-reasoning-engine.md

### Expected existing files to update

- src/server.mjs — authenticated execution/status/stop routes.
- src/integrations/tool-runtime.mjs or a new internal service — mission-scoped tool invocation.
- src/ai/openai-runtime.mjs — extract/reuse metered contract without weakening existing safeguards.
- package.json — add new modules to npm run check.
- README.md and docs/architecture.md — document engine boundary and operations.
- specs/009-ecc-reasoning-engine/spec.md — resolve open questions and approved contracts.

No ECC source Markdown or registry entries should change.

## Testing and verification

- Profile registry tests: traversal rejection, missing profile, hash mismatch and exactly one-profile loading.
- Domain tests: transitions, idempotency, step/time/token/cost ceilings, cancellation and stop.
- Prompt tests: never inject all 72 profiles; bounded history.
- Adversarial tests: profile/model/tool content cannot change policy, identity, provider, budget or grants.
- Gateway tests: reserve before dispatch, authoritative settlement, quota denial, and no retry after ambiguous outcomes.
- Tool tests: reject ungranted, malformed, out-of-scope and high-risk actions or pause for approval.
- Service/API tests: authorization, mission status, deployment approval, duplicate starts, stop races, audit failure and safe result projection.
- Regression: npm run check; npm test; targeted tests.
- CI uses fake providers and test database fixtures; no live provider calls.

## Rollout, migration and rollback

1. Implement and test domain/profile repository without live execution.
2. Add migration and repository; apply only to disposable/test database first.
3. Implement gateway and reasoning loop with fake provider.
4. Add authenticated routes, initially feature-flagged off.
5. Pilot one profile on a test mission with fake tools and strict ceilings.
6. Enable a live provider only after provider usage/pricing, integration secret and per-agent/global budgets are explicitly configured and verified.
7. Production migration and deployment require separate explicit authorization.

Rollback: disable feature flag and stop new executions; preserve execution, audit and usage records. Never delete settled usage or audit evidence. Prefer forward-fix or leave inert tables if records exist.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Profile prompt injection | Unauthorized action/data disclosure | Profile is untrusted; server policy and allowlists dominate. |
| Provider usage differences | Unmetered spend | Enable only providers with tested usage/pricing normalization. |
| Infinite loop | Cost/runaway work | Hard step, time, token and budget ceilings; durable stop. |
| Duplicate start or ambiguous failure | Duplicate billing/side effects | Stable idempotency; no automatic redispatch after ambiguity. |
| Existing tool endpoint role restrictions | Engine cannot safely reuse public endpoint | Extract internal service with verified context; preserve HTTP checks. |
| Governance conflict | Unauthorized staffing | Require existing approval; no constitutional amendment in this feature. |
| Audit/database outage | Untraceable execution | Fail closed before external dispatch and on lifecycle transitions. |
| Excessive prompt storage | Privacy/storage growth | Store bounded summaries/hashes; no secrets or unnecessary raw context. |

## Decisions reconciled; approvals still required

- V1 provider decision is resolved: OpenAI only for the first live pilot behind a provider-neutral metered gateway. Other providers stay disabled until usage/pricing settlement is verified.
- V1 tool contract is resolved: structured proposal → server policy and required approval → tool execution. No native model-controlled tool execution.
- Limits are resolved at the policy level: hard server-configured ceilings for steps, duration, input/output tokens and cost. Numeric production values and the authoritative configuration source require explicit approval before live inference.
- Constitutional deployment authority is not changed. Creating/provisioning and deploying an operational identity for an ECC profile instance must follow the existing Presidential validation process.

## Gates before implementation and live operation

- Formal approval of the spec and plan is required before implementation starts.
- Engineering may build and test with fake providers and test databases while the feature remains disabled by default.
- Presidential approval for the operational staffing/deployment path is required before any real profile instance is deployed.
- Explicit approval of numeric ceilings, live provider integration/secret/model/budgets, production migration and production deployment remains separate.
