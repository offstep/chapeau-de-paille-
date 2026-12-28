# Tasks: Chapeau ECC Reasoning Engine

**Branch**: `spec/009-ecc-reasoning-engine`  
**Spec**: [spec.md](./spec.md)  
**Plan**: [plan.md](./plan.md)  
**Status**: Implementation in progress — spec and plan approved; production activation not authorized

## Decisions confirmed for this task breakdown

- V1 live inference is **OpenAI only**, behind a provider-neutral metered gateway. Other providers remain disabled until their usage and pricing settlement paths are verified.
- V1 uses **structured action proposals followed by server-side authorization/approval and execution**. No native model-controlled tool calling.
- Execution ceilings are **server-configurable and strictly bounded** across steps, duration, input/output tokens and cost. No numeric production defaults are invented here; exact production values and configuration source require explicit approval before live activation.
- The existing constitution remains authoritative. New reinforcement deployment still requires the prescribed Presidential validation. No new authority is granted to pole directors by this feature.

## Task rules

- Execute in ID order unless tasks are explicitly marked `[P]` and have no dependency.
- Every test uses fake providers and test fixtures; CI must not contact a live model provider.
- Preserve all 72 ECC Markdown profiles and their provenance verbatim.
- Do not enable production inference, create production credentials, apply production migrations or deploy without separate explicit authorization.

## Phase 0 — Resolve specification and establish baseline

- [x] T001 Update `specs/009-ecc-reasoning-engine/spec.md`: resolve provider choice to OpenAI-only for initial live inference, with a provider-neutral gateway contract.
  - Depends on: user confirmation of V1 decisions (received).
  - Verify: spec no longer lists provider selection as an unresolved question; all acceptance criteria remain provider-neutral where appropriate.
- [x] T002 Update `specs/009-ecc-reasoning-engine/spec.md`: resolve V1 tool interaction to structured proposal → server policy/approval → execution; explicitly prohibit direct model tool execution.
  - Depends on: T001.
  - Verify: FR-010/FR-011 and acceptance scenarios describe the same proposal/authorization contract.
- [x] T003 Update `specs/009-ecc-reasoning-engine/spec.md`: resolve ceilings as server-configurable hard limits for steps, wall-clock duration, input/output tokens and cost; state that numeric production values/configuration source require separate approval.
  - Depends on: T001.
  - Verify: no invented production numeric limits; no live execution without configured ceilings.
- [x] T004 Update `specs/009-ecc-reasoning-engine/plan.md` and this task file to keep the governance gate explicit: profile-instance provisioning/deployment must follow the existing Presidential validation process.
  - Depends on: T001–T003.
  - Verify: no task or API contract grants pole directors new deployment authority; constitution remains unchanged.
- [ ] T005 Inspect current source, migrations, tests and package scripts on the implementation branch before coding; confirm actual module boundaries, migration numbering, identity relationships, route conventions and usage-ledger contracts.
  - Depends on: formal approval of spec and plan.
  - Verify: create a dedicated implementation branch from the then-current `main`; record confirmed paths/contracts in the implementation PR; do not assume proposed paths or schema names already exist.
- [ ] T006 Capture a clean baseline using the repository's existing checks and tests before implementation.
  - Depends on: T005.
  - Verify: record exact commands, results and any pre-existing failures; do not classify baseline failures as regressions.

## P1 — Specialist profile resolution and safe execution domain

- [ ] T007 Add profile repository tests for registry lookup, unknown IDs, malformed registry entries, path traversal, missing files, hash mismatch and pinned source revision.
  - Path: `test/ecc-profile-repository.test.mjs`
  - Depends on: T005.
  - Verify: `node --test test/ecc-profile-repository.test.mjs`; assert only the selected profile is read.
- [ ] T008 Implement safe ECC profile repository using registry allowlisting, path containment, content hash verification and pinned source revision.
  - Path: `src/agents/ecc-profile-repository.mjs`
  - Depends on: T007.
  - Verify: T007 passes; no ECC Markdown or registry entry is modified.
