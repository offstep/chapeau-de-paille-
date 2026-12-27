# Plan d'implémentation — YouTube AI Studio

**Branche** : `022-youtube-ai-studio`  
**Spécification** : [spec.md](./spec.md)  
**Statut** : Draft — aucun code produit dans cette phase

## Résumé

Étendre l'onglet « Contenus » du Social Studio existant pour créer des Shorts IA en français, à destination exclusive de YouTube. Le chemin le plus léger sans GPU local consiste à appeler les Model APIs hébergées de RunPod : génération d'images-clés, animation Wan 2.2 I2V, synthèse vocale MiniMax, puis assemblage FFmpeg dans un worker CPU isolé. Les MP4 finaux sont conservés dans Vercel Blob et téléversés en privé sur YouTube après approbation.

Le dépôt officiel Wan2.2 est conservé comme référence du modèle ; le backend n'exécute pas le modèle sur le téléphone de l'utilisateur.

## Contexte technique

- Backend : Node.js 20+, modules ES.
- Base : Neon PostgreSQL.
- API HTTP : `src/server.mjs`.
- Social OAuth : `src/application/social-oauth-service.mjs`.
- Coffre de secrets : `src/integrations/secret-vault.mjs`.
- Frontend Social Studio : `dashboard-integration/overrides/src/pages/SocialStudio.tsx`.
- Contrat HTTP frontend : `dashboard-integration/overrides/src/services/http.ts`.
- Tests backend : `node --test`.
- Tests/build frontend : scripts de `dashboard-integration/overrides/package.json`.

## Gate constitutionnel et gouvernance

- [x] Utiliser le compte Président et l'autorisation serveur existante.
- [x] Réutiliser OAuth YouTube ; ne jamais exposer le refresh token.
- [x] Prévoir une confirmation humaine distincte pour les dépenses, l'upload privé et la publication publique.
- [x] Prévoir idempotence, réconciliation et journalisation des coûts.
- [ ] Définir un plafond partagé avant tout appel payant.
- [ ] Configurer les secrets et le stockage après approbation.
- [ ] Ne pas fusionner ni déployer sans autorisation explicite.

## Recherche et décisions techniques

| Sujet | Preuve / options | Décision proposée | Motif |
|---|---|---|---|
| Modèle vidéo | Dépôt officiel Wan2.2 : TI2V-5B prend en charge T2V/I2V 720p@24fps et demande au moins 24 Go VRAM. RunPod expose Wan 2.2 I2V 720p à l'API, 5 s à 0,30 USD, jusqu'à 15 s à 0,90 USD. | Utiliser l'API hébergée RunPod Wan 2.2 I2V. | Pas de GPU local, pas de serveur permanent ; prix par sortie connu. |
| Endpoint fal.ai | Les endpoints fal Wan2.2 5B consultés annoncent leur retrait le 4 janvier 2027. | Ne pas dépendre de ces endpoints. | Retrait imminent par rapport au 27 décembre 2026. |
| Images-clés | RunPod Model APIs propose des modèles image, dont Flux Schnell. | Générer une image-clé par scène, puis l'animer avec Wan 2.2 I2V. | L'endpoint Wan2.2 hébergé documenté est I2V et exige une image. |
| Voix française | RunPod expose MiniMax Speech 02 HD à 0,05 USD/1 000 caractères ; MiniMax Speech 02 HD annonce la prise en charge du français. | Générer une narration française, tester et faire valider un échantillon. | Coût bas et pas de GPU à gérer. |
| Rendu | FFmpeg est nécessaire pour concaténer scènes, voix et sous-titres. | Worker CPU isolé, avec timeout et scale-to-zero. | Évite d'exécuter FFmpeg lourd dans le navigateur mobile ou une fonction HTTP courte. |
| Stockage | Les URLs RunPod sont temporaires (7 jours). Aucune variable Blob n'est actuellement présente dans l'environnement backend. | Vercel Blob pour les MP4 finaux, après configuration de `BLOB_READ_WRITE_TOKEN`. | Éviter de perdre les médias après expiration des URLs fournisseur. |
| YouTube | Le scope `youtube.upload` est déjà demandé ; `videos.insert` accepte l'upload reprenable et le statut privé. | Téléverser en privé par défaut ; publier en public par une route distincte. | Évite une publication accidentelle. |
| Budget | `DIRECT_AI_MONTHLY_BUDGET_MICRO_USD=3000000` existe, avec une portée décrite comme « conversations IA directes » ; il ne couvre pas aujourd'hui les appels vidéo/audio. | Unifier texte, image, vidéo, voix et rendu sous un plafond mensuel partagé de 3 USD avant tout appel payant. | Ne pas créer silencieusement un deuxième budget de 3 USD. |

