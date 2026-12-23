# Feature Specification: Command Center & Workspace

**Feature branch:** `feat/command-center-workspace`
**Status:** Draft for implementation
**Method:** Spec Kit (specify → plan → tasks → implement → verify)

## 1. Problem and outcome

The dashboard currently exposes several operational sections, but it does not yet provide a coherent command center. The operator needs to understand what agents are doing now and create/manage the organizational building blocks that give agents work.

The feature delivers:
1. A live-feeling operations screen showing agent activity, current state, mission assignment, last activity, and errors.
2. First-class workspaces to create and manage projects.
3. First-class organizational poles (pôles) to group projects and agents.
4. First-class missions with ownership, project/pole context, priority, status, deadlines, and progress.
5. First-class agents with role, skills, status, and assignment.
6. A lower-latency dashboard/API path without weakening auth or auditability.

## 2. Actors and governance

- President: retains reserved approvals and final authority.
- Prime Minister: coordinates operations within delegated permissions.
- General Staff: prepares agent capabilities and staffing proposals.
- Agent: executes only authorized work and tools.
- Dashboard user: can view according to role and mutate only where server-side policy permits.

The UI must never grant authority. All writes are authorized server-side. Creating a record is not equivalent to approving or deploying an agent. Agent execution must remain disabled until an explicit authorized lifecycle transition exists.

## 3. Functional requirements

### FR-001 — Operations monitoring
The dashboard MUST provide an operations view with:
- agents grouped by state (working, idle, waiting approval, blocked, failed, offline/unknown);
- current mission and project/pole context when available;
- last heartbeat/activity timestamp and elapsed time;
- latest meaningful event, error or blocked reason;
- filters by agent, status, project, pole and mission;
- a clear stale-data indicator and manual refresh.

The initial implementation may use bounded polling (default 5–10 seconds while the page is visible) if the current hosting/runtime does not support reliable push. Polling MUST pause when the tab is hidden and MUST avoid overlapping requests. The UI MUST distinguish “no activity recorded” from “agent idle”.

### FR-002 — Projects
Authorized users MUST be able to list, create, view and update projects. Project fields: name, summary/description, status, owner, optional pole, timestamps. Deletion is out of scope; archive is preferred.

### FR-003 — Poles
Authorized users MUST be able to list, create, view and update poles. Fields: name, description, status, parent organizational unit if applicable. Poles are organizational groupings, not extra AI agents.

### FR-004 — Missions
Authorized users MUST be able to create and update missions with title, objective, project, pole, assigned agents, priority, status, due date and progress. A mission must not start an external or billable action merely because it was created. Execution/dispatch is a separate authorized action.

### FR-005 — Agents
Authorized users MUST be able to create and update agent profiles with name, description, role/specialty, status, skills, pole/project association and metadata. Creating an agent creates a profile only; it does not deploy or run an agent.

### FR-006 — Unified navigation and forms
Projects, poles, missions and agents MUST have dedicated dashboard destinations, accessible from desktop and mobile. Forms MUST validate required fields and show server errors without losing entered data.

### FR-007 — Activity data
The activity feed MUST use existing audit/events data where possible. New activity events MUST be recorded for important create/update/status/assignment actions. Never expose secrets, prompts, raw provider output or sensitive auth identifiers in activity summaries.

### FR-008 — Performance
The implementation MUST:
- avoid N+1 database access and duplicate client requests;
- fetch related dashboard data in bounded parallel queries;
- paginate or cap event/activity lists;
- add indexes only for demonstrated access patterns and include them in migrations;
- use a small, bounded cache only for safe read-only aggregates where freshness requirements allow;
- use pooled Neon connections for request traffic;
- avoid loading heavy page code until needed;
- return compact response shapes and support conditional/efficient refresh;
- preserve authorization and tenant/user boundaries.

Performance acceptance targets under a warm backend and representative data:
- p95 read API latency ≤ 300 ms for core list/overview endpoints;
- p95 UI interaction-to-feedback ≤ 100 ms;
- operations view refresh does not issue overlapping requests and stops polling when hidden.
Targets are measured, not assumed. Cold-start latency is reported separately.

## 4. Non-functional requirements

- Preserve Node.js ES modules and existing React/TypeScript dashboard stack.
- Neon PostgreSQL remains the source of truth.
- Keep migrations versioned and backward compatible.
- Enforce validation, authorization and audit logging in the API.
- No secret values in client bundles, logs, activity feeds or committed files.
- Mobile responsive and accessible keyboard/form controls.
- No destructive deletion of projects, poles, missions or agents in this phase.

## 5. Out of scope

- Autonomous agent execution/orchestration loop.
- Agent deployment, provisioning or external provider calls.
- Billing, budget transfer, or spending approval flows.
- Real-time WebSocket infrastructure.
- Destructive deletion.
- Skill library integration (separate feature).

## 6. Acceptance criteria

- AC-001: Operator can see agent states and recent activity with timestamps and stale-data messaging.
- AC-002: Authorized operator can create and edit projects and poles.
- AC-003: Authorized operator can create and edit missions with project/pole and agent assignments.
- AC-004: Authorized operator can create and edit agent profiles without starting execution.
- AC-005: Unauthorized roles receive 403 for every protected write.
- AC-006: Every successful mutation creates an audit event.
- AC-007: Lists are bounded/paginated and avoid N+1 access.
- AC-008: Polling pauses on hidden tabs and cannot overlap.
- AC-009: Tests cover validation, authorization, repository/API behavior and UI contracts.
- AC-010: Performance measurements are captured before/after; no latency claim without evidence.

## 7. Open design decisions

- Confirm existing schemas and authorization action names before defining migrations/routes.
- Prefer reusing `organizational_units` for poles if its existing model supports it; otherwise add a minimal `poles` table.
- Confirm whether a `projects` table exists before adding it.
- Confirm event source and agent status fields before defining monitoring projections.
- Use existing status enums/constraints where possible; do not invent incompatible values.
