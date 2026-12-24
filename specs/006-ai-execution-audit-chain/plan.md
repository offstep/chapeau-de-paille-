# Implementation Plan: AI execution audit chain

**Branch**: `006-ai-execution-audit-chain`  
**Spec**: [spec.md](./spec.md)

## Summary

Add a durable execution trace that connects each gateway idempotency claim to its authenticated agent, optional mission, budget reservation, provider attempt(s), authoritative usage event and terminal outcome. Keep the financial ledger authoritative for cost and revenue; use the trace as the cross-system correlation and operational read model. Record state transitions in a dedicated append-only event stream.

This feature is based on `feat/ai-usage-mainline` (PR #9) and must not merge or deploy automatically.

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules
- Persistence: Neon PostgreSQL
- HTTP layer: `src/server.mjs`
- Database client: existing transactional Neon/Postgres client
- Tests: Node.js built-in test runner (`node --test`)
- Existing runtime: `src/ai/openai-runtime.mjs`
- Existing accounting: `migrations/006_ai_usage_accounting.sql`
- Existing idempotency: `migrations/010_ai_inference_idempotency.sql`
- Existing repositories: `src/repositories/finance-repository.mjs`

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`
- [x] President remains final authority; no new financial or operational delegation
- [x] No secrets or provider payloads in traces
- [x] Ambiguous provider outcomes retain reservations and are never automatically retried
- [x] Production migration, deployment and provider activation remain separate approval gates

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| What identifies one logical paid inference? | `ai_inference_idempotency.id` uniquely identifies an agent/key claim; provider request ID identifies a provider-side request only. | Use the idempotency row as the logical root; one trace per claim. | Prevents duplicate logical executions and separates provider attempt identity from application request identity. |
| Where should authoritative AI cost live? | `ai_usage_events` is the existing financial ledger; reservations are estimates until settled. | Keep `ai_usage_events` authoritative for settled cost and add a trace FK. | Avoids a second competing cost ledger and double counting. |
| How to connect agent/mission safely? | `ai_usage_events.agent_id/mission_id` are legacy text; reservations use UUID FKs. | Use typed UUID references in the execution trace; do not guess or rewrite legacy rows. | Strong referential integrity for new executions and safe historical compatibility. |
| How to preserve lifecycle history? | Generic `audit_events` is mutable by convention and not specific to execution sequence. | Add dedicated append-only `ai_execution_events` with sequence uniqueness and mutation-blocking trigger. | Durable chronological evidence and transactionally verifiable transitions. |
| How to connect provider failures and retries? | `ai_provider_attempts` already records one provider request reference per attempt. | Add nullable trace FK and keep one row per actual provider dispatch. | Reuses existing model; trace can have multiple attempts without multiplying usage cost. |
| Which currency is canonical for gateway cost and reporting? | Reservations store micro-USD; settled gateway events use USD. Other revenue/expenses may be EUR or XOF. | USD is the sole primary reporting currency. Preserve original transaction currency/amount; convert non-USD to USD only with a verified, timestamped rate and recorded source. Display an indicative XOF estimate beneath USD totals. | Exact integer arithmetic for provider cost; transparent FX provenance; XOF display estimate is not authoritative. |
| How to avoid a dispatch without trace evidence? | Runtime currently claims idempotency, reserves, then dispatches. | Create trace and initial event in the same transaction as reservation attachment; persist attempt-start before external fetch. | A provider call must never occur without a durable trace and reservation. |
| Migration inventory and ordering | PR #9/mainline owns 008_ai_usage_reconciliation.sql and 010_ai_inference_idempotency.sql. PR #13 currently has 008_ai_model_evaluation_lab.sql, 009_ai_layered_budgets.sql, 010_mission_finance_linkage.sql and 011_ai_mission_routing_policies.sql, based on a stale branch. | Preserve PR #9 files; after rebuilding PR #13 on feat/ai-usage-mainline, assign PR #13 migrations 009, 011, 012 and 013 respectively; this audit-chain migration becomes 014. Do not code until PR #13 is rebased/rebuilt and the resulting tree is re-audited. | Prevent duplicate migration versions and ensure dependencies exist before dependent DDL. |

## Architecture and data model

### Logical chain

`agent (UUID) → mission (UUID, optional) → idempotency claim → execution trace → reservation → provider attempt(s) → settled usage event`

- `ai_execution_traces`: one row per `ai_inference_idempotency.id`; stores typed agent/mission references, provider/model snapshot, status, timestamps, safe terminal classification and references to reservation/usage.
- `ai_execution_events`: append-only ordered event log. Each state transition is inserted in the same transaction as the projection update. A trigger rejects UPDATE and DELETE.
- Existing `ai_provider_attempts`: one row per actual provider dispatch; add a nullable `execution_trace_id` FK and retain its unique request reference.
- Existing `ai_usage_reservations`: add a nullable `execution_trace_id` FK, unique when present; reservation remains the accounting control.
- Existing `ai_usage_events`: add a nullable `execution_trace_id` FK, unique when present; the event remains the only authoritative settled AI cost row.
- Existing `ai_inference_idempotency`: no new duplicate request-key registry; trace points to the existing claim with a unique FK.
- Legacy manual `ai_usage_events` without a reservation/trace remain valid and visibly unlinked.

### Data integrity

- Use UUID FKs to `agents`, `missions`, `ai_inference_idempotency`, `ai_usage_reservations` and `ai_usage_events`.
- Use unique constraints to enforce one trace per idempotency claim, at most one trace per reservation, and at most one settled usage event per trace.
- Use explicit status CHECK constraints and valid transition rules in one repository/service boundary.
- Preserve provider request IDs separately from application request IDs and idempotency keys.
- Keep event details allowlisted and bounded; do not store prompts, response bodies, credentials or chain-of-thought.
- Use `FOR UPDATE` when transitioning trace/reservation state; append event and update projection in the same transaction.
- The trace projection may be updated; its event history is immutable. Any correction is a compensating event, never mutation of an earlier event.

### Read model and financial semantics

- Add a President + designated accounting-agent read-only API for trace details and a bounded list endpoint with filters; enforce the accounting agent's least-privilege scope server-side.
- Derive actual AI cost from `ai_usage_events` where `execution_trace_id` is present; do not sum trace snapshots as a second ledger.
- Derive confirmed revenue only from `revenue_entries.status='received'`.
- Keep operating expenses separate from AI costs. Present USD as the primary reporting currency; preserve native currency values and conversion provenance. Show a clearly labelled indicative FCFA estimate below USD totals, never as the accounting source of truth.
- Do not assign indirect model influence or mission revenue to an agent unless the existing attribution records are approved and evidence-backed. Do not invent attribution.
- Expose legacy/unlinked events in separate totals.

## API / contracts

Proposed endpoints (exact shape to be finalized during implementation):

- `GET /api/ai/executions?limit=50&cursor=...`: President and designated accounting-agent read-only, bounded list with optional `agentId`, `missionId`, `provider`, `model`, `status`, `from`, `to`.
- `GET /api/ai/executions/:executionId`: President and designated accounting-agent read-only detail with trace, ordered events, reservation summary, provider attempt summaries and usage ledger reference.
- Responses MUST omit raw prompt/input, full provider response, API keys, service tokens, authorization headers and internal stack traces.
- Errors use existing JSON error conventions; invalid filters return 400, missing traces 404, unauthorized actors 403.

## Files affected

- `migrations/014_ai_execution_audit_chain.sql` — additive schema, FKs, indexes, trigger and safe constraints.
- `src/ai/execution-trace.mjs` — deterministic validation, allowed state transitions and event allowlist.
- `src/ai/execution-trace-repository.mjs` — transactional creation, attempt start/finalization, settlement linkage, reconciliation and read queries.
- `src/ai/openai-runtime.mjs` — create trace before provider dispatch and record attempt lifecycle.
- `src/server.mjs` — President-only bounded read endpoints.
- `src/repositories/finance-repository.mjs` — trace-aware cost aggregation and separate confirmed revenue semantics.
- `test/ai-execution-trace.test.mjs`, `test/ai-execution-trace-api.test.mjs`, `test/ai-execution-trace-postgres.test.mjs` — unit, API and real PostgreSQL tests.
- `docs/ai-execution-audit-chain.md` — operations, lifecycle and financial definitions.
- `specs/006-ai-execution-audit-chain/*` — reviewed Spec Kit artifacts.

No file will be changed outside this branch.

## Testing and verification

- [ ] Unit tests for IDs, filters, event allowlist, status transitions and redaction.
- [ ] Runtime tests prove no provider fetch occurs unless trace, reservation and dispatch-start event are committed.
- [ ] API tests cover President-only access, bounds, filters, missing IDs and secret/prompt exclusion.
- [ ] PostgreSQL tests cover FK integrity, uniqueness, append-only trigger, transaction rollback, row-lock races and one usage event per trace.
- [ ] Failure-injection tests cover trace insert, event insert, provider-attempt insert, provider response parse, settlement and idempotency completion failures.
- [ ] Aggregate tests cover multiple attempts, settled vs released reservations, confirmed vs pending revenue and multi-currency isolation.
- [ ] `npm run check`
- [ ] `npm test`
- [ ] Dashboard build and full CI on the PR head.
- [ ] No live provider call, production migration or deployment.

## Rollout, migration and rollback

1. Rebuild/rebase PR #13 on the current feat/ai-usage-mainline ancestry; resolve code conflicts and renumber its migrations to 009, 011, 012 and 013 after verifying dependencies.
2. Re-fetch the combined migration directory and confirm unique, ordered versions: 001–008, 009 model evaluation, 010 idempotency, 011 layered budgets, 012 mission finance linkage, 013 routing policies, 014 execution audit chain.
3. Implement migration 014 additively on this feature branch only after that inventory is confirmed.
4. Validate the complete ordered migration set on a fresh isolated Neon child branch; do not use the production/default branch.
5. Backfill only links that can be proven by existing reservation/idempotency/provider references. Do not infer identity from text labels. Prefer leaving historical rows unlinked.
6. Deploy code only after reviewed migration ordering and an explicit production approval.
7. Rollback application code first. Do not drop or rewrite financial usage events, reservations or immutable execution events. If a schema rollback is required, preserve evidence tables and ledger references; use a forward corrective migration instead of destructive deletion.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Migration conflict with PR #13 | Failed merge or inconsistent schema history | Keep migration 012 isolated and reconcile PR bases/numbering before integration. |
| Duplicate financial facts | Inflated AI cost/profit | Keep usage ledger authoritative; trace stores references, not a second spend ledger. |
| Trace/audit outage | Untracked provider spend | Fail closed before provider dispatch if initial trace/event/attempt persistence fails. |
| Partial provider outcome | Double billing or lost reservation | Preserve idempotency quarantine and existing evidence-backed reconciliation rules. |
| Legacy text identifiers | Incorrect historical attribution | No speculative backfill; expose legacy/unlinked bucket. |
| Sensitive prompt leakage | Confidentiality breach | Strict event allowlist and API response projection; no raw prompt/response persistence. |
| Currency conversion errors | False USD totals or profit | Preserve native amounts; convert to primary USD only with verified rate/source/timestamp; show FCFA only as an indicative secondary estimate. |

## Open decisions before implementation

- Access decision: President plus one designated accounting agent, read-only and least-privilege.
- Currency decision: USD primary reporting currency; retain original transaction currencies; verified/timestamped FX conversion into USD only; indicative FCFA estimate displayed beneath USD totals and never used as authoritative accounting data.
- Reconcile migration numbering and optional AI decision trace linkage with PR #13 before coding.