### Estimation indicative d'un Short de 30 secondes

Hypothèse de six scènes de 5 secondes :
- Wan 2.2 I2V : 6 × 0,30 USD = **1,80 USD**.
- MiniMax Speech 02 HD : environ 500 caractères × 0,05 USD / 1 000 = **0,025 USD**.
- Images-clés : quelques centimes selon le nombre et la résolution.
- LLM, rendu, stockage et éventuelles reprises : à mesurer et à inclure dans le devis final.

Cette estimation n'est pas une autorisation de dépense. Un Short de 60 secondes dépasserait déjà 3 USD pour les seuls clips Wan 2.2 I2V à ce tarif (12 × 0,30 USD = 3,60 USD), avant voix, images, texte et rendu. Le MVP doit donc viser 20–30 secondes tant que le plafond reste 3 USD.

## Architecture proposée

1. **Social Studio UI** — l'onglet « Contenus » devient un atelier YouTube : sujet, brief, script, storyboard, coût estimé, aperçu, validation.
2. **Application service** — `src/application/youtube-content-service.mjs` orchestre le cycle de vie et contrôle le rôle Président.
3. **Repository** — `src/repositories/youtube-content-repository.mjs` conserve jobs, scènes, coûts et états.
4. **Provider clients** — adaptateurs côté serveur pour RunPod Image, Wan2.2 I2V et MiniMax Speech ; clés uniquement en variables serveur.
5. **Renderer** — worker CPU FFmpeg pour assembler les scènes, la narration et les sous-titres ; retour d'un artefact MP4.
6. **Storage** — Vercel Blob pour conserver l'artefact et générer une URL de lecture contrôlée.
7. **YouTube publisher** — service dédié qui lit le secret OAuth chiffré, renouvelle le jeton si nécessaire et utilise l'upload reprenable.
8. **Budget/audit** — réservation atomique avant chaque appel, coût réel après retour fournisseur, rapprochement des timeouts, événement d'audit à chaque approbation/action.

## Modèle de données proposé

Migration à créer après convergence des migrations concurrentes :
- `youtube_content_jobs` : acteur, compte YouTube, sujet, langue, brief/script/storyboard, état, approbations, métadonnées vidéo YouTube, URL Blob et expiration.
- `youtube_content_scenes` : ordre, prompt, image-clé, sortie vidéo, durée et état de chaque scène.
- `media_generation_usage` : fournisseur, modèle, opération, identifiant de requête, coût estimé/réel, devise, état et horodatages.
- Réservation budgétaire mensuelle partagée, transactionnelle, couvrant les usages texte, image, vidéo, voix et rendu. Elle doit être conçue avec les tables `ai_usage_events` et `budget_ledger`, sans double comptabilisation.

La migration candidate est `019_youtube_content_pipeline.sql` ; vérifier le registre des migrations juste avant implémentation, car PR #47 porte déjà un fichier de migration 018 sur sa branche.

## Contrats API proposés

- `POST /api/youtube/content/jobs` — créer un brouillon à partir d'un sujet.
- `GET /api/youtube/content/jobs` — lister les projets.
- `GET /api/youtube/content/jobs/:id` — détail, étapes, coûts et aperçus.
- `POST /api/youtube/content/jobs/:id/approve-script` — approuver le script.
- `POST /api/youtube/content/jobs/:id/estimate` — calculer le devis sans appel fournisseur.
- `POST /api/youtube/content/jobs/:id/generate` — confirmer le devis et lancer les générations.
- `POST /api/youtube/content/jobs/:id/cancel` — annuler si aucun appel payant n'a été soumis.
- `POST /api/youtube/content/jobs/:id/upload-private` — téléverser en privé.
- `POST /api/youtube/content/jobs/:id/publish` — publier publiquement après confirmation distincte.

Toutes les routes sont Président-only, authentifiées côté serveur, bornées en taille, idempotentes et auditables.

## Fichiers pressentis

- `dashboard-integration/overrides/src/pages/SocialStudio.tsx` — interface de contenu YouTube.
- `dashboard-integration/overrides/src/services/http.ts` — types et méthodes API.
- `dashboard-integration/overrides/src/services/http.contract.ts` — tests du contrat HTTP.
- `src/application/youtube-content-service.mjs` — orchestration et validations.
- `src/repositories/youtube-content-repository.mjs` — persistance Neon.
- `src/integrations/runpod-model-api.mjs` — client sécurisé des modèles image/vidéo/voix.
- `src/integrations/youtube-video-publisher.mjs` — refresh OAuth et upload reprenable.
- `workers/media-renderer/` — worker CPU FFmpeg et tests de rendu.
- `migrations/019_youtube_content_pipeline.sql` — tables, index, contraintes et budget.
- `test/youtube-content-service.test.mjs`, `test/runpod-model-api.test.mjs`, `test/youtube-video-publisher.test.mjs`.
- `docs/youtube-ai-studio.md` — configuration, budget, stockage et runbook.

