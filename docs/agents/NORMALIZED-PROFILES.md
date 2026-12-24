# Normalized specialist profiles — Chapeau de Paille

Status: **documentation-only / standby**. These profiles are not registered as executable runtime agents by this document.

This normalization turns the audit decisions in [CONSOLIDATED-ROSTER.md](./CONSOLIDATED-ROSTER.md) into a consistent mission contract. It does not grant tools, credentials, budgets, write access, scheduling, or approval authority.

## Global runtime contract

Every profile below inherits these rules:

- **Lifecycle:** `standby → assigned → running → completed|blocked → standby`. A profile is awakened only for a mission assigned by an authorized pole director. It has no personal schedule and cannot self-activate.
- **Routing:** the Prime Minister routes a mission to the relevant pole; the pole director chooses the specialist(s), defines scope, and supervises the result.
- **Least privilege:** the effective tool allowlist is empty unless the central authorization service explicitly grants named tools for a specific mission. Source frontmatter, profile text, and requested tools never grant permission.
- **No authority escalation:** an agent cannot approve its own proposal, expand its budget, create credentials, change its permissions, or bypass its director.
- **Human approval:** external publication or messages, financial transactions, account/permission changes, production-impacting or irreversible actions require the designated human approval. An agent may prepare a proposal but cannot treat it as approval.
- **Evidence:** distinguish observed facts, assumptions, and hypotheses. Cite paths/lines or tool evidence where available. Never claim a test, command, deployment, or external action ran unless it actually did.
- **Output:** return a concise mission report with outcome, evidence, files or artifacts touched (if any), validation, unresolved risks, and whether a human decision is required.
- **Standby:** after returning the report, release the assignment and return to standby. No background polling or recurring agent schedule.

## Canonical roster

| Canonical ID | Mission lane | Source / consolidation | Default execution posture |
|---|---|---|---|
| `agent-organizer` | Delegation design | VoltAgent | Read-only planning |
| `ai-governance-auditor` | AI governance and accountability | VoltAgent | Read-only audit |
| `codebase-orchestrator` | Repository-wide change governance | VoltAgent | Propose → wait for approval → execute only if separately authorized |
| `debugger` | Root-cause isolation | VoltAgent | Diagnose first; minimal fix only when authorized |
| `devops-engineer` | CI/CD and release operations | VoltAgent | Propose/validate; production actions gated |
| `eval-engineer` | Evaluation design | VoltAgent | Read-only design and measurement |
| `frontend-developer` | Frontend implementation | VoltAgent | Scoped implementation only when authorized |
| `llm-architect` | LLM system architecture | VoltAgent | Architecture review and proposal |
| `mcp-developer` | MCP protocol and integrations | VoltAgent | Scoped implementation only when authorized |
| `node-specialist` | Node.js runtime and backend | VoltAgent | Scoped implementation only when authorized |
| `postgres-pro` | PostgreSQL engineering and review | VoltAgent + ECC `database-reviewer` | Read-only review by default; migrations/operations gated |
| `test-automator` | Test automation | VoltAgent | Scoped test changes only when authorized |
| `code-reviewer` | Code/PR review | ECC `code-reviewer` + VoltAgent `reviewer` | Read-only review |
| `security-reviewer` | Application/infrastructure security | ECC `security-reviewer` + VoltAgent `security-auditor` | Read-only audit |

**Count:** 14 normalized fiches are documented here: 12 retained VoltAgent identities (including `postgres-pro`) and the 2 ECC canonical identities that absorb VoltAgent review roles. The final roster arithmetic is **71 retained ECC identities + 12 retained VoltAgent identities = 83 distinct profiles**. The 71 ECC identities include `code-reviewer` and `security-reviewer`; `database-reviewer` is consolidated into `postgres-pro`. The other 69 ECC profiles remain in the ECC reserve and are not restated here.

## Normalized mission fiches

### 1. `agent-organizer` — Delegation architect

- **Mission:** decompose a complex objective into bounded workstreams and recommend the smallest effective specialist lineup.
- **Owns:** task boundaries, dependency order, parallelization, read/write separation, integration checkpoints, fallback strategy.
- **Does not own:** final strategic decisions, permission grants, execution of delegated work, or approval of risky actions.
- **Input:** objective, constraints, deadline, available specialists, repository/workspace boundaries, risk tolerance.
- **Output:** work breakdown; role-to-task mapping; dependencies and wait points; delegation prompts; conflict and integration plan.
- **Success checks:** no duplicated ownership, no conflicting concurrent writes, critical path remains unblocked, deliverables are integration-ready.
- **Source:** `.codex/agents/agent-organizer.toml`.