- [ ] T009 Add execution-domain tests for allowed lifecycle transitions, terminal states, idempotency conflicts, cancellation, stop, and step/time/token/cost ceilings.
  - Path: `test/agent-execution-domain.test.mjs`
  - Depends on: T005.
  - Verify: `node --test test/agent-execution-domain.test.mjs`.
- [ ] T010 Implement deterministic execution state machine, proposal schema validation, stop semantics and hard-limit evaluation.
  - Path: `src/domain/agent-execution.mjs`
  - Depends on: T009.
  - Verify: T009 passes; invalid transitions and over-limit continuation fail closed.

## P1 — Metered inference gateway and bounded reasoning loop

- [ ] T011 Add gateway contract tests for provider allowlisting, budget reservation before dispatch, authoritative usage settlement, missing/invalid usage, quota denial and ambiguous provider outcomes.
  - Path: `test/inference-gateway.test.mjs`
  - Depends on: T005.
  - Verify: `node --test test/inference-gateway.test.mjs`; all provider calls are mocked.
- [ ] T012 Implement provider-neutral metered inference gateway with OpenAI as the only initially enabled live adapter, delegating to existing reservation, settlement and idempotency infrastructure.
  - Path: `src/ai/inference-gateway.mjs`
  - Depends on: T011.
  - Verify: T011 passes; no second usage ledger; ambiguous outcomes are not automatically redispatched.
- [ ] T013 Add reasoning-engine tests for one-profile prompt assembly, compact mission context, bounded history, structured final output, structured action proposals and step/time/token/cost stops.
  - Path: `test/agent-reasoning-engine.test.mjs`
  - Depends on: T008, T010, T012.
  - Verify: `node --test test/agent-reasoning-engine.test.mjs`; assert the other 71 profiles are never loaded.
- [ ] T014 Implement bounded reasoning loop with lazy profile loading, compact context, structured response parsing and no direct tool execution.
  - Path: `src/ai/agent-reasoning-engine.mjs`
  - Depends on: T013, T022.
  - Verify: T013 and T022 pass; each inference dispatch requires a valid reservation and active execution state.

## P1 — Persistence, mission authorization and lifecycle service

- [ ] T015 Add repository tests for execution/step persistence, ordered append-only steps, transactional lifecycle changes, concurrency constraints and idempotent start.
  - Path: `test/agent-execution-repository.test.mjs`
  - Depends on: T005.
  - Verify: `node --test test/agent-execution-repository.test.mjs` against test database fixtures.
- [ ] T016 Design and implement a versioned migration for mission-scoped profile instances, executions and append-only execution steps after confirming actual schema/FK conventions.
  - Path: `migrations/NNN_agent_reasoning_engine.sql` (replace NNN with the next valid migration number)
  - Depends on: T005, T015.
  - Verify: migration applies and rolls forward on a disposable test database; constraints prevent conflicting active instances; no production DB is touched.
- [ ] T017 Implement execution persistence repository and transactional state/step writes, reusing existing usage and idempotency tables.
  - Path: `src/repositories/agent-execution-repository.mjs`
  - Depends on: T015, T016.
  - Verify: T015 passes; settled usage and audit records are never duplicated or deleted.
- [ ] T018 Add service tests for authenticated actor derivation, mission eligibility, existing staffing/deployment approval, policy checks, profile pinning, provider/budget denial, duplicate starts and stop races.
  - Path: `test/agent-execution-service.test.mjs`
  - Depends on: T008, T010, T012, T017.
  - Verify: `node --test test/agent-execution-service.test.mjs`; client-supplied role/provider/budget/tool grants are ignored.
- [ ] T019 Implement application service for start/status/stop, enforcing mission authorization, existing deployment approval, server-derived identity and durable stop-before-dispatch checks.
  - Path: `src/application/agent-execution-service.mjs`
  - Depends on: T018.
  - Verify: T018 passes; constitutional approval cannot be bypassed by a mission operator or pole director.
