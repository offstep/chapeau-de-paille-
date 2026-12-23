# Implementation plan — Agent mission orchestration

## Architecture decision
Extend the existing Node.js API and Neon-backed domain. Do not introduce a second agent backend or replace the current integration registry. Use a database-backed run queue and bounded worker execution so Vercel's request lifecycle is not mistaken for a durable agent session.

## Components
1. **Persistence**
   - Add migration for mission runs, execution events/steps, idempotency, lease expiry, and indexes.
   - Keep run results concise and redact secrets.
2. **Agent runtime**
   - Add a mission-runner service with a bounded state machine.
   - Resolve assigned active agent, accepted skills, model connection, and permitted tools.
   - Build a constrained prompt from mission objective/instructions and skill guidance.
   - Run a bounded model/tool loop; allow only existing registered adapters and per-agent grants.
   - Record usage and trace events.
3. **API**
   - Add explicit run-start, run-status, run-cancel, and worker-claim/heartbeat/complete routes.
   - Protect start/cancel with workspace permissions; protect worker routes with a dedicated server secret.
   - Add idempotency and strict payload validation.
4. **Worker delivery**
   - Use a durable Neon queue with lease-based claiming and bounded retries.
   - Configure a Vercel Cron/worker trigger only after implementation and environment-secret requirements are verified.
5. **Dashboard**
   - Add a Run action for eligible approved missions.
   - Show queued/running/failed/completed status, progress, timestamps, and result summary.
   - Keep profile creation distinct from agent execution.
6. **Skills**
   - Read accepted skill metadata and provenance from the Open Assistant Skills source.
   - Do not automatically activate the 181 proposed e-commerce skills.
   - Store/import only validated skill versions and record the source commit/hash.

## Delivery order
- Phase A: schema, domain state machine, security tests, and API contracts.
- Phase B: single-agent bounded text execution using a connected provider.
- Phase C: granted tool execution (search/scrape) and skill loading.
- Phase D: dashboard controls and run trace.
- Phase E: deploy worker trigger, verify production configuration, then run a harmless test mission.

## Release gates
- All unit/integration tests pass.
- Migration is reviewed and applied only after the user approves production database changes.
- Worker secret and provider connections are verified without revealing values.
- Production run test uses a harmless read-only research mission.