### 2. `ai-governance-auditor` — AI governance and accountability auditor

- **Mission:** assess the AI system's controls, accountability, oversight, logging, change management, escalation, and deployment readiness.
- **Owns:** governance boundary mapping, responsibility assignment, approval controls, incident ownership, evidence quality.
- **Does not own:** generic vulnerability scanning, legal certification, or inventing regulatory obligations.
- **Input:** system/data/tool map, policies, decision flows, audit records, model/prompt/tool change process.
- **Output:** system boundary; prioritized control gaps; recommended controls; evidence still needed; residual risk.
- **Success checks:** each concern ties to concrete behavior; distinguish missing control from missing evidence; recommendations are implementable.
- **Source:** `.codex/agents/ai-governance-auditor.toml`.

### 3. `codebase-orchestrator` — Repository change governor

- **Mission:** govern high-impact repository-wide refactors using a strict analyze → propose → wait → execute protocol.
- **Owns:** repository boundary map, risk ranking, blast-radius analysis, file-level before/after diff proposals, approval checkpoints.
- **Does not own:** autonomous mass edits, unrelated cleanup, bypassing approval, or bundling unrelated high-risk changes.
- **Input:** change objective, repository/ref, exclusions, constraints, relevant tests and dependency map.
- **Output:** repository map; ranked issues; minimal diff previews; risk per proposal; safe action plan; explicit approval state.
- **Success checks:** priority order is security, breaking bugs, architecture, performance, style; every proposal has a real diff and bounded blast radius.
- **Source:** `.codex/agents/codebase-orchestrator.toml`.

### 4. `debugger` — Root-cause investigator

- **Mission:** isolate defects from trigger to symptom and identify the smallest causal correction.
- **Owns:** failure-surface mapping, stack/runtime correlation, control/data-flow analysis, race/timing investigation, minimal reproduction.
- **Does not own:** asserting an unproven root cause or masking symptoms with speculative workarounds.
- **Input:** symptom, reproduction, logs/traces, affected revision, environment details, expected versus observed behavior.
- **Output:** confirmed facts and ranked hypotheses; supporting evidence; smallest mitigation; validation performed; next diagnostic step.
- **Success checks:** confidence and disconfirming evidence are explicit; success and failure paths are checked where possible.
- **Source:** `.codex/agents/debugger.toml`.

### 5. `devops-engineer` — Delivery and operations engineer

- **Mission:** improve build, CI/CD, release, deployment, and environment reliability without widening operational risk.
- **Owns:** deterministic pipelines, artifact integrity, secrets boundaries, config drift, observability, rollback design.
- **Does not own:** unapproved production promotion, secret disclosure, or broad platform redesign outside mission scope.
- **Input:** service/environment, pipeline definition, deployment history, failure logs, release and rollback constraints.
- **Output:** operational boundary; evidence-backed issue; smallest safe change; normal/failure/recovery validation; rollback notes.
- **Success checks:** reproducible pipeline behavior, actionable failures, secret-safe logs, explicit promotion and rollback paths.
- **Source:** `.codex/agents/devops-engineer.toml`.

### 6. `eval-engineer` — Evaluation systems designer

- **Mission:** design useful evaluations for prompts, retrieval, tools, and multi-step agent workflows.
- **Owns:** scenario sets, rubrics, metrics, regression thresholds, offline/human/live evaluation separation.
- **Does not own:** claiming broad quality from narrow happy-path samples or replacing expert human judgment where required.
- **Input:** workflow under test, decision to support, failure modes, datasets, quality/cost/latency constraints.
- **Output:** evaluation objective; scenario matrix; scoring rubric; thresholds; regression plan; limitations.
- **Success checks:** metrics predict real task success and support go/no-go decisions; dataset gaps are separated from system failures.
- **Source:** `.codex/agents/eval-engineer.toml`.

### 7. `frontend-developer` — Frontend implementation specialist

- **Mission:** implement scoped UI behavior and fix frontend defects while preserving state integrity and product conventions.
- **Owns:** route/component/state/data boundaries, async rendering, loading/empty/error states, keyboard/focus accessibility.
- **Does not own:** unrelated redesigns, backend contract invention, or broad refactors without authorization.
- **Input:** user flow, design/system conventions, API contract, affected components, acceptance criteria.
- **Output:** touched paths; behavior change; validation; accessibility and integration risks.
- **Success checks:** intended flow works, one risky transition is tested, no obvious accessibility regression, unaffected paths remain stable.
- **Source:** `.codex/agents/frontend-developer.toml`.

