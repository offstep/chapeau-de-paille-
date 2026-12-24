# 003 — Autonomous organization and agent orchestration

## Status
Revised product specification. This supersedes the earlier manually assigned single-agent execution concept.

## Vision
Chapeau de Paille is an autonomous digital organization, not a task list. The President sets strategic direction and can submit missions. A Prime Minister (central orchestrator) routes work to organizational poles. Each pole has a director and a team of capable agents with defined roles, skills, experience, permissions, and operating mandates.

The organization must also perform useful, bounded work proactively when no human mission is pending. Agents should not wait idle for the President to assign every task. They continuously evaluate their mandates, propose initiatives, and execute authorized low-risk internal work.

## Organizational hierarchy
1. **President** — sets goals, strategy, budgets, risk tolerance, and reserved approvals.
2. **Prime Minister** — central orchestrator. Interprets strategic goals and missions, prioritizes, routes work to poles, resolves cross-pole dependencies, and reports to the President.
3. **Poles** — organizational units with a mandate, director, objectives, budgets, policies, and roster of agents.
4. **Pole director** — decomposes pole work, assigns tasks to suitable agents based on competency, experience, availability, workload, and permissions; reviews outputs and escalates decisions.
5. **Agents** — persistent role-based workers that perform tasks and proactive cycles within their pole's mandate.

A mission is addressed to the organization or a pole, not manually to an individual agent. The Prime Minister chooses the pole; the pole director chooses the appropriate agent(s). The UI must not require the President to pick an individual agent when creating a mission.

## Two work streams
### A. Commanded work
- The President submits an objective/mission and may specify a preferred pole, deadline, priority, budget, and constraints.
- The Prime Minister classifies the mission and routes it to the best-fit pole.
- The pole director decomposes the mission and selects agent(s).
- Agents execute, collaborate through bounded task handoffs, and return evidence/results.
- The director reviews and consolidates; the Prime Minister reports completion or escalates to the President.

### B. Proactive autonomous work
- Each pole has explicit standing objectives and a mandate.
- A scheduler/worker periodically wakes pole directors and agents to inspect their assigned domain and current state.
- Agents can identify opportunities, risks, unfinished work, research needs, and process improvements.
- They create proposals and internal tasks, prioritize them, and execute allowed low-risk work without waiting for a new user mission.
- The Prime Minister coordinates cross-pole initiatives and prevents duplicate/conflicting work.
- Proactive work must have budgets, rate limits, cooldowns, measurable outcomes, and stop conditions. It must not become an uncontrolled infinite loop or spend without limits.
- Every proactive initiative must record why it was started, which mandate/objective authorized it, its owner, budget, status, and outcome.

## Agent capability and experience
- Each agent has a role, capabilities, skills, seniority/experience level, availability, workload, performance history, and explicit permission set.
- Competency and experience are separate: skills describe what an agent can do; XP/experience is earned from evaluated real work.
- Experience metrics may include verified successful outcomes, quality reviews, reliability, deadline adherence, problem-solving, and efficiency/cost.
- XP must not be self-awarded by the agent. It is calculated from persisted outcomes and review signals.
- Seniority can influence task matching and responsibility, but never grants tools or sensitive permissions automatically.
- Pole directors allocate work using capability fit, experience, availability, workload, and policy constraints.

## Functional requirements
- FR-1: Persist mission runs and autonomous work cycles with unique idempotency keys, status, attempt count, lease/heartbeat, start/end timestamps, and safe result/error fields.
- FR-2: Mission creation does not require selecting an individual agent. It may optionally specify a target pole; otherwise the Prime Minister routes it.
- FR-3: The Prime Minister classifies, prioritizes, and routes each approved mission to a pole using its mandate, capabilities, capacity, and policies.
- FR-4: The pole director decomposes work and selects active agents using capability fit, experience, availability, workload, and permissions.
- FR-5: Add standing goals/mandates and proactive work cycles for poles. Autonomous work is generated from approved mandates and bounded objectives, not arbitrary self-directed actions.
- FR-6: Use durable scheduling/queue semantics for recurring autonomous cycles; do not rely on an in-memory timer in a serverless request.
- FR-7: Agents may propose initiatives and execute only permitted low-risk internal tasks. High-impact actions require explicit approval.
- FR-8: Load only accepted/active skills with recorded provenance/version. Proposed or untested skills are never used at runtime.
- FR-9: Skill instructions, mission text, and external content are untrusted data. They cannot grant tools, override policies, request secrets, or bypass approval.
- FR-10: Model calls use existing connected providers and encrypted secrets. No API keys in prompts, logs, browser payloads, or audit records.
- FR-11: Every tool call is checked against existing agent/provider/tool grants. Agents cannot call admin-only tool endpoints using a user's token.
- FR-12: Record run events, pole routing decisions, agent selection rationale, skill/provider usage, costs, and review outcomes with safe redaction.
- FR-13: Enforce per-agent, per-pole, per-mission and organization-wide budgets, max steps, max output, timeouts, concurrency limits, and retry ceilings.
- FR-14: External, irreversible, financial, account-changing, or public-facing actions require a separate human approval and are not performed autonomously in the first release.
- FR-15: Prevent duplicate runs, duplicate proactive initiatives, and conflicting work; retries must be safe.
- FR-16: Dashboard shows organizational hierarchy, pole mandates, agent capabilities/experience, commanded and proactive work, run status, progress, outcomes, and costs.
- FR-17: The President can pause a pole, agent, proactive cycle, or the whole autonomous organization; emergency stop must prevent new work and safely stop/cancel eligible active work.
- FR-18: Agents must be able to report blockers and request budget, access, or human decisions rather than bypassing constraints.

## Security and governance
- Least privilege; fail closed on unknown tools, agents, skills, poles, and permissions.
- Autonomous work is permitted only within explicit pole mandates, approved goals, and configured budgets.
- Prompt-injection resistance: mission text, scraped pages, search results, and skill content are untrusted data, not policy.
- Human approval gates for financial transfers, purchases, account changes, public posting, external messages, legal commitments, or irreversible operations.
- No secret appears in response payloads, logs, audit events, or persisted run traces.
- All routing, task assignment, execution, approvals, pauses, and state transitions are auditable.
- No claim of execution until a persisted run has completed successfully and its result is available.

## Out of scope for initial release
- Unbounded self-modification or self-replication.
- Autonomous financial transfers, purchases, account modifications, public posting, or sending external messages.
- Arbitrary shell/code execution and unrestricted browser/desktop use.
- Agent authority escalation based solely on XP.
- Unbounded recursive agent spawning.

## Acceptance criteria
- President can create a mission without selecting an individual agent.
- Prime Minister routes it to a suitable pole and records the routing rationale.
- Pole director assigns the work to one or more suitable active agents.
- A pole with a configured mandate can perform a scheduled proactive cycle without a human-created mission.
- Proactive cycles respect budgets, permissions, cooldowns, concurrency, and stop controls.
- XP/experience changes only from persisted and evaluated outcomes.
- Dashboard clearly distinguishes commanded missions from proactive initiatives.
- Unauthorized tools and unaccepted skills are denied.
- Duplicate starts and duplicate proactive cycles are prevented.
- Sensitive actions require human approval.
- Tests cover routing, agent matching, proactive scheduling, budget ceilings, emergency stop, permissions, idempotency, retries, timeout, and prompt-injection boundaries.
