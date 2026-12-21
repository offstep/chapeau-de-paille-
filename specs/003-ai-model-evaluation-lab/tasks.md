# Tasks: Laboratoire d’évaluation des modèles IA

**Prerequisites**: specification and plan reviewed against the project constitution.  
**Implementation branch**: `feat/model-evaluation-lab`

## Phase 1 — Baseline and contracts

- [x] T001 Confirm current branch ancestry, PR #9 / #12 compatibility, package scripts and baseline tests — repository state — record SHA and CI state.
- [x] T002 Add deterministic validation helpers for provider/model identifiers, date ranges, evaluation payloads, decision transitions and attribution shares — `src/ai/lab-service.mjs` — unit tests reject malformed and unauthorized states.
- [x] T003 Add regression tests for existing OpenAI call compatibility and namespaced provider/model allowlists — `test/ai-provider-adapters.test.mjs`, `test/openai-runtime.test.mjs` — legacy model-only requests default to OpenAI; incomplete/unknown provider selections are rejected; legacy response fields are asserted.

## Phase 2 — Provider-aware gateway (P1)

- [x] T004 Add fixed provider registry and server environment-key mapping for OpenAI, Anthropic and xAI — `src/ai/provider-registry.mjs` — tests prove no arbitrary endpoint or env key can be supplied by clients.
- [x] T005 Add normalized OpenAI Responses, Anthropic Messages and xAI Responses adapters — `src/ai/provider-adapters.mjs` — mocked contract tests parse output text, usage, request ID and provider errors.
- [x] T006 Add provider-aware model pricing, provider status and reservation/settlement structures — `migrations/008_ai_model_evaluation_lab.sql` — migration is present on isolated Neon; provider defaults and legacy functions were inspected.
- [x] T007 Implement the common budget-reserving runtime and actual-cost settlement — `src/ai/ai-runtime.mjs` — mocked tests verify provider calls only after authorization and quota reservation.
- [x] T008 Preserve the existing `runOpenAiForAgent` export and legacy response contract — `src/ai/openai-runtime.mjs` — the original export remains available and tests assert id, model, text and usage fields.
- [x] T009 Route authenticated agent requests through the multi-provider gateway and add President-only provider/model administration — `src/server.mjs` — API tests verify auth, allowlists, disabled providers and secret non-disclosure.

## Phase 3 — Evaluation, decisions and economics (P1)

- [x] T010 Add evaluation, decision trace, outcome and mission/model attribution tables with indexes and audit-safe constraints — `migrations/008_ai_model_evaluation_lab.sql` — tables/indexes exist on isolated Neon; attribution constraint was exercised.
- [x] T011 Implement evaluation validation and persistence, including score provenance and human intervention — `src/ai/lab-service.mjs`, `src/repositories/ai-lab-repository.mjs` — unit tests keep unknown values null and reject self-approval.
- [x] T012 Implement decision trace creation and President-only outcome / approval recording — `src/repositories/ai-lab-repository.mjs`, `src/server.mjs` — tests cover proposal, pending approval, rejection, execution and outcome transitions.
- [x] T013 Implement verified direct/influenced attribution with per-mission share ceiling — `src/ai/lab-service.mjs`, `src/repositories/ai-lab-repository.mjs` — tests reject aggregate direct shares > 1 and exclude influenced rows from profit.
- [x] T014 Implement period-based model metrics and financial aggregation by currency — `src/repositories/ai-lab-repository.mjs`, `test/ai-lab-repository.test.mjs` — verifies received revenue, posted mission-linked debit expenses, actual model costs, separate non-USD handling, influenced-only exclusion and null ROI for zero AI cost.
- [x] T015 Add President-only laboratory APIs for overview, evaluations, decisions, outcomes and attributions — `src/server.mjs` — API tests verify role enforcement and filter validation.

## Phase 4 — Presidential dashboard (P1)

- [x] T016 Add provider/model governance controls with safe disabled defaults — `city-3d/src/ai-admin.js` — UI renders active/disabled state and saves only through President APIs.
- [x] T017 Add period and category filters, model comparison, quality/autonomy/reliability/latency and sample sizes — `city-3d/src/ai-admin.js`, `city-3d/src/style.css` — empty, loading, error and insufficient-sample states are handled.
- [x] T018 Add decision trace and financial attribution views with verified/provisional/influenced distinctions — `city-3d/src/ai-admin.js`, `city-3d/src/style.css` — pending decisions and unverified economics cannot display as verified profit.

## Phase 5 — Documentation and final verification