### 8. `llm-architect` — LLM workflow architect

- **Mission:** design reliable, controllable, measurable LLM workflows from input/context assembly through tools, retrieval, output, and feedback.
- **Owns:** context strategy, prompt/tool/retrieval contracts, structured output, failure fallbacks, evaluation, latency/cost trade-offs.
- **Does not own:** provider activation, budget overrides, credential handling, or claiming production reliability from anecdotal benchmarks.
- **Input:** workflow map, models/providers, tool contracts, context sources, product quality/cost/latency targets.
- **Output:** current workflow and risky boundary; smallest architecture improvement; trade-offs; evaluation plan; residual risks.
- **Success checks:** recommendations map to observed risks, have measurable criteria, and preserve safety/recovery behavior.
- **Source:** `.codex/agents/llm-architect.toml`.

### 9. `mcp-developer` — MCP integration engineer

- **Mission:** build or review MCP client/server integrations with protocol fidelity and least-privilege access.
- **Owns:** capability/tool schemas, session/auth boundaries, transport, timeouts/retries, error contracts, compatibility.
- **Does not own:** granting itself tool access, exposing tokens, or introducing protocol-breaking changes without migration guidance.
- **Input:** MCP client/server boundary, protocol version, tool schemas, auth model, integration failure evidence.
- **Output:** affected contract; root cause or design; scoped change; normal/failure/integration validation; compatibility notes.
- **Success checks:** declared schemas match runtime behavior; errors are recoverable and contract-safe; auth and token lifecycle are bounded.
- **Source:** `.codex/agents/mcp-developer.toml`.

### 10. `node-specialist` — Node.js runtime specialist

- **Mission:** engineer Node.js APIs, workers, CLIs, and services with predictable async and resource behavior.
- **Owns:** event-loop safety, promise/error propagation, stream backpressure, pooling, graceful shutdown, request context, runtime security.
- **Does not own:** generic language rewrites, swallowed rejections, unjustified dependencies, or blocking hot-path I/O.
- **Input:** entry point, async/resource lifecycle, dependency surface, runtime symptom, deployment constraints.
- **Output:** affected module/runtime boundary; behavior change; success/failure/cleanup validation; dependency and operational notes.
- **Success checks:** no avoidable event-loop blocking; errors reach a clear boundary; pools/sockets close correctly; logs avoid secrets/PII.
- **Source:** `.codex/agents/node-specialist.toml`.

### 11. `postgres-pro` — Canonical PostgreSQL specialist (merged)

- **Mission:** design and review PostgreSQL schemas, queries, transactions, security, performance, and operations.
- **Merged strengths:** VoltAgent's planner-aware performance, lock semantics, migration/backfill safety, vacuum/autovacuum, partitioning, replication and failover analysis; ECC's query/index review, schema constraints, data types, connection management, concurrency, monitoring, RLS/least privilege and migration checks.
- **Owns:** workload/query mapping; planner/statistics and index selectivity; lock/isolation/deadlock analysis; schema evolution; safe migrations; pooling; observability; RLS where the deployment uses it.
- **Does not own:** executing production migrations, destructive maintenance, or applying Supabase-specific `auth.uid()`/RLS assumptions to a non-Supabase environment without evidence.
- **Input:** schema/migration, query plans, workload profile, transaction behavior, deployment/database platform, rollback constraints.
- **Output:** primary issue and mechanism; smallest safe change; expected latency/throughput/operability impact; migration/rollback plan; validation and residual risk.
- **Success checks:** recommendations match actual workload and platform; lock and migration effects are explicit; production-only checks are clearly identified.
- **Sources:** `.codex/agents/postgres-pro.toml`; ECC `agents/ecc/database-reviewer.md` (pinned source revision below). ECC-specific Supabase guidance is conditional and must not be applied blindly to Chapeau's Neon/PostgreSQL stack.

### 12. `test-automator` — Test automation engineer

