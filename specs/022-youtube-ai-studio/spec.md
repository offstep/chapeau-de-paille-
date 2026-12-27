# Spécification fonctionnelle — YouTube AI Studio

**Branche** : `022-youtube-ai-studio`  
**Date** : 2026-12-27  
**Statut** : Draft — revue du Président requise  
**Autorité d'approbation** : Président

## Problème et résultat attendu

Le Social Studio sait déjà connecter une chaîne YouTube et afficher les comptes sociaux, mais son onglet « Contenus » est encore un espace vide. L'utilisateur doit pouvoir donner un sujet à Chapeau de Paille et obtenir un Short vertical en français, prêt à relire puis à envoyer sur sa chaîne YouTube, sans posséder de GPU.

Le pipeline doit être observable, réversible avant publication et soumis à des limites de dépenses strictes.

## Périmètre

### Inclus

- YouTube est l'unique destination de publication de cette fonctionnalité.
- Saisie d'un sujet, d'un angle, d'une durée cible et d'une langue (français par défaut), avec une audience initiale francophone curieuse d'IA (débutants à intermédiaires), modifiable.
- Recherche documentaire avec sources vérifiables, script, titre, description, appel à l'action et storyboard.
- Création d'images-clés, animation des scènes avec Wan 2.2 Image-to-Video, narration française par synthèse vocale, sous-titres et assemblage MP4 vertical.
- Appels de génération via API hébergées : aucun GPU local ni serveur GPU permanent.
- Aperçu du résultat, téléchargement et historique des projets.
- Téléversement YouTube en mode privé par défaut ; passage en public uniquement après une action distincte et une confirmation explicite.
- Contrôle des faits, des droits médias et de la cohérence éditoriale avant diffusion.\n- Estimation du coût avant génération, réservation budgétaire, suivi du coût réel et arrêt si le plafond autorisé serait dépassé.
- Journaux d'audit sans secrets ni URL temporaires sensibles.

### Exclus

- Facebook, Instagram, TikTok, LinkedIn et toute publication multi-réseaux.
- Publication publique automatique ou programmation autonome.
- Commentaires, réponses, direct messages et modération.
- Génération longue durée, livestream, monétisation et promesses de revenus.
- Hébergement d'un GPU sur le téléphone ou l'ordinateur de l'utilisateur.
- Déploiement ou dépense réelle sur RunPod avant configuration des secrets et approbation du premier essai payant.

## Décisions de conception déjà étayées

1. **Modèle vidéo** : utiliser l'API hébergée RunPod WAN 2.2 I2V 720p, qui accepte une image source et un prompt de mouvement. Les scènes nécessitent donc une image-clé générée en amont. Le dépôt officiel Wan2.2 reste la référence du modèle.
2. **Images-clés** : utiliser une API d'image hébergée à faible coût, avec un adaptateur remplaçable.
3. **Voix** : évaluer MiniMax Speech 02 HD via RunPod pour la narration française ; un échantillon français doit être écouté et validé avant d'activer la production en série.
4. **Assemblage** : FFmpeg dans un processus de rendu isolé, pas dans le navigateur mobile.
5. **Publication** : réutiliser le compte YouTube déjà connecté et son scope `youtube.upload`. Toute insertion doit renseigner explicitement `status.privacyStatus = "private"` ; ne jamais dépendre de la valeur par défaut de l'API.
6. **Budget** : aucune génération payante ne peut être lancée tant qu'un plafond mensuel partagé et transactionnel n'englobe pas les coûts LLM, images, vidéos, voix et rendu.

Le modèle Wan 2.2 5B officiel prend en charge la génération texte/image vers vidéo en 720p à 24 FPS et nécessite au moins 24 Go de VRAM pour l'inférence indiquée par le dépôt. Le service hébergé évite à l'utilisateur de fournir cette carte graphique.

## Histoires utilisateur et critères d'acceptation

### US1 — Préparer un contenu à partir d'un sujet (Priorité P1)

En tant que Président, je veux saisir un sujet et obtenir un brief, un script et un storyboard sourcés afin de contrôler le contenu avant toute dépense de génération.

**Test indépendant :**
- Étant donné un sujet en français, quand je demande un brouillon, alors le système retourne un angle, une accroche, un script, un titre, une description et une liste de sources.
- Étant donné une affirmation non vérifiée, quand le brief est produit, alors elle est sourcée, nuancée ou signalée comme non vérifiée.
- Étant donné un brouillon, alors aucun appel vidéo/TTS payant ni aucune publication n'est déclenché automatiquement.

### US2 — Générer un Short avec Wan 2.2 (Priorité P1)

En tant que Président, je veux transformer le storyboard approuvé en scènes vidéo, narration et sous-titres afin d'obtenir un MP4 vertical.