- [x] T019 Document provider configuration, price updates, evaluation methodology, attribution rules, migration and safe activation — `docs/ai-model-evaluation-lab.md` — docs match actual contracts and no production activation is implied.
- [x] T020 Update syntax check list and run targeted provider/lab tests — `package.json`, `test/` — targeted tests pass.
- [x] T021 Run `npm run check`, `npm test` and the city dashboard production build — repository — record actual command outputs.
- [x] T022 Run convergence review against every functional requirement and record remaining gaps — `specs/003-ai-model-evaluation-lab/` — no requirement marked complete without evidence.

## Dependencies and completion

- T004–T005 can be developed independently after T001.
- T006 must precede T007 and T009.
- T010 must precede T011–T015.
- T016–T018 depend on the final API contracts from T009 and T015.
- T019–T022 close the delivery.
- No real provider keys, paid provider requests, production migration, provider activation, deployment or merge are authorized by this task list.


## Addendum — Budgets multi-niveaux

- [x] T023 Add provider, model and optional agent × model budget ledgers with reservation-safe monthly rollover — `migrations/009_ai_layered_budgets.sql` — migration exists on isolated Neon and defaults remain disabled.
- [x] T024 Add President-only APIs for provider, model and agent × model budget controls; reject activation without a configured secret and positive cap — `src/server.mjs`, `src/repositories/ai-lab-repository.mjs`, `test/ai-lab-api.test.mjs` — tests cover role denial, positive-budget requirement, missing provider secret and malformed agent budget identity.
- [x] T025 Add dashboard controls for provider secrets status, provider/model prices and caps, and agent × model caps — `city-3d/src/ai-lab.js`, `city-3d/src/ai-admin.js`, `city-3d/src/style.css` — UI build and interaction checks.


## Addendum — Traçabilité financière par mission

- [x] T026 Link wallet funding requests and posted transactions to a mission, then calculate direct expenses only from posted debit transactions linked to that mission — `migrations/010_mission_finance_linkage.sql`, `src/domain/wallet.mjs`, `src/repositories/wallet-repository.mjs`, `test/wallet-mission-linkage.test.mjs`, `test/ai-lab-repository.test.mjs` — tests reject malformed mission references and assert the financial query excludes unlinked, non-debit, unposted and AI-usage transactions.


## Addendum — Routage gouverné par mission

- [x] T027 Add mission-category routing policies with fixed, lowest-cost, best-quality, best-value and balanced strategies — `migrations/011_ai_mission_routing_policies.sql`, `src/ai/ai-runtime.mjs` — routing policy schema exists on isolated Neon and runtime tests cover fixed and lowest-cost selection.
- [x] T028 Add explicit presidential failover configuration; allow fallback only after definitive HTTP 429/5xx responses, never after ambiguous timeouts — `src/server.mjs`, `src/ai/ai-runtime.mjs`, `city-3d/src/ai-lab.js` — tests verify disabled policy, enabled policy and timeout safety.


## Phase 6 — Isolated database validation

- [x] T029 Apply migrations 008–011 to the isolated Neon branch `ai-usage-governor-validation`; all 45 SQL statements completed in one transaction.
- [x] T030 Verify provider/model/routing defaults remain disabled and provider reservation, settlement and release functions exist.
- [x] T031 Exercise the attribution trigger with a temporary mission: a 60% verified direct allocation was accepted and a second allocation taking the total above 100% was rejected; temporary fixture rows were removed.
- [ ] T032 Reapply the amended migration 009 on the isolated Neon branch, then exercise reservation/settlement/release across global, agent, provider, model and agent×model budgets with controlled fixtures, including month rollover, overrun reconciliation, and creating an optional agent×model budget while a reservation is already in flight.
- [x] T033 Run the complete backend suite and provider/model runtime tests on the final PR head after all changes — GitHub Actions run 50923256466 succeeded on the latest PR head; 80 tests passed, 0 failed, build and syntax checks passed.

**Validation environment:** isolated Neon branch only; no production migration or provider activation. The migration transaction and attribution test passed on 2026-12-22.


- [x] T034 Perform read-only post-migration inspection of isolated branch `ai-usage-governor-validation`: OpenAI/Anthropic/xAI are disabled; no model catalog or routing policies are enabled; all 3 existing reservations are settled/released (0 open); 2 usage events remain as test evidence; no evaluation, decision, attribution or provider-attempt rows exist.

- [x] T035 Snapshot whether the optional agent×model ledger was charged at reservation time; settlement/release update that ledger only when the reservation flag is true, preventing a budget created mid-flight from decrementing a ledger it never reserved against.
