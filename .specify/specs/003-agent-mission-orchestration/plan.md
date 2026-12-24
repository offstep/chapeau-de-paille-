# Implementation plan — Autonomous organization and agent orchestration

## Architecture decision
Extend the existing Node.js API and Neon domain. Preserve current provider adapters, encrypted integration vault, integration permissions/grants, skill catalog, usage accounting, and command-center frontend. Do not introduce a parallel backend.

## Runtime architecture
1. **Organization model** — poles/organizational units have mandates, goals, budgets, operating hours/cadence, risk policy, director agent, and active state.
2. **Prime Minister orchestrator** — classifies incoming missions, selects a pole, handles cross-pole dependencies, tracks organization-wide priorities and reports.
3. **Pole director runtime** — decomposes work into bounded tasks and selects agent(s) based on skills, experience, workload, availability, and permissions.
4. **Agent runtime** — executes bounded model/tool steps using existing providers and grants; emits structured outputs, events, usage, blockers, and evidence.
5. **Proactive scheduler** — durable recurring jobs enqueue pole cycles. Each cycle inspects the mandate and recent state, creates a deduplicated initiative proposal, and may execute low-risk internal tasks within budgets. No in-memory timer.
6. **Persistence** — migrations for runs, work items, proactive cycles, mandates/goals, agent experience evidence, review outcomes, leases, idempotency, and audit events.
7. **Dashboard** — organization hierarchy, pole setup, agent roster and profiles, mandate editor, mission inbox, routing, autonomous activity feed, costs, approvals, pause/resume controls.

## Routing and staffing
- President creates a mission for the organization, optionally selecting a pole; individual agent selection is hidden from mission creation.
- Prime Minister chooses pole by mandate/capability fit, capacity, priority, budget and risk.
- Pole director decomposes and staffs work.
- Agent matching considers verified skill fit, experience, workload, availability and permissions.
- Store the routing and staffing rationale so decisions are explainable and auditable.

## Proactive autonomy
- Each pole receives standing objectives and a bounded recurring cadence.
- A durable scheduler enqueues a cycle; worker claims it with lease/heartbeat.
- Director reviews mandate and recent activity, proposes prioritized work, checks for duplicates, then assigns allowed internal tasks.
- The first release allows research, analysis, planning, internal reports, code/test work in approved repositories and other reversible internal tasks only when tools are explicitly granted.
- External communications, purchases, financial actions, account changes, public publishing and irreversible operations require separate approval.
- Enforce budgets, per-cycle step ceilings, rate limits, cooldowns, concurrency caps, timeouts, retries and global pause.

## Experience model
- Store experience evidence from completed tasks and independent quality/review signals.
- Compute XP/level from persisted outcomes; never accept agent self-reported XP.
- XP informs task matching and seniority only. It never adds permissions.
- Track quality, reliability, delivery, efficiency, and specialization separately to avoid a single misleading score.

## Delivery phases
- Phase A: audit current schema and code; finalize routing/state model; tests.
- Phase B: migration and durable work queue; Prime Minister mission routing and pole director staffing.
- Phase C: bounded single-agent execution using connected provider; structured output and usage.
- Phase D: proactive pole cycles with scheduler, deduplication, budget controls and emergency stop.
- Phase E: experience evidence and evaluation; dashboard hierarchy, autonomy feed, approvals and controls.
- Phase F: preview verification, explicit production migration approval, worker deployment and harmless end-to-end tests.

## Release gates
- All automated tests pass, including security and idempotency.
- No agent can self-grant tools or permissions.
- Worker schedule and internal secret are verified without exposing secret values.
- Production migration is applied only after explicit user approval.
- First production autonomous cycle is read-only/reversible and has strict budget and step ceilings.