**Test indépendant :**
- Étant donné un storyboard approuvé et un budget suffisant, quand je confirme le devis, alors le système crée des jobs asynchrones traçables pour les images-clés, Wan 2.2, la voix et le rendu.
- Étant donné un budget insuffisant, alors aucun fournisseur payant n'est appelé.
- Étant donné une réponse fournisseur ambiguë ou un timeout après soumission, alors le job est marqué à réconcilier et n'est jamais relancé automatiquement avec une nouvelle requête payante.
- Étant donné un résultat disponible, alors un aperçu MP4 vertical et ses sous-titres sont présentés avec le coût réel et les avertissements éventuels.

### US3 — Envoyer un brouillon privé sur YouTube (Priorité P1)

En tant que Président, je veux envoyer le MP4 approuvé sur la chaîne YouTube comme vidéo privée afin de vérifier le résultat dans YouTube avant toute diffusion publique.

**Test indépendant :**
- Étant donné une vidéo prête, quand je confirme « Envoyer en privé », alors l'API YouTube reçoit un téléversement reprenable avec les métadonnées validées et `privacyStatus=private`.
- Étant donné un échec ou une interruption réseau, alors l'état du téléversement est conservé et aucune seconde insertion n'est lancée sans réconciliation.
- Étant donné une vidéo privée, alors elle ne devient jamais publique sans une action distincte, explicite et auditée.

### US4 — Publier publiquement après validation (Priorité P2)

En tant que Président, je veux confirmer séparément la mise en public afin d'éviter toute publication accidentelle.

**Test indépendant :**
- Étant donné une vidéo privée, quand je confirme explicitement sa publication, alors le statut YouTube est modifié et l'identifiant/URL sont enregistrés.
- Étant donné une simple génération ou un téléversement privé, alors aucune publication publique ne se produit.

### US5 — Suivre les coûts et les résultats (Priorité P2)

En tant que Président, je veux consulter les coûts par étape et l'état des jobs afin de maîtriser le budget et diagnostiquer les échecs.

**Test indépendant :**
- Chaque appel fournisseur possède une référence idempotente, un coût estimé, un coût réel quand disponible et un état.
- Le total mensuel partagé ne peut jamais dépasser le plafond approuvé.
- Les coûts vidéo et audio sont distingués des coûts de génération de texte.

## Exigences fonctionnelles

- **FR-001** : le pipeline de contenu ne doit proposer que YouTube comme destination.
- **FR-002** : l'API doit exiger un compte Président actif pour créer, modifier, générer, téléverser ou publier un contenu.
- **FR-003** : chaque contenu doit conserver sujet, langue, angle, script, storyboard, sources, statut et historique des approbations.
- **FR-004** : le système doit distinguer brouillon, script approuvé, génération en cours, prêt à relire, téléversé privé, publié, échoué, annulé et à réconcilier.
- **FR-005** : le modèle Wan 2.2 doit être appelé côté serveur via un adaptateur fournisseur ; aucune clé RunPod ne doit parvenir au navigateur.
- **FR-006** : les images-clés, vidéos et voix doivent être téléchargées ou transférées vers le stockage retenu avant expiration des URL temporaires fournisseur.
- **FR-007** : les appels payants doivent être précédés d'une estimation et d'une réservation budgétaire atomique.
- **FR-008** : la limite mensuelle de dépenses doit couvrir ensemble texte, images, vidéo, voix et rendu ; aucun sous-budget vidéo additionnel ne doit être créé silencieusement.
- **FR-009** : toute réponse fournisseur ambiguë doit bloquer les nouvelles soumissions jusqu'à réconciliation.
- **FR-010** : le rendu final doit être vertical 9:16, compatible avec un Short, avec audio et sous-titres synchronisés.
- **FR-011** : le téléversement YouTube doit utiliser le protocole reprenable et renseigner explicitement la confidentialité privée.
- **FR-012** : la publication publique doit être une opération distincte, avec confirmation explicite et audit.
- **FR-013** : les logs ne doivent contenir ni clés API, ni jetons OAuth, ni URL signées de médias, ni scripts complets privés.
- **FR-014** : l'utilisateur doit pouvoir annuler un job avant soumission au fournisseur ; après soumission, l'annulation doit être présentée comme best-effort et le coût réel doit être rapproché.
- **FR-015** : les URL temporaires et médias intermédiaires doivent avoir une politique de rétention et d'effacement documentée.\n- **FR-016** : chaque affirmation factuelle du script doit être liée à une source ; une affirmation sans source doit être retirée, nuancée ou marquée comme non vérifiée.\n- **FR-017** : chaque média doit avoir une provenance et des droits suffisants ; bloquer la publication si les droits sur images, vidéos, musique, voix ou témoignages ne sont pas établis. Ne jamais cloner une voix sans consentement explicite ni fabriquer de témoignage.

