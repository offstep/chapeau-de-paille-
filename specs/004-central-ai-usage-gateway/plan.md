# Implementation Plan: Central AI usage gateway

**Branch**: `feat/ai-usage-mainline`  
**Spec**: [spec.md](./spec.md)

## Summary
Add a server-side OpenAI inference gateway with server-derived agent identity, reservation-safe global/per-agent quotas, actual usage settlement and President-only governance UI/API.

## Technical context
- Node.js ES modules; HTTP server: `src/server.mjs`.
- Neon PostgreSQL persistence and SQL reservation functions.
- OpenAI Responses API; server-side `OPENAI_API_KEY`.
- Node built-in test runner and existing CI workflows.

## Governance gate
- [x] Identity is server-derived.
- [x] Provider secret is server-side.
- [x] Global and per-agent limits enforced before inference.
- [x] President-only budget and identity management.
- [ ] Production migration, secret configuration and live provider smoke test (deployment operations, not part of PR).

## Architecture and data model
HTTP auth resolves a Neon Auth actor to an active agent UUID through `agent_runtime_identities`. The runtime validates request/model, reserves estimated maximum cost atomically in Neon, calls OpenAI with `store:false` and a bounded timeout, settles using authoritative usage tokens, and exposes a normalized response. Definitive provider rejections release reservations; transport errors, timeouts, provider 5xx and unreadable success responses retain reservations for reconciliation. Budget/identity writes and their audit records share one database transaction. Stale ambiguous reservations are listed read-only for the President; settlement or release requires explicit evidence, row locking and an atomic audit record.

## API contracts
- `POST /api/ai/responses`: active agent inference.
- `GET /api/ai/budgets`: President overview.
- `PUT /api/ai/budgets/global`: President global budget.
- `PUT /api/ai/budgets/agents/:agentId`: President per-agent budget.
- `PUT /api/ai/identities`: President identity mapping.

## Files affected
- `src/ai/*`: quota governor and OpenAI runtime.
- `src/server.mjs`: authenticated endpoints.
- `migrations/012_ai_usage_accounting.sql`: identities, budgets, reservations, usage accounting.
- `city-3d/*`: President dashboard.
- `migrations/014_ai_usage_reconciliation.sql`: evidence columns and open-reservation indexes.
- `src/ai/reconciliation.mjs`: strict request validation for operator actions.
- `test/*` and `docs/openai-usage-gateway.md`: verification and operator guidance.

## Testing and verification
- [x] CI backend tests and syntax/build checks recorded on PR.
- [x] 3D dashboard build recorded on PR.
- [ ] Apply migration to isolated Neon branch and validate SQL behavior.
- [ ] Configure production secret/pricing only after review.
- [ ] Live provider test only after API billing/limits confirmed.

## Rollout and rollback
Keep budgets disabled by default. Apply migration to isolated Neon first; validate reservations, rollover, settlement and release. Production activation requires President approval and verified pricing. Roll back by disabling gateway access/budgets; do not drop accounting records needed for reconciliation.

## Risks and mitigations
| Risk | Mitigation |
|---|---|
| Stale pricing | Versioned server-side price config and review before activation |
| Concurrent spend race | Atomic database reservation functions |
| Provider success but settlement failure | Preserve reservation for reconciliation |
| Provider timeout or connection loss | Treat outcome as ambiguous; retain reservation |
| Audit insert failure | Roll back the associated governance mutation or reconciliation |
| Stale ambiguous reservation | Show read-only candidate; require provider usage or proof of no charge before manual resolution |
| Concurrent resolution attempt | Lock reservation row and reject any non-open state |
| Unauthorized spend | Auth-derived identity, model allowlist and quotas |
| External services billed separately | Keep tools/images/search out of this token ledger until separately accounted |
