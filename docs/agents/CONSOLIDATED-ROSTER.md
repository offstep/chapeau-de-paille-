# Consolidated agent roster — VoltAgent × ECC

Status: audit recommendation; not yet runtime-integrated or activated.
Sources:
- VoltAgent profiles: `.codex/agents/*.toml` on branch `install-awesome-codex-subagents` (14 profiles).
- ECC profiles: `agents/ecc/*.md` in `offstep/open-assistant-skills` (72 profiles).
- The comparison is based on role descriptions and profile instructions. It is a functional overlap review, not a benchmark of model quality or execution performance.

## Decision summary

- 14 VoltAgent profiles reviewed.
- 12 VoltAgent profiles remain represented in the final roster (including the canonical `postgres-pro`).
- 3 consolidation operations are recommended: two VoltAgent roles into ECC profiles, and ECC `database-reviewer` into VoltAgent `postgres-pro`.
- 72 ECC profiles remain the baseline reserve.
- Expected consolidated count: **83 distinct profiles** (72 + 14 - 3), before any future deeper deduplication.
- Keep original source files in their respective libraries. Consolidation means one canonical runtime profile with merged best practices, not destructive deletion of source material.

## Canonical decisions

| VoltAgent profile | ECC comparison | Decision | Canonical runtime profile / rationale |
|---|---|---|---|
| agent-organizer | planner | Keep VoltAgent | Distinct delegation and parallel work-allocation responsibility; planner focuses on planning the requested work. |
| ai-governance-auditor | security-reviewer; healthcare-reviewer (domain-specific) | Keep VoltAgent | Governance/accountability, deployment approval boundaries and incident ownership are not equivalent to vulnerability scanning. |
| codebase-orchestrator | architect; code-architect | Keep VoltAgent | Adds repository-wide change governance, risk-weighted scope, diff-first previews and approval gates. |
| debugger | build-error-resolver; silent-failure-hunter | Keep VoltAgent | Broad root-cause diagnosis across runtime, data/control flow and intermittent failures; ECC counterparts are narrower. |
| devops-engineer | homelab-architect; network-config-reviewer (partial) | Keep VoltAgent | CI/CD, release safety, deployment and environment drift are not covered end-to-end by those profiles. |
| eval-engineer | agent-evaluator; gan-evaluator (domain-specific) | Keep VoltAgent | Designs evaluation systems, datasets, rubrics and go/no-go thresholds; agent-evaluator scores completed outputs. Complementary. |
| frontend-developer | react-reviewer; vue-reviewer; a11y-architect | Keep VoltAgent | Builds and fixes interfaces; ECC profiles primarily review or specialize in accessibility/framework quality. |
| llm-architect | architect; rag-pipeline-reviewer; mle-reviewer | Keep VoltAgent | Dedicated LLM workflow architecture across context, prompts, tools, retrieval, fallbacks, evaluation and cost. |
| mcp-developer | No direct ECC equivalent identified | Keep VoltAgent | Dedicated MCP protocol/client/server integration specialist. |
| node-specialist | typescript-reviewer; fastapi-reviewer (not Node-specific) | Keep VoltAgent | Runtime-specific Node.js expertise: event loop, streams, backpressure, pooling and shutdown. |
| postgres-pro | database-reviewer | Merge into one PostgreSQL specialist | Use `postgres-pro` as canonical for PostgreSQL depth; import relevant query, schema, security and operational checks from ECC `database-reviewer`. Do not activate two agents for the same DBA lane. |
| reviewer | code-reviewer; commit-reviewer | Merge into ECC code-reviewer | Same core PR/code review mission. Preserve VoltAgent's explicit confidence threshold, risk ordering and finding-quality gates where stronger. |
| security-auditor | security-reviewer; network-config-reviewer | Merge into ECC security-reviewer | Same core security-audit mission. Preserve VoltAgent's cryptography, infrastructure exposure and supply-chain coverage where it adds depth. |
| test-automator | tdd-guide; pr-test-analyzer; e2e-runner | Keep VoltAgent | Owns test automation/harness implementation; ECC profiles provide TDD discipline, PR coverage analysis and E2E execution. Complementary. |

## Runtime roster by capability

### Coordination and governance
- `agent-organizer` — task decomposition, delegation boundaries, parallelization and dependency coordination.
- `ai-governance-auditor` — accountability, model/tool governance, escalation and deployment readiness.
- `codebase-orchestrator` — repository-wide change planning, risk scoring, diff-first proposals and approval gates.

### Engineering and operations
- `debugger` — root-cause analysis and reproducible failure isolation.
- `devops-engineer` — CI/CD, deployment, release and environment configuration.
- `frontend-developer` — UI implementation and frontend behavior.
- `mcp-developer` — MCP protocol and integration engineering.
- `node-specialist` — Node.js backend/runtime engineering.
- `postgres-pro` — canonical PostgreSQL specialist, with merged ECC database-reviewer practices.

### AI systems and quality
- `eval-engineer` — evaluation design for prompts, retrieval, tools and agent workflows.
- `llm-architect` — LLM system and orchestration architecture.
- `test-automator` — automated test suites, harnesses and regression coverage.

### Consolidated into ECC
- `reviewer` → `code-reviewer`
- `security-auditor` → `security-reviewer`
- `database-reviewer` → `postgres-pro`

## Important comparison notes

1. A shared subject area does not automatically mean a duplicate. For example, `frontend-developer` implements UI while `react-reviewer` reviews React changes; they should coexist.
2. `eval-engineer` designs evaluation methodology while `agent-evaluator` evaluates a particular agent output; they should coexist.
3. `test-automator` builds automation while `tdd-guide`, `pr-test-analyzer` and `e2e-runner` enforce or execute testing workflows; they should coexist.
4. `postgres-pro` and `database-reviewer` have substantial overlap. Consolidate into one canonical `postgres-pro` profile, retaining useful ECC checks without keeping a second active DBA agent.
5. `reviewer` and `security-auditor` are the two strongest functional duplicates. Keep the ECC profile IDs as canonical to avoid unnecessary identity churn in the 72-agent registry.

## Chapeau de Paille integration contract

All profiles remain standby until the orchestration layer explicitly assigns a mission.

Each canonical profile must eventually be normalized to:
- stable ID and display name;
- mission scope, exclusions and expected deliverables;
- capabilities and required tools;
- tool permissions granted by Chapeau's central authorization layer (never inferred from source frontmatter);
- input contract and structured output contract;
- risk classification and human-approval requirements;
- source repository, source path and pinned source revision;
- status: `standby`, `assigned`, `running`, `blocked`, or `completed`.

Activation policy:
- Prime Minister routes the mission to the relevant pole.
- The pole director selects and activates the needed specialist(s).
- Agents may not self-grant tools, permissions, budgets or approval authority.
- Sensitive or irreversible actions remain subject to the President's approval.
- On completion, an agent returns its report and goes back to standby.

## Not done by this document

- No agent has been granted runtime tools or permissions.
- No source profile has been deleted or overwritten.
- No database migration or production change has been made.
- No claim is made that these profiles are already executable in Chapeau de Paille.

## Validation required before runtime activation

- Validate each merged profile against its source files and preserve attribution.
- Confirm actual Chapeau pole ownership and director mapping.
- Convert tool requirements into explicit allowlists supported by the runtime.
- Add tests for authorization, standby/activation lifecycle, mission result schema, audit trail, budget reservation/settlement and return-to-standby.
