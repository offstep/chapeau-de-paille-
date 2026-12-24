# Autonomy scheduler worker contract

This scheduler is a durable queue foundation, not an enabled autonomous agent runtime.

## Prerequisites

1. Apply migrations 011–015 in order, first on an isolated validation database. Migration 015 adds the nullable `agents.profile_id` binding; do not apply any migration to production without separate approval.
2. Configure `AUTONOMY_WORKER_SECRET` on the API deployment with at least 32 random characters.
3. Keep every pole's autonomy disabled until a worker implementation has passed review.
4. Never put provider credentials in worker requests. Provider secrets remain in the encrypted integration vault.

## Internal API

All internal routes require the `x-autonomy-worker-secret` header and are unavailable when the server secret is missing.

- `POST /internal/autonomy/tick`: enqueue due cycles for enabled poles (maximum 10 per call).
- `POST /internal/autonomy/tick`: enqueue a proactive run **and** its director work item in the shared work queue.
- `POST /internal/work-items/claim`: the single dispatcher claims either a commanded-mission task or a proactive director task. The legacy `/internal/autonomy/claim` endpoint only sees old proactive runs that have no work item, preventing two workers from claiming the same run.
- `/internal/work-items/:workItemId/heartbeat`, `/finish` and `/delegate`: the same lease, completion and delegation lifecycle is used for both kinds of work.

Claims use PostgreSQL row locks with `SKIP LOCKED`, lease expiry, attempt ceilings, and deterministic idempotency keys. A worker must heartbeat while processing and stop when heartbeat reports `stopRequested: true`. It may finish only a run whose lease it owns.

## President controls

- `GET /api/autonomy/status`: view global controls, pole cadence and queue counts.
- `POST /api/autonomy/control`: President-only. Set `{"globally_paused":true}` to pause new cycles and worker claims. Set `{"emergency_stopped":true}` to pause globally and activate the emergency stop. Resume after an emergency with both `{"emergency_stopped":false,"globally_paused":false}`.

## Director-led mission handoff

Commanded missions are routed to the pole's active designated director. The Prime Minister does not select contributors at routing time. The director receives the first work item, can delegate child work to selected teammates, and is reactivated when those teammates finish. The actual reasoning/execution worker that makes the director's decisions is still not implemented.

## Not yet implemented

This branch now places scheduled proactive cycles into the same assigned-work queue as commanded missions. It still does not contain the model-driven agent reasoning/execution worker, initiative discovery, tool execution, recurring trigger infrastructure, or provider integration for proactive work. The queue endpoints alone do not make agents autonomous. Do not activate pole autonomy or deploy a recurring trigger until those pieces and the approval/budget gates have been reviewed and tested.


## Assigned work-item worker contract

A single internal dispatcher claims the next work item globally and receives the assigned active agent profile. This is an event/queue-driven activation boundary: agents do not receive their own recurring schedules. The dispatcher wakes an agent only after a director has created an assignment.

- `POST /internal/work-items/claim`: JSON `{"workerId":"dispatcher-01","leaseSeconds":120}`. The dispatcher claims the next assigned item globally and receives the assigned agent profile with it; it does not poll each agent separately. Both commanded missions and scheduled proactive cycles enter this queue.
- `POST /internal/work-items/:workItemId/heartbeat`: renew the lease for the assigned agent and worker.
- `POST /internal/work-items/:workItemId/finish`: persist a result or failure and release the lease.
- `POST /internal/work-items/:workItemId/delegate`: director-only; create child assignments, then sleep the director until the team reports back.

Migration 013 adds the work-item lease and retry fields. Apply it only after migrations 011 and 012, first on an isolated validation database. The director can delegate up to 10 child work items to active agents in the same pole through `POST /internal/work-items/:workItemId/delegate`. Delegation releases the director's lease and places the parent item in review; when all child items finish, the parent is re-queued for the director to inspect their results. Agent reasoning, provider calls, budget reservation, and result-quality review are still missing.


## Canonical agent profile registry

- Canonical roster: `config/agent-registry.json` (83 unique profiles: 71 ECC + 12 retained VoltAgent profiles after the three documented consolidations).
- Runtime lookup: `src/domain/agent-registry.mjs`. Authenticated `GET /api/agent-profiles` returns the catalog for dashboard pickers; unknown profile IDs are rejected by the agent create/update API.
- Agent records bind through nullable `agents.profile_id`. `POST /api/agents` accepts `profile_id`; `PUT /api/agents/:id` can set or clear it explicitly. Existing records are deliberately not auto-mapped; an authorized operator must set a canonical `profile_id` explicitly. Legacy updates that omit the field preserve the existing binding.
- Creating or updating an agent with `status: "active"` requires a valid `profile_id`. Planned/training records may remain unbound.
- Prime Minister routing accepts only poles with an active, registered director. Director delegation accepts only active, registered agents in the same pole. The dispatcher claims only registered profiles and returns the resolved profile metadata with the assigned agent.
- Profile catalog entries are standby/disabled by default. Binding a profile does not grant tools, credentials, budgets, or additional permissions; existing agent `permissions` remain the only operational grants and must be controlled centrally.
- This is profile identity and mission dispatch integration, **not** the model-driven agent reasoning/execution worker. No provider call is made by this change.