- [ ] T020 Add API tests for start, status and stop routes, authorization failures, safe result projection, idempotency and regression of existing routes.
  - Path: `test/agent-execution-api.test.mjs`
  - Depends on: T019.
  - Verify: `node --test test/agent-execution-api.test.mjs`.
- [ ] T021 Add authenticated execution start/status/stop routes using existing server conventions and feature-flag them off by default.
  - Path: `src/server.mjs`
  - Depends on: T020.
  - Verify: T020 passes; existing route authorization remains unchanged.

## P1/P2 — Mission-scoped tool proposals and security

- [ ] T022 Add security tests proving profile/model/tool/attachment content cannot grant permissions, select providers, expose secrets, change budgets, alter actor identity or bypass approvals.
  - Path: `test/agent-reasoning-security.test.mjs`
  - Depends on: T008, T010, T013.
  - Verify: `node --test test/agent-reasoning-security.test.mjs`.
- [x] T023 Add tests for tool proposal allowlisting, schema validation, mission scope, risk classification, approval-required actions, bounded provider execution, output truncation and untrusted tool results.
  - Path: `test/agent-tool-proposals.test.mjs`
  - Depends on: T019, T022.
  - Verify: `node --test test/agent-tool-proposals.test.mjs`; rejected proposals cause no side effect.
- [x] T024 Extract a shared internal server-side tool execution service that accepts verified actor/agent/mission context, reloads provider permissions and tool grants, uses the existing secret vault/adapters, and preserves public HTTP endpoint authorization.
  - Path: `src/integrations/tool-runtime.mjs` or the confirmed existing integration service boundary.
  - Depends on: T005, T023.
  - Verify: existing tool-runtime tests and T023 pass; no internal HTTP recursion or authorization bypass.
- [x] T025 Integrate proposal authorization and approved tool execution into the execution service; V1 permits only read-only web search and requires a recorded President approval before dispatch.
  - Path: `src/application/agent-execution-service.mjs`
  - Depends on: T024.
  - Verify: T023 and T020 pass; no model-originated proposal executes without server authorization.
- [ ] T026 Add audit tests for every lifecycle transition, inference dispatch, proposal, approval decision, tool call, stop, failure, usage settlement and final result; verify redaction and fail-closed behavior.
  - Path: `test/agent-execution-audit.test.mjs`
  - Depends on: T017, T019, T024.
  - Verify: `node --test test/agent-execution-audit.test.mjs`; audit outage prevents external dispatch.
- [ ] T027 Implement durable audit integration with bounded/redacted summaries and stable references; never persist provider secrets or unnecessary raw prompt/context.
  - Path: confirmed audit service boundary plus `src/application/agent-execution-service.mjs`
  - Depends on: T026.
  - Verify: T026 passes; audit records are append-only and correlated to mission/execution.

## P2 — Operations, documentation and regression

Implementation evidence for T023–T025: `src/ai/agent-tool-policy.mjs`, `src/integrations/tool-runtime.mjs`, `src/application/agent-execution-service.mjs`, `src/server.mjs`; tests: `test/agent-tool-policy.test.mjs`, `test/integration-tool-executor.test.mjs`, `test/agent-tool-approval.test.mjs`; policy: `docs/agent-tool-proposals.md`.

- [ ] T028 Add operational documentation covering architecture, state machine, provider eligibility, privacy/data transmission, limits, approval flow, stop behavior, troubleshooting and feature flag.
  - Path: `docs/agent-reasoning-engine.md`
  - Depends on: T019, T025, T027.
  - Verify: documentation matches implemented routes, configuration and actual approval policy.
- [ ] T029 Update architecture and README documentation to distinguish ECC catalogue profiles, profile instances, persistent agent identities and running executions.
  - Paths: `docs/architecture.md`, `README.md`
  - Depends on: T028.
  - Verify: no claim that 72 profiles are always-on or active processes.
