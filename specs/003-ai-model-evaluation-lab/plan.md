# Implementation Plan: Laboratoire d’évaluation des modèles IA

**Branch**: `feat/model-evaluation-lab`  
**Spec**: [spec.md](./spec.md)

## Summary

Étendre le gateway OpenAI existant vers un gateway central multi-fournisseurs, puis ajouter les données d’évaluation, de décisions et d’attribution économique. Les trois fournisseurs partagent le même contrôle d’identité, de budget, de journalisation et de gouvernance. Le laboratoire est consultatif : il mesure et recommande, sans modifier les délégations institutionnelles.

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules
- Persistence: Neon PostgreSQL
- HTTP layer: `src/server.mjs`
- Authentication: `authenticateBearer`, credentials `cpa_...` et rôles existants
- Existing AI gateway: `src/ai/openai-runtime.mjs`, `src/ai/usage-governor.mjs`, migration 006
- Existing financial sources: `ai_usage_events`, `revenue_entries`, `wallet_transactions` (mission-linked via migration 010), and `ai_routing_policies` for category-based model selection, `wallet_transactions`
- Mission and decision sources: `missions`, `decisions`, `audit_events`
- UI: `city-3d/src/ai-admin.js`, `city-3d/src/main.js`, `city-3d/index.html`, `city-3d/src/style.css`
- Tests: Node.js built-in test runner (`node --test`)

## Constitution and governance gate

- [x] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`: lab is read/measure/recommend; President retains final authority.
- [x] Providers and models default disabled; quotas remain disabled until explicitly configured.
- [x] Secrets are fixed server environment variables; never stored in DB or returned.
- [x] Attribution approvals are President-only; model/agent cannot validate their own financial contribution.
- [x] No external payments, production activation, auto-deployment or unapproved failover.
- [x] No changes to agent permissions or institutional powers.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Provider API shape | OpenAI Responses API; xAI Responses API; Anthropic Messages API | Three provider adapters behind one normalized contract | Each provider retains its native auth and response format |
| Provider credentials | Server environment / secret manager | Fixed env names `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `XAI_API_KEY` | No arbitrary secret name or key stored in DB |
| Model pricing | Provider pricing is model- and sometimes tier-dependent | President-managed price snapshot per model in DB; store snapshot in each usage event | Avoid hardcoded or guessed prices and preserve historical cost calculation |
| Budget identity | Existing per-agent allowlist stores model strings | Use namespaced allowlist keys `provider/model`; retain existing OpenAI reservations | Avoid collisions and preserve compatibility |
| Financial truth | Received revenue, recorded transactions du portefeuille expenses and actual AI usage | Only these confirmed sources contribute to verified mission results | Pending revenue and unverified costs must not inflate profit |
| Attribution | One mission may involve multiple models | Explicit verified allocation shares; sum direct shares <= 1; influenced rows carry no financial share | Prevent double counting |
| Evaluation | Scores can be subjective | Store evaluator, method, score, evidence, confidence and sample size | Make provenance and uncertainty visible |
| Periods | Fixed and custom windows | UTC timestamps, inclusive start / exclusive end, 7/30/90-day shortcuts | Stable reporting and boundary behavior |

### Provider API references

- OpenAI Responses: https://platform.openai.com/docs/api-reference/responses
- Anthropic Messages: https://docs.anthropic.com/en/api/messages
- xAI Responses: https://docs.x.ai/developers/rest-api-reference/inference/responses

The implementation must normalize only documented usage fields and preserve provider-specific request IDs. Do not assume pricing from a model name.

## Architecture and data model

### Gateway

- `src/ai/provider-registry.mjs`: fixed provider registry, endpoint and secret env mapping.
- `src/ai/provider-adapters.mjs`: OpenAI Responses, Anthropic Messages and xAI Responses adapters; normalized output `{id, provider, model, text, inputTokens, outputTokens}`.
- `src/ai/ai-runtime.mjs`: identity-bound entrypoint; validates request, resolves active provider/model and server price, reserves budget, invokes one adapter, settles actual usage and latency, releases reservation on safe failure; leaves unsettled reservations open for reconciliation when provider success is ambiguous.
- `src/ai/usage-governor.mjs`: retain micro-USD arithmetic and add provider/model namespacing helpers.
- `src/ai/lab-service.mjs`: deterministic aggregation, date validation, quality/evaluation validation, decision and attribution business rules.
- `src/repositories/ai-lab-repository.mjs`
- `src/ai/lab-service.mjs`: parameterized PostgreSQL persistence and read queries.
- Existing `runOpenAiForAgent` remains as a compatibility wrapper around the new gateway.

### Database migration 008

1. Add provider, latency, status, request category, and pricing snapshot metadata to usage events / reservations as needed.
2. Add provider configuration table (only provider status and safe metadata; no credentials).
3. Add model catalog table with server-side rates in integer micro-USD per million tokens; disabled by default.
4. Add provider-aware reservation and settlement functions while retaining old OpenAI function signatures.
5. Add layered caps for global, agent, provider, model and optional agent × model; all new caps remain disabled until the President configures them.
6. Add per-mission/model evaluation rows with quality, completion, reliability, human intervention, autonomy, evaluator and evidence.
7. Add decision trace rows with proposing provider/model, executing agent, mission, rationale, evidence, risk, approval state, execution and outcome.
8. Add mission/model attribution rows with direct/influenced classification, evidence, share, status and President approval.
9. Add indexes for period, provider/model, agent, mission and decision queries.

### Financial formulas