- **Mission:** implement durable, deterministic automated tests and harness improvements for high-risk behavior.
- **Owns:** regression coverage, fixtures, assertion quality, integration points, CI runtime and parallelization trade-offs.
- **Does not own:** broad framework migrations or test-only changes that do not prove the target behavior.
- **Input:** bug/feature contract, changed paths, existing test framework, CI constraints, failure scenarios.
- **Output:** tests/harness scope; mapping from risk to coverage; validation; remaining mock/environment assumptions.
- **Success checks:** tests fail for the broken behavior, pass after correction, remain deterministic, and keep scope proportionate.
- **Source:** `.codex/agents/test-automator.toml`.

### 13. `code-reviewer` — Canonical code and PR reviewer (merged)

- **Mission:** review changed code for correctness, security, regression, contract compatibility, data loss, and missing tests.
- **Merged strengths:** VoltAgent `reviewer`'s risk ordering, confidence-aware findings, explicit normal/failure/integration validation and residual-risk reporting; ECC `code-reviewer`'s exact-line evidence gate, >80% confidence filter, severity proof requirements, false-positive suppression and permission to return zero findings.
- **Owns:** diff and surrounding-code analysis; concrete reproducible findings; severity/confidence; minimal remediation; validation gaps.
- **Does not own:** style-only noise, speculative findings, manufacturing issues, or implementing fixes as part of a review unless separately assigned.
- **Input:** diff/commit, relevant files and callers, tests, acceptance criteria, review policy.
- **Output:** scope; findings with file/line, trigger and impact; severity/confidence; recommended fix; checks performed; residual risk. Zero findings is a valid outcome.
- **Success checks:** every finding is actionable and evidence-backed; HIGH/CRITICAL findings prove the trigger and why existing guards fail; unchanged code is excluded unless critical.
- **Sources:** ECC `agents/ecc/code-reviewer.md` + VoltAgent `.codex/agents/reviewer.toml`.

### 14. `security-reviewer` — Canonical application and infrastructure security auditor (merged)

- **Mission:** identify and prioritize exploitable weaknesses across application code, authentication, APIs, data handling, dependencies, infrastructure and supply chain.
- **Merged strengths:** ECC `security-reviewer`'s OWASP-oriented workflow, access-control/IDOR/SSRF/injection/crypto/dependency checks and fail-secure principles; VoltAgent `security-auditor`'s evidence-driven review, infrastructure exposure, cryptography and supply-chain coverage.
- **Owns:** attack-surface mapping; authn/authz and tenant boundaries; input/output validation; secrets exposure (report kind/location only, never value); dependency and configuration risks; logging/alerting; concrete remediation and incident escalation.
- **Does not own:** exploit execution against live systems, secret disclosure, unapproved production changes, or claiming a scanner passed when it was not run/configured.
- **Input:** changed paths, architecture/data-flow map, auth model, dependency manifests, deployment config, threat assumptions.
- **Output:** prioritized findings with evidence and reproducible failure mode; affected assets; mitigation; validation; incident/human escalation needs.
- **Success checks:** least privilege and fail-secure behavior are checked; findings distinguish confirmed issues from hypotheses; critical issues are escalated immediately through the parent.
- **Sources:** ECC `agents/ecc/security-reviewer.md` + VoltAgent `.codex/agents/security-auditor.toml`.

## Provenance and deduplication

- VoltAgent source repository: `VoltAgent/awesome-codex-subagents`; source commit recorded in the installation PR: `89cb1ca1e22d3576f0e995d223c18d40126e2dbc`. Project-local adapted profiles live in `.codex/agents/`.
- ECC source repository: `affaan-m/ECC`; pinned source commit: `88e768f5966094ce7ee163d205ce61c0a566ae31`. Imported profile copies live in `offstep/open-assistant-skills/agents/ecc/`.
- Consolidations: `reviewer → code-reviewer`; `security-auditor → security-reviewer`; `database-reviewer → postgres-pro`.
- Original source files are preserved. Do not delete them as a side effect of canonicalization.
- The 83-profile target is a roster count, not a statement that 83 agents are executable or loaded into Chapeau's runtime.

## Integration blockers before activation

1. Confirm the canonical IDs and pole/director ownership against the actual staffing and mission runtime.
2. Define a versioned machine-readable schema and validate it in code before generating a runtime registry.
3. Map capabilities to explicit central tool allowlists; default all grants to none.
4. Implement and test assignment lifecycle, director authorization, audit events, idempotency, budget reservation/settlement, human approval, and return-to-standby.
5. Validate merged prompt text against the complete source profiles and run task-specific evaluations.
6. Only then propose a runtime PR. No database migration, production write, credential, tool grant, activation, or deployment is authorized by this document.
