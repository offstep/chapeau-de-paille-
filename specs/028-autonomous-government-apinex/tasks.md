# Tasks: Gouvernement autonome par projets avec APInex exclusif

**Prerequisites**: spécification et plan approuvés par le Président le 2027-01-01. L'implémentation est autorisée, mais les tâches touchant les fichiers partagés avec PR #68 restent bloquées jusqu'à coordination.

## Phase 0 — Gouvernance et coordination

- [ ] T001 Lire `AGENTS.md`, vérifier la branche et réserver les tâches dans `agents/WORK_REGISTRY.md` — dépôt — preuve : réservation unique et head SHA.
- [x] T002 Récupérer toutes les pages du diff et les commits de PR #68, comparer les chemins avec le périmètre de cette feature — PR #68 — preuve : 54 fichiers et 88 commits examinés ; conflits de migration et chevauchements runtime/serveur identifiés.
- [ ] T003 Réconcilier les branches/PR concurrentes et convenir d'un propriétaire par fichier partagé — coordination GitHub — preuve : commentaire de coordination posté sur PR #68 ; réponse du propriétaire en attente. Aucun fichier partagé édité.
- [x] T004 Approbation de `spec.md` et `plan.md` — dossier de feature — preuve : approbation présidentielle « Vas-y » reçue le 2027-01-01. Les seuils financiers/délégations indispensables à l'activation réelle restent à inscrire avant autonomie réelle.

## Phase 1 — Base fournisseur APInex

- [ ] T005 [P] Ajouter les tests unitaires du contrat APInex : endpoint fixe, authentification Bearer, parsing du catalogue et erreurs normalisées — `test/integrations/apinex-adapter.test.mjs` (adapter au layout réel) — preuve : tests rouges avant code.
- [ ] T006 Implémenter l'adaptateur APInex natif en réutilisant le registre et le coffre-fort existants — `src/integrations/` — dépend de T002-T003,T005 — preuve : tests adaptateur verts.
- [ ] T007 [P] Ajouter les tests du catalogue, des statuts quota/RPM/solde et des snapshots horodatés — `test/ai/apinex-status.test.mjs` — preuve : tests rouges avant code.
- [ ] T008 Implémenter le service de synchronisation APInex et la normalisation des modèles éligibles/free/payants — `src/application/`, `src/repositories/` — dépend de T006-T007 — preuve : catalogue réel/mock cohérent et testable.

## Phase 2 — Politique APInex-only et interrupteur Tarifs (US4, US5, US6, US8)

- [x] T009 [P] Tester la règle de domaine : autorisation payante absente/false par défaut ; les modèles payants sont refusés ; les modèles free éligibles restent admissibles — `src/domain/apinex-model-policy.mjs`, `test/apinex-model-policy.test.mjs` — code et cas de test ajoutés ; exécution CI encore à confirmer.
- [ ] T010 [P] Tester les permissions : seul le Président peut changer le réglage ; agent, ministre et navigateur non authentifié sont refusés — tests HTTP — preuve : 401/403 attendus.
- [x] T011 Créer la migration additive pour un réglage dédié d'autorisation payante, désactivé par défaut, avec horodatage/acteur — `migrations/030_apinex_model_authorization.sql` — migration ajoutée ; application CI isolée à confirmer.
- [ ] T012 Implémenter repository + service transactionnel de lecture/modification du réglage et événement d'audit — `src/repositories/`, `src/application/` — dépend de T011 — preuve : persistance et audit vérifiés.
- [ ] T013 Ajouter les routes protégées de lecture et modification du réglage — `src/server.mjs` ou routeur existant — dépend de T010,T012 — preuve : tests HTTP complets.
- [ ] T014 Intégrer le contrôle d'admissibilité au point unique d'exécution : APInex seulement ; blocage payant si toggle false ; budgets et solde vérifiés même si true ; aucun fallback — runtime/worker existants — dépend de T006,T008,T009,T012 — preuve : tests d'intégration n'observant que des appels APInex autorisés.
- [ ] T015 Construire l'interrupteur dans l'onglet « Tarifs » : état serveur, explication du risque, confirmation de sauvegarde, état de chargement/erreur et rafraîchissement après changement — dashboard — dépend de T013 — preuve : tests UI et vérification navigateur.
- [ ] T016 Vérifier les appels payants en vol : désactivation bloque tout nouvel appel, conserve l'état des appels déjà envoyés et journalise le rapprochement — runtime + tests — dépend de T014 — preuve : test de course et d'idempotence.

## Phase 3 — Budget, ledger et scheduler global (US5, US7)