For each mission and currency:
- Confirmed mission revenue = sum of `revenue_entries.amount` where status = `received`.
- Direct mission expenses = sum of `wallet_transactions.amount` joined to `wallet_accounts.currency`, where `mission_id` matches, `status='posted'`, `direction='debit'`, `transaction_type IN ('expense','payment')`, and `category <> 'ai_usage'`.
- AI costs = actual `ai_usage_events.cost_amount` by provider/model for that mission.
- For a verified direct allocation with share (s): attributed revenue = mission revenue × (s); attributed direct expense = mission expense × (s); attributed profit = attributed revenue − attributed direct expense − that model's actual AI cost.
- AI ROI = attributed profit / that model's actual AI cost. If AI cost = 0, ROI is null.
- Margin = attributed profit / attributed revenue. If attributed revenue = 0, margin is null.
- Influenced participation is reported separately and contributes zero attributed revenue/profit.
- Each mission is calculated separately by currency. AI provider usage is billed in USD; attributed net profit, margin and ROI are calculated only when mission revenue/direct costs are all USD. EUR/XOF amounts remain visible but net profit/ROI are marked non-calculable until a verified exchange rate exists.
- The dashboard must also show unallocated mission share and missing financial evidence.

### HTTP contracts

- `POST /api/ai/responses`: accepts `provider` (default `openai` for backward compatibility), `model`, `input`, optional `missionId`, `requestCategory`, `maxOutputTokens`; actor identity comes only from auth.
- `GET /api/ai/lab/overview?from=&to=&provider=&model=&agentId=&missionType=&currency=`: President-only summary, trends, model comparison, decisions and attributed financial results.
- `POST /api/ai/lab/evaluations`: President-only quality / mission evaluation.
- `POST /api/ai/lab/decisions`: active agent or President may submit a trace; cannot self-approve.
- `PUT /api/ai/lab/decisions/:id/outcome`: President-only outcome / approval update.
- `POST /api/ai/lab/attributions`: President-only verified or rejected attribution.
- `GET /api/ai/providers`, `PUT /api/ai/providers/:provider`, `PUT /api/ai/models/:provider/:model`: President-only provider/model governance; credentials remain external.
- Existing budget routes remain functional; model allowlists become namespaced when configured for multiple providers.

### UI

Extend the existing presidential AI administration workspace with:
- Provider status and model catalog / price configuration.
- Period selector (7, 30, 90 days, custom dates) and filters.
- KPI cards: quality, completion, autonomy, reliability, latency, cost, revenue attributed, profit attributed, margin, AI ROI.
- Model comparison table with sample size and missing-data labels.
- Decision register with proposal → approval → execution → outcome trace.
- Financial attribution table with evidence and validation status.
- Clear labels for verified, provisional, influenced and insufficient sample.

## Files affected

- `migrations/008_ai_model_evaluation_lab.sql`
- `migrations/009_ai_layered_budgets.sql`
- `migrations/010_mission_finance_linkage.sql`
- `migrations/011_ai_mission_routing_policies.sql`
- `src/ai/provider-registry.mjs`
- `src/ai/provider-adapters.mjs`
- `src/ai/ai-runtime.mjs`
- `src/ai/openai-runtime.mjs` (compatibility wrapper)
- `src/ai/lab-service.mjs`
- `src/repositories/ai-lab-repository.mjs`
- `src/server.mjs`
- `test/ai-provider-adapters.test.mjs`
- `test/ai-runtime.test.mjs`
- `test/ai-lab-service.test.mjs`
- `test/ai-lab-api.test.mjs`
- `city-3d/src/ai-admin.js`
- `city-3d/src/style.css`
- `city-3d/index.html` (only if a new panel mount point is required)
- `package.json` (check script)
- `docs/ai-model-evaluation-lab.md`

## Testing and verification

- Provider adapter contract tests with mocked fetch; no real keys or paid calls.
- Runtime tests for reservations, provider denial, actual usage settlement, latency, idempotency, error release and ambiguous success reconciliation.
- Domain tests for evaluation validation, date windows, decision transitions, attribution shares, formulas, null ROI/margin and multi-currency isolation.
- API tests for President-only governance, agent identity, invalid provider/model, filters and non-disclosure of secrets.
- Repository query tests using deterministic fake DB / SQL assertions.
- UI syntax/build validation and test of empty state / insufficient sample state.
- Final: `npm run check`, `npm test`, city 3D production build.

## Rollout, migration and rollback

- Migration 008 is additive and re-runnable; it does not enable any provider or budget.
- Keep migration unapplied in production until explicitly approved.
- New gateway uses provider-aware reservation functions; old OpenAI routes remain compatible.
- Rollback: disable all provider configs and model records, route old OpenAI calls through compatibility wrapper, retain evaluation data and migration tables for audit; do not delete historical records.
- No API secret creation, provider activation, live billable request, production migration or deployment in this task.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Pricing mismatch | Incorrect cost / ROI | Server-side pricing snapshot, no defaults, timestamped rate |
| Provider response schema changes | Failed parsing or wrong usage | Isolated adapters and contract tests |
| Double-counted mission profit | False model ranking | Verified shares constrained to <= 100%, influenced rows excluded |
| Biased or sparse evaluations | Misleading ranking | Evaluator provenance, sample counts and uncertainty labels |
| Provider timeout after billing | Cost not reconciled | Keep reservation open and require reconciliation; no blind retry |
| Secret leakage | Provider account compromise | Fixed env key mapping, no secret persistence or logging |
| Existing OpenAI clients break | Service outage | Backward-compatible default provider and wrapper |

