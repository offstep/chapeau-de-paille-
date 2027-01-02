# Tasks: AI consumption management assistant

**Prerequisites**: reviewed [spec.md](./spec.md) and [plan.md](./plan.md).

Task format: `- [ ] T001 [P?] [US?] Description — exact file path — verification`

## Phase 0 — Architecture maîtresse (draft first)

- [x] T000 [P1] Créer le document maître décrivant la vision, la carte des domaines, les contrats attendus, les états d'installation, la feuille de route et le protocole d'amélioration récursive — `docs/MASTER-ARCHITECTURE-AND-EVOLUTION.md` — lien ajouté au README.
- [ ] T000a [P1] Réconcilier les documents d'architecture/roadmap historiques avec le document maître après inventaire des contradictions — `docs/*.md` — revue documentaire, aucune modification silencieuse de l'objectif.
- [ ] T000b [P1] Compléter la carte des modules avec dépendances, API/événements, états, permissions, erreurs et tests — document maître / fiches de conception — revue d'architecture avant implémentation.

## Phase 1 — Architecture audit

- [x] T001 [P1] Inventory Tarifs navigation, routes, API consumers and page dependencies — dashboard overrides — route and reference inventory (App.tsx, Layout.tsx, ApiPricing.tsx).
- [x] T002 [P1] Trace every global/agent/mission cap validator and runtime rejection path — `src/ai/*`, `src/server.mjs`, migrations — initial code-path evidence recorded in audit.md; exhaustive repository references still pending.
- [x] T003 [P1] Trace usage ledger, pricing catalog, reservation/idempotency and reconciliation dependencies — `src/ai/*`, `migrations/012*`, `migrations/014*`, `migrations/015*` — dependency map recorded in audit.md.
- [x] T004 [P1] Trace run/work-item/mission state transitions, worker leases and notification delivery — `src/application/mission-worker-service.mjs`, repositories and dashboard — initial lifecycle map recorded in audit.md; repository-wide notification inventory still pending.
- [ ] T005 [P1] Run baseline backend tests, syntax checks and dashboard build — repository scripts — record baseline.

## Phase 2 — Remove ceilings, preserve accounting (US1)

- [ ] T006 [US1] Add regression tests proving global, agent and mission spend ceilings do not reject authorized inference — AI runtime tests — tests fail before fix.
- [ ] T007 [US1] Decouple price validation and actual cost settlement from budget-cap enforcement — `src/ai/budget-admin.mjs`, `src/ai/usage-governor.mjs` — accounting tests pass.
- [ ] T008 [US1] Retire cap-only API routes and dashboard navigation/page — `src/server.mjs`, dashboard overrides — route/UI tests pass.
- [ ] T009 [US1] Add compatibility migration only if required; retain all usage, reservation, pricing and audit history — `migrations/*` — isolated DB validation.
- [ ] T010 [US1] Update prior central usage gateway spec/docs to distinguish usage accounting from removed spend ceilings — `specs/004-central-ai-usage-gateway/*`, docs — Spec Kit consistency check.

## Phase 3 — Detect anomalies (US2)

- [ ] T011 [US2] Define deterministic anomaly evidence and confidence rules from existing usage/progress signals — domain/application modules — unit tests for normal/pathological traces.
- [ ] T012 [US2] Persist findings using existing repository/audit conventions — migration/repository only if needed — idempotency and retention tests.
- [ ] T013 [US2] Add read-only consumption/anomaly view replacing Tarifs — dashboard overrides — responsive build and UI tests.

## Phase 4 — Targeted intervention (US3, US4, US5)

- [ ] T014 [US3] Define assistant-owned pause state/reason without overwriting manual or provider blocks — mission domain/state model — transition tests.
- [ ] T015 [US3] Implement transactional targeted pause with worker-dispatch race protection — existing mission application service — concurrency tests.
- [ ] T016 [US4] Persist intervention explanation and notify through existing inbox/notification mechanism — existing notification service — delivery-failure tests.
- [ ] T017 [US5] Add explicit scoped resume authorization and audit record — existing HTTP/application patterns — authorization and state-transition tests.
- [ ] T018 [US5] Prove no startup, lease recovery, scheduler or worker path auto-resumes assistant-paused work — worker/recovery tests — negative regression tests.

## Phase 5 — Final verification

- [ ] T019 Verify external actions remain separately permission-gated — authorization tests — no new capability granted.
- [ ] T020 Run all backend tests, syntax checks and dashboard build — CI — green evidence.
- [ ] T021 Review migration safety, docs, API compatibility and residual risks — Spec Kit artifacts — final review notes.
- [ ] T022 Keep production migrations, deployment and PR merge pending separate explicit approval — operations — no production mutation.

## Dependencies and completion

T001–T005 precede implementation. T006–T010 establish uncapped but fully accounted usage. T011–T013 establish observable anomaly findings. T014–T018 depend on the audited state machine and notification path. T019–T022 are final gates. The unresolved paid-model permission toggle remains separate and must not be silently deleted or moved as part of cap removal.


## Initial audit progress — 2027-01-02

- Added `audit.md` with confirmed cap enforcement paths, accounting dependencies, pricing-toggle behavior, mission worker ownership and dashboard notification limitations.
- Confirmed migration 021 still enforces per-agent and per-mission ceilings even though the global monetary ceiling was removed.
- Confirmed connected-provider `api_pricing_settings.enabled` controls cost measurement/recording, so deleting the Tarification API page without replacing this behavior would silently disable consumption accounting.
- Confirmed mission worker has no assistant-owned pause state yet; generic `blocked` is already used for provider ambiguity and expired leases and must not be overloaded.
- Runtime/test baseline and full repository reference inventory remain pending.


## Architecture-first decision

La PR reste en brouillon. La priorité immédiate est de compléter et vérifier la forme globale, les contrats et les dépendances. Les tâches d'implémentation des plafonds, de l'assistant et des pauses ne sont pas une autorisation de les installer immédiatement : elles restent planifiées jusqu'à validation de l'architecture et des étapes correspondantes.