- [ ] T017 [P] Ajouter les tests de réservation, consommation et rapprochement par projet/mission/agent/modèle — tests ledger — preuve : tests rouges avant code.
- [ ] T018 Étendre le ledger existant pour distinguer quota free APInex, wallet prépayé et budgets internes — migrations/repositories finance — dépend de T002-T003,T017 — preuve : rapprochement exact sur données simulées.
- [ ] T019 [P] Tester le pacing RPM global avec plusieurs profils et les réponses 429/quota épuisé — tests scheduler — preuve : compteur global respecté.
- [ ] T020 Implémenter la file durable, leases, checkpoints, dépendances, reprise et limitation de débit partagée — application/worker/repository — dépend de T018-T019 — preuve : tests multi-workers et reprise.
- [ ] T021 Ajouter rapprochement des appels ambigus et interdiction des retries facturables automatiques — runtime/idempotency — dépend de T017-T020 — preuve : timeout simulé ne produit aucun deuxième appel.

## Phase 4 — Projets et mandats (US1, US2)

- [ ] T022 [P] Écrire les tests du cycle de vie projet et des mandats versionnés — tests domaine/repository — preuve : tests rouges avant code.
- [ ] T023 Ajouter les entités/migrations projets, mandats et programmes uniquement si aucun modèle existant ne les couvre — `migrations/`, repositories — dépend de T002-T003,T022 — preuve : migrations CI et tests de persistance.
- [ ] T024 Implémenter les opérations présidentielles : créer, mandater, suspendre, reprendre, clôturer, auditer — domaine/application/HTTP — dépend de T023 — preuve : tests d'autorisation et transitions.
- [ ] T025 [P] Tester le planner de projet : décomposition en tâches, critères d'acceptation, dépendances, ressources et estimation — tests planner — preuve : plans structurés reproductibles.
- [ ] T026 Implémenter le planificateur du Premier ministre et la génération du DAG en mode simulation — application/orchestration — dépend de T020,T024,T025 — preuve : aucune inférence APInex en simulation.
- [ ] T027 Relier la validation du plan au scheduler et au portefeuille ministériel — application/repositories — dépend de T026 — preuve : tâches distribuées seulement si mandat actif et dépendances satisfaites.

## Phase 5 — Agents, skills et gouvernance (US3, US6, US8)

- [ ] T028 [P] Tester la capacité de registre de 40 profils, la réutilisation et l'exclusion des agents suspendus — tests agent registry — preuve : 40 profils référencés sans 40 workers forcés.
- [ ] T029 Ajouter/adapter les affectations projet-agent et les contrôles de capacités — repositories/application — dépend de T028 — preuve : affectations auditées.
- [ ] T030 Vérifier que l'activation opérationnelle des nouveaux profils respecte la validation présidentielle exigée par `docs/constitution.md` — gouvernance/permissions — dépend de T029 — preuve : tentative non approuvée refusée.
- [ ] T031 Intégrer le catalogue Open Agent Skills avec versions, provenance et validation de confiance ; une skill n'accorde jamais de permission — intégration skills — dépend de T003 — preuve : tests prompt injection/permissions.

## Phase 6 — Contrôle présidentiel, simulation et rapports

- [ ] T032 [P] Tester l'arrêt global/projet/agent et l'absence de nouvelle distribution après arrêt — tests application/worker — preuve : tâches bloquées et états conservés.
- [ ] T033 Ajouter les vues présidentielles projets, budgets, coûts IA, état fournisseur, file, alertes et décisions en attente — dashboard — dépend de T018,T024,T027 — preuve : valeurs reliées aux données serveur.
- [ ] T034 Ajouter les rapports et événements d'audit pour décisions, routages, consommation, refus et incidents — repositories/application/dashboard — dépend de T012,T018,T027 — preuve : historique vérifiable sans secret.
- [ ] T035 Exécuter la campagne de tests simulation, intégration APInex mock, sécurité, migrations et compatibilité dashboard — CI — dépend de T014-T034 — preuve : `npm run check`, `npm test` et tests de migration verts.

## Phase 7 — Préproduction et livraison contrôlée

- [ ] T036 Tester en simulation sans appel externe et faire valider le rapport de simulation par le Président — environnement de test — dépend de T035 — preuve : rapport accepté.
- [ ] T037 Tester les missions avec modèles gratuits APInex uniquement, sans wallet payant — environnement contrôlé — dépend de T036 — preuve : journal fournisseur et consommation rapprochés.
- [ ] T038 Obtenir une autorisation financière explicite et un plafond dédié avant le premier test payant réel — mandat/politique — dépend de T037 — preuve : autorisation enregistrée.
- [ ] T039 Tester l'interrupteur Tarifs avec une requête payante contrôlée, puis le désactiver et vérifier le blocage — environnement contrôlé — dépend de T038 — preuve : une requête autorisée, aucune nouvelle requête après désactivation.
- [ ] T040 Préparer le déploiement, les alertes, le rollback et le briefing présidentiel ; ne déployer qu'après autorisation explicite — docs/workflow — dépend de T035-T039 — preuve : plan de release approuvé.

## Dependencies and completion

