# Tasks — Autonomous organization and agent orchestration

## Discovery and design
- [ ] T001 Audit existing organizational_units, agents, missions, skills, integrations, usage, audit, budget tables and runtime APIs.
- [ ] T002 Define pole mandate, director, goal, budget, cadence, risk policy and lifecycle model.
- [ ] T003 Define Prime Minister routing rules and explainable pole selection.
- [ ] T004 Define pole director decomposition and agent matching rules (skills, XP, workload, availability, permissions).
- [ ] T005 Define commanded mission and proactive initiative state machines, idempotency, lease, retry, cancellation and emergency stop.
- [ ] T006 Define XP evidence and independent quality evaluation model.

## Persistence and core orchestration
- [ ] T007 Add migration for mandates/goals, work items, runs, proactive cycles, experience evidence and indexes.
- [ ] T008 Implement Prime Minister mission classifier/router with optional preferred pole and persisted rationale.
- [ ] T009 Implement pole director staffing and task decomposition; remove individual-agent selection from mission creation.
- [ ] T010 Implement durable queue/worker claim, lease heartbeat, retry and cancellation.
- [ ] T011 Implement bounded agent execution with existing provider adapters, vault, grants and tool registry.
- [ ] T012 Implement accepted-skill resolver with provenance/version checks.
- [ ] T013 Implement structured result, trace, blockers, usage and cost recording.

## Proactive autonomy
- [ ] T014 Implement durable scheduled pole cycles driven by mandates and goals.
- [ ] T015 Implement initiative discovery, deduplication, prioritization and low-risk internal task generation.
- [ ] T016 Enforce per-agent/pole/organization budgets, rate limits, step ceilings, cooldowns and concurrency caps.
- [ ] T017 Implement global, pole, agent and cycle pause/resume plus emergency stop.
- [ ] T018 Add human approval workflow for sensitive/external/irreversible actions.

## Experience and dashboard
- [ ] T019 Implement XP from persisted task outcomes and independent review signals; XP never grants permissions.
- [ ] T020 Update dashboard to create missions for organization/pole, not individual agents.
- [ ] T021 Add organization/pole hierarchy, mandate editor, director and agent roster.
- [ ] T022 Add autonomous activity feed, routing/staffing rationale, progress, outputs, costs and blockers.
- [ ] T023 Add approvals, budgets, pause/resume and emergency-stop controls.

## Verification and release
- [ ] T024 Add tests for routing, staffing, proactive cycles, deduplication, permissions, budget ceilings, emergency stop, timeout and prompt injection.
- [ ] T025 Deploy preview and verify non-destructive end-to-end flows.
- [ ] T026 Request explicit approval before production migration and worker activation.
- [ ] T027 Run a harmless read-only production mission and one bounded proactive cycle; verify persisted outcomes and usage.
