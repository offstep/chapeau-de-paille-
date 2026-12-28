# Tâches — YouTube AI Studio

**Prérequis** : approbation de `spec.md` et revue de `plan.md`.  
**Statut** : planification uniquement ; aucune tâche d'implémentation n'est commencée.

## Phase 0 — Découverte et Spec-Kit

- [x] T001 Auditer le dépôt, AGENTS.md, le registre de travail et les 14 PR ouvertes — `agents/WORK_REGISTRY.md` — preuves consignées dans le registre.
- [x] T002 Lire les skills Spec-Kit specify/plan/tasks/analyze/implement/converge et le skill GitHub pertinent — `.agents/skills/` — instructions appliquées.
- [x] T003 Examiner Social Studio, OAuth YouTube, coffre de secrets, migrations et contrats frontend — fichiers cités dans `plan.md` — aucun code modifié.
- [x] T004 Vérifier Wan2.2, RunPod, TTS, prix, URLs temporaires et YouTube resumable upload — sources listées dans `plan.md`.
- [x] T005 Rédiger spec, plan et tâches — `specs/022-youtube-ai-studio/` — revue requise.
- [ ] T006 Faire approuver la portée, le plafond de dépenses partagé et les choix stockage/voix — approbation du Président — aucune dépense avant cette étape.

## Phase 1 — Préparation et fondations (après approbation)

- [ ] T007 Réconcilier les PR concurrentes et réserver la portée d'implémentation dans le registre — `agents/WORK_REGISTRY.md` — aucun fichier serveur partagé modifié sans vérification.
- [ ] T008 Définir et tester le budget mensuel partagé texte + image + vidéo + voix + rendu — `src/ai/`, migration à confirmer — tests de concurrence et dépassement.
- [ ] T009 Ajouter la migration des projets, scènes, usages fournisseurs et réservations — `migrations/019_youtube_content_pipeline.sql` — migration up/down ou procédure de rollback documentée.
- [ ] T010 Créer les contrats de domaine et états de jobs — `src/domain/youtube-content.mjs` — tests unitaires de transitions.
- [ ] T011 Ajouter les tests des API et des permissions avant implémentation — `test/youtube-content-service.test.mjs` — refus 401/403/400/409/429 vérifiés.

## Phase 2 — Préparation du contenu (US1)

- [ ] T012 Ajouter la création de brief, script, sources et storyboard — `src/application/youtube-content-service.mjs` — test indépendant US1.
- [ ] T013 Ajouter l'interface de sujet, script et validation — `dashboard-integration/overrides/src/pages/SocialStudio.tsx` — test UI.
- [ ] T014 Ajouter les méthodes API frontend et contrats — `dashboard-integration/overrides/src/services/http.ts`, `http.contract.ts` — tests HTTP.

## Phase 3 — Génération vidéo et audio (US2)

- [ ] T015 Ajouter les clients RunPod image, Wan2.2 I2V et MiniMax Speech — `src/integrations/runpod-model-api.mjs` — tests simulés, aucun appel réel.
- [ ] T016 Ajouter la réservation et le règlement des coûts par étape — repository et budget partagé — test d'absence d'appel lorsque le budget est insuffisant.
- [ ] T017 Ajouter le worker FFmpeg et l'assemblage vertical — `workers/media-renderer/` — test MP4 9:16, audio et sous-titres.
- [ ] T018 Ajouter l'aperçu et l'historique des médias — UI Social Studio — URL expirée et accès non autorisé testés.

## Phase 4 — Publication YouTube contrôlée (US3, US4)

- [ ] T019 Ajouter le renouvellement OAuth serveur depuis le coffre chiffré — `src/integrations/youtube-video-publisher.mjs` — aucun jeton dans les réponses/logs.
- [ ] T020 Ajouter l'upload reprenable avec confidentialité privée forcée — service YouTube — test `privacyStatus=private` et idempotence.
- [ ] T021 Ajouter la publication publique comme opération distincte — service/API/UI — confirmation explicite et audit vérifiés.
- [ ] T022 Ajouter les événements d'audit et le runbook — `docs/youtube-ai-studio.md` — aucune donnée secrète dans les logs.

## Phase 5 — Convergence et livraison

- [ ] T023 Exécuter les tests backend ciblés, `npm run check` et `npm test` — rapport CI.
- [ ] T024 Exécuter typecheck, tests et build frontend — rapport CI.
- [ ] T025 Exécuter Spec-Kit analyze puis converge — gaps classés et documentés.
- [ ] T026 Ouvrir une PR draft et demander revue — aucun merge.
- [ ] T027 Déployer uniquement après autorisation explicite — validation production et test réel avec dépense plafonnée.

## Dépendances et approbations

- T006 bloque toutes les tâches 007–027.
- Le secret `RUNPOD_API_KEY` et `BLOB_READ_WRITE_TOKEN` doivent être configurés côté serveur par le propriétaire du projet ; ne jamais les committer.
- Le plafond mensuel existant de 3 USD concerne les conversations IA directes. La politique partagée doit être validée et implémentée avant tout appel fournisseur payant.
- Les endpoints fal Wan2.2 examinés annoncent un retrait le 4 janvier 2027 ; ils ne doivent pas être la dépendance de production.
- La PR #47 contient déjà une migration 018 sur sa branche ; vérifier le numéro et l'ordre de migration juste avant implémentation.
- Les PR #21, #34 et #47 modifient `src/server.mjs` ; réexaminer leurs changements avant d'intégrer les nouvelles routes.
- Les uploads YouTube privés et les publications publiques sont deux actions distinctes. L'approbation d'une génération ne vaut pas approbation d'upload ni de publication.


## Phase 6 — Convergence post-implémentation (à exécuter après les phases 1–5)

- [ ] T028 Comparer chaque FR/US de `spec.md` au code et aux tests réels — rapport de convergence avec gaps classés missing/partial/contradictory/unrequested.
- [ ] T029 Vérifier un job réel de bout en bout après autorisation : coût réel, URL média, rendu 9:16, voix française, upload privé et statut YouTube.
- [ ] T030 Vérifier qu'aucune publication publique, dépense hors plafond, fuite de secret ou diffusion vers un autre réseau n'a eu lieu ; archiver les preuves de validation.