- T005-T008 construisent la base APInex.
- T009-T016 livrent le contrôle payant dans Tarifs et la politique APInex-only ; c'est le premier incrément fonctionnel prioritaire.
- T017-T021 livrent le contrôle financier et la capacité d'exécution sûre.
- T022-T027 livrent le pilotage par projets.
- T028-T031 livrent la mobilisation contrôlée des profils et skills.
- T032-T040 livrent le contrôle présidentiel et le rollout.
- Les tâches marquées [P] ne sont parallélisables qu'après réservation de fichiers distincts et confirmation qu'aucune PR active ne les touche.
- Aucun déploiement, merge, migration de production, activation de wallet ou appel payant réel n'est autorisé par cette liste seule.

## Execution log — 2027-01-01

- **T001–T004:** reservation recorded on implementation branch `feat/028-apinex-paid-model-governance`; all 54 files and 88 commits in PR #68 were inspected. The PR has shared-file and migration-history conflicts with current `main`. A coordination comment was posted; the PR owner has not responded yet. The President approved the specification and plan with « Vas-y ».
- **T005/T006 (partial):** fixed-endpoint APInex adapter and contract tests added in PR #89. Adapter uses `https://api.apinex.bond/v1`, Bearer authentication, `GET /models`, and `POST /chat/completions`. It is not yet registered in the shared adapter registry because that file overlaps PR #68.
- **T009:** fail-closed model-tier policy and tests added. Tests distinguish trusted catalogue `free` and `paid` tiers; the paid authorization defaults to false.
- **T011:** additive migration `030_apinex_model_authorization.sql` added with a separate singleton setting, default false. It has not been applied to any database.
- **T012 (partial):** President-only application service added with transactional persistence and audit event. Isolated service tests passed in CI.
- **T013 (partial):** isolated HTTP handler and tests added for `GET/PUT /api/admin/apinex-paid-model-authorization`; it is not yet registered in `src/server.mjs` because that file overlaps PR #68.
- **T015 (partial):** Tarifs page updated with a second control « Autoriser les modèles payants APInex », including loading/saving/error/success states and budget warnings. It calls the new endpoint, which remains unavailable until T013 is registered in the main server.
- **CI evidence:** isolated policy/migration, service, adapter (after usage-field correction), and route-handler commits passed GitHub Actions. An intermediate adapter run failed because the test expected camelCase usage fields; the adapter and test were corrected to the existing shared usage-normalizer contract, and subsequent runs passed. CI for the latest Tarifs UI + registry head `d124401e5d8b237e15ec876300ede9066eca98d4` is still running; do not claim the UI build passed until those checks finish.
- **Still blocked:** shared server route registration, adapter registration, APInex-only runtime enforcement and worker changes await PR #68 ownership/dependency reconciliation. No production migration, provider activation, deployment, merge, secret change or paid API request has been performed.

- **PR #68 reconciliation / PR #90:** user authorized selective reconciliation without merging. Created branch `reconcile/068-ecc-mcp-on-main` from current `main`; PR [#90](https://github.com/offstep/chapeau-de-paille-/pull/90) is draft. Original PR #68 branch remains untouched. PR #74 was confirmed merged into main before this branch was created.
- Ported ECC/MCP source, tests, specs and docs from PR #68; renumbered its migrations to 031–034 and added migration 035 for provider seeds, preserving main's existing migration history and APInex migration 030.
- APInex-only policy now blocks direct providers in mission runtime, agent text-generation tool validation, direct President conversations, and the legacy direct OpenAI response endpoint. APInex is registered as a fixed-origin adapter.
- Paid-model toggle persists independently from API pricing enforcement. **Paid execution remains fail-closed even when the President enables the toggle** until APInex wallet balance, project/global budget reservations, RPM/quota scheduling, and settlement/reconciliation are implemented. The Tarifs UI now explains this limitation.
- CI at earlier PR #90 heads caught 11–18 test failures, primarily because tests still referenced the original ECC migration path, direct-provider assumptions, and the mainline tool-runtime had not yet received PR #68's governed executor. Migration path and provider fixtures were corrected, and the governed executor was ported with APInex-only enforcement. Latest CI result pending.
- No merge, deployment, production migration, APInex secret update, provider activation, or paid API call was performed.

- **Latest exact-head validation:** PR #90 tested code head `a39e133c03b1f12495538274c249b61a20104e2d`: backend CI passed (292 passed, 0 failed, 2 skipped); dashboard integration checks passed. Pages artifact build completed on the PR event; no deployment ran.
- **PR cleanup:** PR #89 was closed as superseded by PR #90; its original branch remains unchanged. PR #90 remains draft and mergeable; no merge performed.
- **Remaining blockers:** APInex credential creation/test routes and full ECC/MCP server route registration remain unimplemented. The direct OpenAI response endpoint is intentionally disabled until an APInex-only gateway is wired. Paid inference stays fail-closed until wallet, project/global budget reservation, quota/RPM scheduler and settlement/reconciliation are complete.