## Sécurité, permissions et gouvernance

- **Rôle** : Président actif uniquement pour les opérations sensibles du Social Studio.
- **Approbation** : approbation du script avant génération ; confirmation du devis avant appels payants ; validation du MP4 avant téléversement privé ; confirmation distincte avant publication publique.
- **Secrets** : `RUNPOD_API_KEY` et `BLOB_READ_WRITE_TOKEN` côté serveur uniquement. Aucun secret dans Git, logs ou réponses API.
- **Données** : jetons YouTube restent dans le coffre AES-256-GCM existant. Le service de publication doit renouveler l'accès avec le refresh token stocké, sans l'exposer.
- **Droits et sécurité éditoriale** : ne pas utiliser de musique, image, vidéo, voix, marque ou témoignage sans droits/autorisation suffisants ; éviter les contenus trompeurs et faux témoignages.\n- **Audit** : enregistrer acteur, projet, modèle, fournisseur, estimation, coût réel, références de requête, approbations et identifiant vidéo YouTube.
- **Arrêt** : le Président peut suspendre la génération et la publication ; les jobs non soumis sont annulés et les jobs déjà soumis sont réconciliés sans relance automatique.

## Données et intégrations

- Réutiliser `social_accounts` et le coffre-fort OAuth existant pour le compte YouTube.
- Créer un registre durable de projets/jobs de contenu et de consommations fournisseurs.
- Réutiliser `budget_ledger` et `ai_usage_events` uniquement après définition d'une règle de rapprochement cohérente ; ne pas confondre le plafond existant des conversations IA directes avec un plafond global.
- Fournisseurs envisagés : RunPod Model APIs (Wan 2.2 I2V, MiniMax Speech, génération d'images) et Vercel Blob pour conserver les MP4 finaux.
- YouTube Data API v3 : `videos.insert` avec téléversement reprenable ; `status.privacyStatus` explicitement défini.

## Cas limites et échecs

- API RunPod indisponible, quota insuffisant, solde épuisé ou modèle retiré.
- Résultat fournisseur réussi mais réponse perdue ; coût connu ou inconnu.
- URL vidéo/audio expirée avant téléchargement.
- Génération partielle : certaines scènes existent, d'autres échouent.
- Fichier trop volumineux, codec invalide, audio désynchronisé ou ratio non conforme.
- Refresh token YouTube absent/révoqué ou scope `youtube.upload` manquant.
- Upload YouTube interrompu ; statut YouTube incertain.
- Double clic sur « Générer », « Envoyer en privé » ou « Publier ».
- Le plafond global est atteint pendant une séquence de plusieurs scènes.
- L'API vidéo ne prend pas en charge le ratio vertical demandé.

## Critères de réussite

- **SC-001** : un sujet approuvé peut être transformé en script, storyboard et MP4 vertical sans GPU local.
- **SC-002** : aucun appel payant n'est exécuté sans devis approuvé et réservation budgétaire.
- **SC-003** : le total mensuel partagé reste inférieur ou égal au plafond approuvé.
- **SC-004** : aucune vidéo n'est publique sans action de publication explicite.
- **SC-005** : les opérations fournisseur et YouTube sont idempotentes ou bloquées pour réconciliation en cas d'incertitude.
- **SC-006** : les secrets ne sont jamais exposés dans le navigateur, les logs ou les commits.

## Hypothèses et points à confirmer

- [NEEDS CLARIFICATION] Le plafond de 3 USD actuellement configuré est décrit comme un plafond mensuel des conversations IA directes. Confirmer qu'il doit devenir le plafond mensuel partagé de toutes les dépenses IA, vidéo et audio, plutôt que créer un budget séparé.
- [NEEDS CLARIFICATION] Confirmer Vercel Blob comme stockage permanent des MP4 finaux ; aucune variable Blob n'est actuellement configurée.
- [NEEDS CLARIFICATION] Confirmer le rendu vocal français MiniMax Speech 02 HD après un échantillon court.
- [NEEDS CLARIFICATION] Valider le support effectif du ratio 9:16 par l'endpoint Wan 2.2 I2V hébergé ; sinon prévoir recadrage contrôlé.
- Les URL de sortie RunPod sont temporaires (7 jours selon la documentation) : les fichiers doivent être copiés immédiatement dans le stockage durable retenu.\n- Le skill `content-production` (PR #45 en attente, utilisé comme référence sans modifier cette PR) définit les contrôles éditoriaux, de droits et d'approbation humaine à respecter.