**Conflits de branches à surveiller :** plusieurs PR ouvertes (#21, #34, #47) touchent `src/server.mjs`. Le routeur doit être intégré après réexamen de leur état, avec un diff minimal ; aucun travail ne doit écraser ces modifications. Le fichier `SocialStudio.tsx` n'est touché par aucune des 14 PR ouvertes examinées.

## Stratégie de tests

- Unit tests : validation des entrées, machine à états, coût estimé, limite mensuelle, idempotence, approbations.
- Provider contract tests : réponses simulées RunPod, erreurs, timeouts, coûts et URL expirées ; aucun appel réseau réel.
- Integration tests : Neon transactions, réservation budgétaire concurrente, persistance des scènes et audit.
- YouTube tests : mock OAuth refresh, upload reprenable, confidentialité explicitement privée, publication distincte et absence de double upload.
- Renderer tests : vidéo 9:16, durée attendue, audio synchronisé, sous-titres, codecs.
- Frontend tests : parcours sujet → script → devis → génération → aperçu → upload privé → publication.
- Vérification finale : `npm run check`, `npm test`, `npm --prefix dashboard-integration/overrides run typecheck`, `npm --prefix dashboard-integration/overrides test`, `npm --prefix dashboard-integration/overrides run build`.

## Rollout, compatibilité et rollback

- Phase 1 : fonctionnalités désactivées tant que les secrets, stockage et budget partagé ne sont pas configurés.
- Phase 2 : tests de contrat avec fournisseurs simulés, puis un essai réel de très faible coût après autorisation.
- Phase 3 : pilote YouTube privé uniquement.
- Phase 4 : activation de la publication publique seulement après test séparé et approbation.
- Rollback : désactiver le flag du module, bloquer les nouvelles soumissions, conserver l'historique et rapprocher les jobs en cours. Ne jamais supprimer les vidéos déjà téléversées ni révoquer le compte YouTube automatiquement.

## Risques et atténuations

| Risque | Impact | Atténuation |
|---|---|---|
| Budget de 3 USD partagé non implémenté | Dépense supérieure à la limite attendue | Bloquer tout appel payant avant le budget atomique |
| Endpoint ou modèle retiré | Génération indisponible | Modèles et fournisseurs configurables, vérification périodique |
| URL média temporaire expirée | Perte de l'aperçu | Copier immédiatement dans Blob |
| Timeout après facturation | Double facturation | Idempotence et état à réconcilier |
| Upload YouTube public par défaut | Publication accidentelle | Forcer explicitement `privacyStatus=private` |
| Incompatibilité ratio 9:16 | Short inutilisable | Test d'acceptation du ratio et recadrage contrôlé |
| Fuite de secrets ou URL signées | Accès non autorisé | Secrets côté serveur, redaction des logs, URLs contrôlées |

## Sources techniques

- Wan2.2 officiel : https://github.com/Wan-Video/Wan2.2
- Wan2.2 TI2V-5B et exigences GPU : https://github.com/Wan-Video/Wan2.2/blob/main/README.md
- RunPod WAN 2.2 I2V 720p : https://docs.runpod.io/model-apis/models/wan-2-2-i2v
- RunPod MiniMax Speech 02 HD : https://docs.runpod.io/model-apis/models/minimax-speech
- RunPod Serverless pricing : https://docs.runpod.io/serverless/pricing
- YouTube videos.insert : https://developers.google.com/youtube/data/reference/rest/v3/videos/insert
- YouTube resumable upload : https://developers.google.com/youtube/data/guides/using_resumable_upload_protocol
- fal Wan2.2 endpoint (retrait annoncé le 4 janvier 2027) : https://fal.ai/models/fal-ai/wan/v2.2-5b/text-to-video/api


## Spec-Kit Analyze — 2026-12-27

Analyse croisée de `spec.md`, `plan.md`, `tasks.md`, `docs/constitution.md`, `.specify/memory/constitution.md`, du registre et des compétences de production disponibles.

| Sévérité | Constat | Preuve / conséquence | Action |
|---|---|---|---|
| **Bloquant** | Le plafond de 3 USD n'est pas un plafond global. | L'environnement production expose `DIRECT_AI_MONTHLY_BUDGET_MICRO_USD=3000000`, décrit comme limité aux conversations IA directes. Les coûts RunPod image/vidéo/voix ne sont pas couverts. | Implémenter une réservation budgétaire mensuelle partagée ou obtenir une allocation vidéo distincte avant tout appel payant. |
| **Bloquant** | Les secrets fournisseurs ne sont pas configurés. | Aucun `RUNPOD_API_KEY` ni `BLOB_READ_WRITE_TOKEN` n'a été trouvé dans les métadonnées d'environnement du backend. | Configuration par le propriétaire après approbation ; aucun secret dans le dépôt. |
| **Élevé** | Le stockage durable reste à configurer. | Les URLs de sortie RunPod expirent après sept jours ; Vercel Blob n'est pas encore configuré. | Valider Vercel Blob, la rétention et le nettoyage avant d'activer la génération. |
| **Élevé** | Le format 9:16 n'est pas confirmé sur l'endpoint Wan2.2 I2V hébergé. | La documentation expose un champ de taille mais ne garantit pas clairement le format vertical sur cet endpoint. | Ajouter un test de format ; recadrage FFmpeg contrôlé si nécessaire. |
| **Élevé** | Le coût du rendu FFmpeg et le mode de sortie du worker ne sont pas mesurés. | Aucun worker de rendu ni bucket n'existe dans le dépôt. | Tester le worker CPU et inclure son coût réel dans le devis. |
| **Moyen** | La qualité de la voix française n'a pas été écoutée. | MiniMax Speech 02 HD annonce le français, mais la voix RunPod retenue et son rendu ne sont pas encore validés. | Générer un échantillon court après autorisation et le faire approuver. |
| **Moyen** | La portée 30 s est une contrainte de coût, pas encore une préférence éditoriale confirmée. | Six clips Wan2.2 de 5 s coûtent environ 1,80 USD, avant voix, images, LLM, rendu et stockage ; 60 s dépasseraient 3 USD pour les seuls clips. | Conserver 20–30 s pour le prototype, revoir si le budget évolue. |
| **Moyen** | Le routeur serveur est partagé avec des PR concurrentes. | PR #21, #34 et #47 touchent `src/server.mjs`. | Revalider les branches et intégrer les routes avec un diff minimal après convergence. |
| **Moyen** | La règle éditoriale et les droits médias doivent être systématiques. | Le skill `content-production` sur la branche de PR #45 exige sources, droits médias et approbation humaine. | FR-016/FR-017 ont été ajoutées à la spec ; réutiliser ce skill sans modifier PR #45. |
| **Faible** | Les coûts exacts peuvent changer. | Les tarifs API sont variables et les endpoints peuvent être retirés. | Recalculer un devis juste avant chaque job ; ne jamais figer les prix dans le code. |

### Résultat de l'analyse

- Couverture des histoires US1–US5 : présente dans les exigences et les tâches.
- Couverture des contrôles de publication privée/publique : présente.
- Couverture de l'idempotence et de la réconciliation des timeouts : présente.
- Garde-fous de faits et de droits : ajoutés à la spec après lecture du skill `content-production`.
- Gaps bloquants : plafond budgétaire partagé, secrets RunPod/Blob et stockage durable.
- Aucun changement de périmètre ou de gouvernance n'a été appliqué silencieusement.
- Aucun appel fournisseur payant, aucune mutation de production, aucun changement de secret, aucun déploiement.

### Skills et méthode utilisés

- Spec-Kit : constitution, specify, plan, tasks, analyze et converge.
- Open Agent Skills : compétence GitHub pertinente consultée pour les opérations de dépôt.
- Skill `content-production` de PR #45 consulté comme référence éditoriale ; PR #45 laissée intacte.
- Aucun skill sans rapport avec la génération vidéo/YouTube n'a été forcé dans le workflow.


## Spec-Kit Converge — 2026-12-27

La convergence code-versus-spec est **différée volontairement** : ce PR ne contient aucun code applicatif ni migration, conformément à la phase de spécification. Il serait incorrect de déclarer les critères fonctionnels réalisés ou de revendiquer des tests d'intégration.

- État observé : spécification, plan et tâches présents ; aucune implémentation des US1–US5.
- Gaps : toutes les tâches d'implémentation des phases 1–5 restent ouvertes ; les bloqueurs budgétaires et secrets sont listés dans l'analyse.
- Actions de convergence ajoutées : T028–T030 dans `tasks.md`, à exécuter après implémentation et après autorisation des tests réels.
- Tests applicatifs/CI : non exécutés, car seuls des fichiers Markdown sont modifiés.
- Statut : draft PR #55 pour revue ; aucune fusion ni publication.
