# Autonomy scheduler worker contract

This scheduler is a durable queue foundation, not an enabled autonomous agent runtime.

## Prerequisites

1. Apply migrations 011 and 012 in order, first on an isolated validation database.
2. Configure `AUTONOMY_WORKER_SECRET` on the API deployment with at least 32 random characters.
3. Keep every pole's autonomy disabled until a worker implementation has passed review.
4. Never put provider credentials in worker requests. Provider secrets remain in the encrypted integration vault.

## Internal API

All internal routes require the `x-autonomy-worker-secret` header and are unavailable when the server secret is missing.

- `POST /internal/autonomy/tick`: enqueue due cycles for enabled poles (maximum 10 per call).
- `POST /internal/autonomy/claim`: atomically claim one proactive cycle. JSON: `{"workerId":"worker-01","leaseSeconds":120}`.
- `POST /internal/autonomy/runs/:runId/heartbeat`: renew a worker-owned lease.
- `POST /internal/autonomy/runs/:runId/finish`: persist a worker-owned result or failure.

Claims use PostgreSQL row locks with `SKIP LOCKED`, lease expiry, attempt ceilings, and deterministic idempotency keys. A worker must heartbeat while processing and stop when heartbeat reports `stopRequested: true`. It may finish only a run whose lease it owns.

## President controls

- `GET /api/autonomy/status`: view global controls, pole cadence and queue counts.
- `POST /api/autonomy/control`: President-only. Set `{"globally_paused":true}` to pause new cycles and worker claims. Set `{"emergency_stopped":true}` to pause globally and activate the emergency stop. Resume after an emergency with both `{"emergency_stopped":false,"globally_paused":false}`.

## Director-led mission handoff

Commanded missions are now routed to the pole's active designated director. The Prime Minister does not select contributors at routing time; the director receives the first assigned work item and is responsible for deciding whether any teammates are needed. This is a handoff boundary only: no director reasoning worker or teammate work-item claim/lease runtime exists yet.

## Not yet implemented

This branch does not contain the agent reasoning/execution worker, initiative discovery, tool execution, recurring trigger infrastructure, or provider integration for proactive work. The queue endpoints alone do not make agents autonomous. Do not activate pole autonomy or deploy a recurring trigger until those pieces and the approval/budget gates have been reviewed and tested.


## Assigned work-item worker contract

The internal worker can claim a work item only for the specified active agent, and only when that item is assigned to that agent in the same active pole. This is an event/queue-driven activation boundary: agents do not receive their own recurring schedules. A central dispatcher may poll the queue, but an agent's reasoning should run only after an assignment exists.

- `POST /internal/work-items/claim`: JSON `{"workerId":"dispatcher-01","leaseSeconds":120}`. The dispatcher claims the next assigned item globally and receives the assigned agent profile with it; it does not poll each agent separately.
- `POST /internal/work-items/:workItemId/heartbeat`: renew the lease for the assigned agent and worker.
- `POST /internal/work-items/:workItemId/finish`: persist a result or failure and release the lease.
- `POST /internal/work-items/:workItemId/delegate`: director-only; create child assignments, then sleep the director until the team reports back.

Migration 013 adds the work-item lease and retry fields. Apply it only after migrations 011 and 012, first on an isolated validation database. The director can delegate up to 10 child work items to active agents in the same pole through `POST /internal/work-items/:workItemId/delegate`. Delegation releases the director's lease and places the parent item in review; when all child items finish, the parent is re-queued for the director to inspect their results. Agent reasoning, provider calls, budget reservation, and result-quality review are still missing.
