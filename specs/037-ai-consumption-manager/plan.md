# Implementation Plan: AI consumption management assistant

**Branch**: `feat/037-ai-consumption-manager`  
**Spec**: [spec.md](./spec.md)

## Summary

Architecture-first delivery. Before changing runtime behavior, define and validate the complete target architecture, contracts, dependencies and module lifecycle in `docs/MASTER-ARCHITECTURE-AND-EVOLUTION.md`. All future capabilities remain draft until their design and implementation step is authorized. After the blueprint is complete, remove monetary ceilings while preserving accounting, then build evidence-based anomaly detection and targeted pause/resume through the existing mission execution architecture. Reuse existing services; do not create a parallel governance service or worker without evidence.

## Technical context

- Runtime / language: Node.js ES modules.
- HTTP layer: `src/server.mjs`.
- AI accounting: `src/ai/usage-governor.mjs`, `src/ai/budget-admin.mjs`, migrations 012 and 021.
- Mission execution: `src/application/mission-worker-service.mjs`.
- Dashboard: `dashboard-integration/overrides/src/pages/ApiPricing.tsx` plus navigation/routes.
- Persistence: Neon PostgreSQL.
- Tests: Node.js built-in test runner and current CI workflows.

## Delivery sequence — architecture before installation

1. Complete the architecture blueprint and inventory the actual repository state.
2. Reconcile existing documents and define module contracts/dependencies.
3. Validate the target design and unresolved decisions with the President.
4. Implement one approved component at a time, with tests and explicit status tracking.
5. Keep planned modules inactive until separately approved for activation.

## Constitution and governance gate

- [x] Prefer the existing worker, audit events and accounting ledger over parallel infrastructure.
- [x] No new external-action permissions are granted.
- [ ] Verify server-side authorization for pause and explicit resume.
- [ ] Verify no automatic resume path can bypass assistant pause state.
- [ ] Preserve secrets, idempotency and ambiguous-provider reconciliation.
- [ ] Production migrations/deployment remain outside this PR until separately authorized.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Spend limits vs accounting | Existing gateway spec combines budgets with reservations and settlement | Remove enforcement, preserve usage ledger/pricing/idempotency/reconciliation | Accounting must remain accurate without ceilings |
| Mission pause | Existing mission worker owns leases, run/work-item transitions and audit | Extend existing worker/state machine after full audit | Avoid parallel execution control |
| Detection | Usage ledger plus mission progress/run state | Start with deterministic explainable rules; no opaque autonomous model decision | Reproducibility and low false-positive risk |
| Resume | Worker currently avoids automatic retries for ambiguous calls | Require explicit scoped resume command and durable audit | User retains final control |
| Paid-model access toggle | Existing API pricing page appears to mix price validation and permission | Unresolved; keep separate from spend-cap removal | Do not accidentally remove a distinct provider permission |

## Architecture and data model

1. Audit all references to global/agent/mission budgets, including UI routes, API handlers, validators, SQL functions, tests and docs.
2. Separate price catalog/model validation from spend authorization. Retain pricing records used to calculate actual cost.
3. Retire cap CRUD APIs and cap-only UI; remove runtime quota rejection paths. Preserve idempotent request claims and reservation reconciliation where still required.
4. Trace mission/run/work-item lifecycle and notification infrastructure. Define an assistant-owned pause reason/state without overwriting manual/provider/reconciliation blocks.
5. Add deterministic anomaly evidence records using existing persistence conventions; avoid a new agent or service unless no existing owner is suitable.
6. Add a transactional targeted-pause operation guarded against concurrent worker dispatch.
7. Add a scoped explicit resume endpoint/action; it must reject non-assistant pauses and any unresolved independent blocker.
8. Surface findings/interventions in the existing dashboard/navigation structure, replacing Tarifs rather than creating a second control center.

## API / contracts

To be finalized after route audit. Expected capabilities:
- Read-only consumption and anomaly summary.
- Internal anomaly evaluation tied to usage/run progress.
- President-authorized inspection/dismissal.
- Explicit scoped resume of an assistant-paused run/work item.
No endpoint may accept a client-supplied role or agent identity as authorization.

## Files affected

- `dashboard-integration/overrides/src/pages/ApiPricing.tsx` and navigation/routes — remove or replace Tarifs UI after route audit.
- `src/server.mjs` — retire cap endpoints and add only the minimal existing-pattern assistant routes.
- `src/ai/budget-admin.mjs`, `src/ai/usage-governor.mjs` — remove cap enforcement while retaining accounting guarantees.
- `src/application/mission-worker-service.mjs` — targeted pause/resume integration if confirmed as correct owner.
- `migrations/*` — additive/compatibility migration only after dependency audit; preserve historical ledger.
- `test/*`, `specs/037-ai-consumption-manager/*`, relevant docs — regression and operator guidance.

## Testing and verification

- [ ] Inventory every spend-cap reference and prove no runtime path still blocks on global/agent/mission ceiling.
- [ ] Prove pricing metadata and actual usage settlement still work.
- [ ] Test idempotent requests, ambiguous outcomes and reconciliation unchanged.
- [ ] Test anomaly rules against normal and pathological usage traces.
- [ ] Test pause is targeted, atomic, idempotent and state-preserving.
- [ ] Test concurrent worker cannot dispatch after pause commits.
- [ ] Test worker restart/lease expiry/deploy never auto-resumes assistant-paused work.
- [ ] Test explicit authorized resume and rejection of unauthorized/wrong-scope resume.
- [ ] Run `npm run check`, `npm test`, dashboard build and CI.

## Rollout, migration and rollback

No production migration or deployment in this PR. First validate on isolated database/test fixtures. Keep accounting history intact. Any schema change must be additive and have a rollback path that does not delete ledger/audit records. Do not enable automatic interventions in production until false-positive tests and operator visibility are reviewed.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Removing budget code also removes cost accounting | Lost financial visibility | Separate pricing/ledger/settlement from quota validation with regression tests |
| Pause races with worker claim | Another paid call after intervention | Transactional lock/state check at dispatch boundary |
| False positive | Valuable work interrupted | Confidence threshold, evidence and explainable notification |
| Resume replays ambiguous paid call | Duplicate provider charge | Keep idempotency/reconciliation gate; resume only safe continuation |
| Existing manual blocks overwritten | Safety bypass | Distinct pause ownership/reason and guarded transitions |
| Dashboard/API clients still call retired routes | Broken UI | Audit routes/consumers and remove in same change |