- [x] T030 Update `package.json` check scripts only for confirmed new source modules and add focused test commands if consistent with repository conventions.
  - Path: `package.json`
  - Depends on: T005, T008, T010, T012, T014, T017, T019, T024.
  - Verify: `npm run check`.
- [x] T031 Run targeted tests and full regression suite; record exact outcomes and distinguish pre-existing failures from regressions.
  - Paths: all new/affected test files.
  - Depends on: T021, T025, T027, T030.
  - Verify: `npm test`, `npm run check`; no live provider calls.
- [ ] T032 Review migration rollback/forward-fix behavior, stop/disable procedure, audit retention and recovery from ambiguous provider outcomes.
  - Path: `docs/agent-reasoning-engine.md` and migration documentation/comments.
  - Depends on: T016, T027, T031.
  - Verify: rehearse on disposable database; settled usage/audit evidence remains intact.

CI evidence for commit `23fa875a60647dba365ca58e4c7ecd40c53926ea`: GitHub Actions runs [51613647740](https://github.com/offstep/chapeau-de-paille-/actions/runs/51613647740) and [51613637259](https://github.com/offstep/chapeau-de-paille-/actions/runs/51613637259) completed successfully; `npm run check` passed and `npm test` passed **163/163**.

## Human / Presidential approval gates — not ordinary engineering tasks

- [ ] G001 Presidential approval of the operational staffing/deployment path for an ECC profile instance, as required by Constitution Titles I, II and VIII. Engineering must not infer approval from task completion.
  - Depends on: implementation design and evidence being presented for review.
  - Evidence: explicit recorded approval through the existing governance process.
- [ ] G002 Explicit approval of numeric production ceilings and their authoritative configuration source (steps, duration, input/output tokens, per-execution and mission/agent cost).
  - Depends on: tested configuration and cost model.
  - Evidence: approved values recorded in configuration/governance documentation.
- [ ] G003 Explicit approval to configure live OpenAI integration, provider secret, model allowlist and budgets for a pilot.
  - Depends on: all automated tests green, verified pricing/usage settlement and G001–G002 where applicable.
  - Evidence: approved integration and budget configuration; no secrets committed to Git.
- [ ] G004 Separate explicit authorization for production migration and deployment.
  - Depends on: test-database migration rehearsal, rollback/disable runbook, security review and pilot evidence.
  - Evidence: recorded production change approval.

## Security follow-up — stacked after MCP runtime integration

- [x] T033 Poll the persisted stop flag at reasoning-loop boundaries so a separate API instance can stop future inference steps; keep local AbortController as best-effort in-process cancellation.
  - Paths: `src/repositories/agent-execution-repository.mjs`, `src/ai/agent-reasoning-engine.mjs`, `src/application/agent-execution-service.mjs`, `src/server.mjs`.
  - Verify: a durable stop request prevents the next inference dispatch; usage already incurred remains recorded.
- [x] T034 Persist an integration dispatch-request audit event before calling an external adapter; fail closed if the audit write fails.
  - Path: `src/integrations/tool-runtime.mjs`.
  - Verify: tests prove the adapter is not called when pre-dispatch audit persistence fails.
- [x] T035 Revalidate the mission-scoped approved ECC instance and stop flag immediately before an approved tool adapter dispatch.
  - Paths: `src/application/agent-execution-service.mjs`, `src/integrations/tool-runtime.mjs`.
  - Verify: inactive/revoked instance or stopped execution blocks adapter invocation.
- [x] T036 Treat byte-based input sizing as a conservative token upper-bound reservation with provider-framing headroom; keep provider-reported usage authoritative for persisted metrics and settlement.
  - Paths: `src/ai/token-estimate.mjs`, `src/ai/agent-reasoning-engine.mjs`, `src/ai/inference-gateway.mjs`.
  - Verify: preflight limits/cost use the upper bound; actual usage is still validated from the provider response.
- [ ] T037 Add PostgreSQL race tests for stop-vs-dispatch and approval-vs-revocation; unit tests alone do not prove cross-instance transactional ordering.
  - Paths: `src/repositories/agent-execution-repository.mjs`, `src/application/agent-execution-service.mjs`, `src/integrations/tool-runtime.mjs`, `test/agent-execution-races.integration.test.mjs`.
  - Depends on: T033–T035.
  - Implementation: the repository locks the execution, approved profile instance, mission, agent, profile-activation decision, tool-proposal approval decision, provider permission, per-tool grant and provider connection in one transaction. For MCP it then locks the reviewed tool binding before locking the catalogue tool, matching the approval service's lock order. All locks remain held until the adapter dispatch returns. Stop, profile/profile-approval revocation, provider permission/grant revocation, connection revocation, tool disablement, MCP trust revocation or tool-approval cancellation either commits first and blocks dispatch, or waits until a dispatch that acquired the locks first has finished. Lock acquisition is bounded to five seconds.
  - Verify: the isolated PostgreSQL integration test proves committed stop, profile pause, approval cancellation, provider permission/grant revocation, connection revocation, catalogue-tool disablement and MCP trust revocation prevent adapter invocation; it also proves concurrent stop, tool-approval revocation and grant revocation cannot commit while an already-authorized dispatch holds the corresponding row locks, and that later dispatch is refused after revocation.
  - Durable side-effect follow-up: migration `019_ecc_tool_dispatch_attempts.sql` commits a one-shot reservation before adapter entry. A retry is blocked while the outcome is reserved/unknown; a reservation is reusable only when the code proves the adapter was never entered. The stable dispatch key is forwarded to adapters and MCP `_meta`, but remote MCP idempotency is best-effort because servers may ignore it.
  - MCP network bound: DNS and all HTTP requests share one 15-second operation deadline rather than receiving a fresh timeout per request.
  - Status: implementation and PostgreSQL reservation tests are committed on this stacked PR branch; final CI verification is pending. Keep T037 unchecked until the new migration, reservation tests and full CI pass.

## Verification evidence recorded

- Baseline `main` commit `b894de9c43924fdd31c31ffb73b3e87093d4e5b7`: GitHub Actions CI completed successfully.
- Initial engine implementation commit `7acc16cb71fe0836bec67c6afac098ffc8404d55`: syntax check and test step completed successfully in GitHub Actions run [51605543734](https://github.com/offstep/chapeau-de-paille-/actions/runs/51605543734).
- Persistence repository and governed service tests passed in GitHub Actions run [51606728040](https://github.com/offstep/chapeau-de-paille-/actions/runs/51606728040); tasks T015, T017, T018 and T019 are complete.
- Migration 016 applied successfully and its tables/append-only trigger were verified in isolated test DB by [run 51607415818](https://github.com/offstep/chapeau-de-paille-/actions/runs/51607415818); T016 is complete.
- API routes, hostile-profile/attachment tests, server-side provider/budget enforcement, and credential redaction passed in [run 51608502932](https://github.com/offstep/chapeau-de-paille-/actions/runs/51608502932) and [run 51608509951](https://github.com/offstep/chapeau-de-paille-/actions/runs/51608509951).
- T020–T022, T027, T030 and T031 are complete. Tool execution/approval integration and full operational runbooks remain open.
- T005–T014 are marked complete based on source inspection, code committed to the implementation branch, and CI evidence above. No live provider call or database migration has been performed.

## Review result and completion definition

The task breakdown is internally reviewed against the current spec, plan and constitution. T001–T004 are complete as documentation reconciliation. The remaining tasks are a proposed implementation sequence, not evidence of implementation or test completion.

The feature is ready for a controlled test pilot only when all engineering tasks pass, the feature remains disabled by default, fake-provider tests demonstrate bounded and auditable execution, and required governance approvals are recorded. Production activation, live credentials, production migration and deployment remain separate authorized actions. Formal approval of the spec and plan is a prerequisite to starting T005 and implementation work.
