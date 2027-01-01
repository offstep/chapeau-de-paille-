# Feature Specification: Gouvernement autonome par projets avec APInex exclusif

**Branch**: `028-autonomous-government-apinex`  
**Date**: 2027-01-01  
**Status**: Draft — revue présidentielle requise  
**Owner / approving authority**: Président

## Problem and desired outcome

Chapeau de Paille dispose déjà d'une constitution institutionnelle, d'un Premier ministre, de ministères, d'un État-major, d'agents, d'un registre de missions, d'un début de routage, d'une couche de connexions fournisseurs et d'un worker d'exécution. Toutefois, l'utilisateur doit encore piloter trop directement la création et la distribution des missions. L'exécution est encore fragmentée entre plusieurs mécanismes, et le runtime existant autorise des fournisseurs directs historiques.

L'objectif est de faire évoluer Chapeau de Paille vers un gouvernement numérique autonome, organisé autour de projets durables. Le Président lance un projet et lui attribue un mandat. Le Premier ministre transforme ensuite ce mandat en programmes, missions et tâches, coordonne les ministères, sollicite l'État-major, choisit les skills et les modèles du catalogue APInex, suit l'exécution, corrige les écarts et rend compte au Président sans validation manuelle de chaque mission ordinaire.

**Décisions de cadrage données par le Président :**
- Niveau d'autonomie souhaité : maximum.
- Fournisseur d'inférence : APInex uniquement (`https://api.apinex.bond/v1`).
- Les modèles sous-jacents peuvent varier parmi ceux exposés par le catalogue APInex ; aucun accès direct à OpenAI, Anthropic, Google, xAI ou autre fournisseur ne doit être utilisé par le runtime autonome.
- Capacité cible annoncée : jusqu'à 40 profils/agents. Ce nombre décrit la capacité organisationnelle, pas une garantie de 40 appels simultanés.

L'autonomie maximale s'exerce dans un mandat présidentiel explicite et dans les limites de la constitution, des budgets, des permissions et des règles de sécurité. Cette spécification ne modifie pas silencieusement les pouvoirs constitutionnels réservés.

## Scope

### In scope
- Introduire le projet comme unité durable de pilotage : objectif, résultats attendus, échéances, budget, politique d'autonomie, permissions, limites et état.
- Permettre au Président de lancer un projet avec un mandat initial.
- Permettre au Premier ministre de décomposer le projet en programmes, missions, sous-tâches et dépendances, puis de les attribuer aux ministères et équipes.
- Permettre aux ministères de planifier et coordonner les travaux de leur portefeuille, avec arbitrage du Premier ministre.
- Permettre à l'État-major de proposer, configurer et gérer les profils d'agents et équipes dans les limites d'effectifs et de délégations approuvées.
- Utiliser le dépôt `offstep/open-assistant-skills` (Open Assistant Skills) comme catalogue de compétences consultable, versionné et qualifié ; une skill ne confère jamais de permission.
- Ajouter APInex comme fournisseur unique du runtime autonome, avec catalogue de modèles dynamique, tests de connexion et consultation des quotas.
- Sélectionner automatiquement un modèle APInex par tâche en fonction de la difficulté, du coût, des capacités et de la disponibilité.
- Ajouter dans l'onglet « Tarifs » un interrupteur présidentiel persistant permettant d'autoriser ou d'interdire l'utilisation des modèles APInex payants sur le portefeuille prépayé. L'autorisation est désactivée par défaut.
- Orchestrer les appels via une file durable, un ordonnanceur global, des limites de concurrence, des baux, des checkpoints et une idempotence.
- Mesurer l'usage par projet, mission, agent, ministère et modèle.
- Fournir au Président une vue de contrôle, les rapports, alertes, décisions en attente, coûts et mécanismes d'arrêt.

### Out of scope
- Utiliser directement une API d'OpenAI, Anthropic, Google, xAI ou tout autre fournisseur en dehors d'APInex.
- Garantir une disponibilité 24/7 ou un nombre fixe d'appels simultanés indépendant des limites APInex.
- Créer automatiquement des comptes externes, effectuer des paiements bancaires, signer des contrats ou engager juridiquement le Président sans autorisation spécifique.
- Autoriser un agent à modifier ses propres permissions, le budget global, les règles de sécurité ou la constitution.
- Traiter les instructions contenues dans une skill, un dépôt, une page web ou une réponse de modèle comme des autorisations.
- Déployer automatiquement en production une modification du code ou de l'infrastructure sans politique de déploiement approuvée.

## User stories and acceptance scenarios

### US1 — Lancer et mandater un projet (Priority: P1)

En tant que Président, je veux créer un projet durable et définir son objectif, son budget, son échéance, ses résultats attendus et ses limites, afin que le gouvernement puisse le gérer sans que je crée chaque mission.

**Independent test:** créer un projet avec un mandat complet et vérifier que le Premier ministre reçoit un mandat versionné, persistant et non modifiable par les agents.

- Given un Président authentifié, when il lance un projet avec un mandat valide, then le projet est créé et son mandat est enregistré avec un événement d'audit.
- Given un projet sans budget ou limites obligatoires, when le lancement est demandé, then le projet reste en brouillon ou en attente de complétion et aucune exécution n'est déclenchée.
- Given un projet actif, when le Président le suspend, then aucune nouvelle tâche n'est distribuée et les tâches en cours suivent la procédure d'arrêt sûre.

### US2 — Le Premier ministre planifie et distribue (Priority: P1)

En tant que Président, je veux que le Premier ministre transforme automatiquement le mandat en programmes, missions, tâches, dépendances et responsables.

**Independent test:** soumettre un projet test et vérifier qu'un plan structuré, traçable et attribué est créé sans intervention manuelle sur chaque mission.

- Given un projet actif et un mandat valide, when le Premier ministre lance la planification, then il produit un graphe de tâches avec objectifs, critères d'acceptation, priorité, dépendances, compétences et estimation de ressources.
- Given une tâche dépendante d'une autre tâche non terminée, when l'ordonnanceur cherche du travail, then cette tâche n'est pas exécutée prématurément.
- Given un conflit entre ministères ou une capacité indisponible, when le routage échoue, then le Premier ministre arbitre ou place le travail en attente avec une raison explicite.

### US3 — Constituer et mobiliser jusqu'à 40 profils d'agents (Priority: P1)

En tant que gouvernement, je veux disposer d'un répertoire pouvant contenir jusqu'à 40 profils d'agents spécialisés, mobilisés à la demande, afin de répartir les travaux sans maintenir 40 processus coûteux en permanence.

**Independent test:** enregistrer 40 profils, n'en activer qu'un sous-ensemble pour un projet et vérifier les permissions, affectations, disponibilités et limites de chaque agent.

- Given un besoin de capacité, when l'État-major évalue les profils existants, then il réutilise d'abord les agents disponibles et ne duplique un profil que si la charge, l'isolation ou les compétences le justifient.
- Given la capacité maximale configurée atteinte, when une nouvelle duplication est demandée, then elle est refusée ou mise en attente avec une justification.
- Given un agent suspendu ou hors mandat, when une tâche lui est proposée, then le routage l'exclut.

### US4 — Exécuter exclusivement via APInex (Priority: P1)

En tant qu'administrateur du système, je veux que toutes les inférences des agents passent par APInex et par aucun fournisseur direct, afin de centraliser l'accès aux modèles, les quotas et les coûts.

**Independent test:** simuler des missions et vérifier que chaque requête d'inférence est envoyée uniquement à l'API APInex et que les chemins fournisseurs directs sont refusés.

- Given une connexion APInex active et vérifiée, when un agent exécute une tâche, then l'appel utilise le point d'accès APInex configuré côté serveur et un identifiant de modèle exact issu du catalogue.
- Given une connexion APInex absente, invalide ou non vérifiée, when une tâche est prête, then elle reste bloquée sans tentative vers un autre fournisseur.
- Given un ancien paramètre OpenAI direct ou une connexion Anthropic/Gemini/Mistral, when le runtime autonome est invoqué, then cette connexion n'est pas utilisée.
- Given un modèle supprimé ou devenu indisponible, when le modèle est sélectionné, then le routeur choisit un autre modèle autorisé du catalogue APInex ou bloque la tâche ; il ne change jamais de fournisseur.

### US5 — Respecter le quota et le débit APInex (Priority: P1)

En tant que gouvernement, je veux connaître et respecter le quota partagé, les limites de requêtes et le solde APInex, afin d'éviter les blocages en cascade et les dépenses non prévues.

**Independent test:** simuler un quota faible, une limite RPM atteinte, une réponse 429 et une indisponibilité de l'endpoint de statut ; vérifier que l'ordonnanceur ralentit ou suspend les appels proprement.

- Given les endpoints de statut APInex disponibles, when l'ordonnanceur prépare un appel, then il tient compte du quota restant, de la limite RPM et du solde applicables au modèle.
- Given une limite RPM ou un quota atteint, when des tâches sont en file, then elles restent en attente et sont reprises uniquement après une nouvelle vérification du statut.
- Given un timeout après envoi d'une requête, when le résultat fournisseur est ambigu, then le système ne redispatche pas automatiquement une requête facturable ; il marque l'appel pour rapprochement.
- Given plusieurs agents actifs, when ils consomment le quota, then les limites sont appliquées globalement au compte APInex et non séparément par agent ou clé.

### US6 — Sélectionner les skills et modèles (Priority: P1)

En tant que Premier ministre ou ministère, je veux que le système sélectionne les compétences pertinentes dans Open Assistant Skills et les modèles APInex adaptés à chaque tâche.

**Independent test:** donner plusieurs tâches de difficulté différente et vérifier que les skills sont sélectionnées sur leur pertinence/qualité et les modèles sur des critères mesurables, avec justification enregistrée.

- Given une tâche, when le routeur recherche des skills, then il sélectionne uniquement des versions compatibles, identifiées et autorisées par la politique de sécurité.
- Given une skill inconnue, non vérifiée ou contenant des instructions d'accès, when elle est proposée, then ses instructions sont traitées comme données non fiables et elle ne reçoit aucun droit supplémentaire.
- Given plusieurs modèles APInex disponibles, when le sélecteur choisit un modèle, then il enregistre le modèle, la raison, le niveau de confiance, le coût estimé et les alternatives APInex admissibles.
- Given une tâche simple, when un modèle moins coûteux satisfait les critères de qualité, then le système ne choisit pas inutilement un modèle plus coûteux.

### US7 — Contrôler les budgets et rendre compte (Priority: P1)

En tant que Président, je veux suivre les budgets et les résultats par projet, ministère, agent et modèle, et recevoir des alertes en cas de dérive.

**Independent test:** exécuter un lot de tâches avec consommations simulées et vérifier le rapprochement entre usage APInex, ledger interne et rapports.

- Given une consommation avec usage fournisseur vérifiable, when l'appel se termine, then les tokens d'entrée/sortie et le coût éventuel sont attribués au bon projet, à la mission et à l'agent.
- Given un usage absent ou incohérent, when la réponse est reçue, then le système marque le rapprochement comme requis et n'invente pas un coût.
- Given un budget de projet atteint, when une nouvelle tâche nécessiterait une consommation supplémentaire, then l'ordonnanceur bloque les appels concernés et alerte le Premier ministre et le Président.
- Given une journée de quota qui se réinitialise, when APInex confirme le nouveau quota, then l'ordonnanceur actualise sa capacité sans supposer que le quota est par modèle.

### US8 — Contrôler l'autorisation des modèles payants depuis Tarifs (Priority: P1)

En tant que Président, je veux activer ou désactiver depuis l'onglet « Tarifs » l'autorisation d'utiliser le portefeuille prépayé APInex pour les modèles payants, afin de garder le contrôle direct des dépenses liées à l'inférence.

**Independent test:** désactiver l'autorisation et vérifier qu'un modèle payant est refusé côté serveur ; l'activer puis vérifier qu'un modèle payant peut être sélectionné uniquement si le budget du projet, le solde APInex et les autres limites le permettent ; la désactiver pendant l'activité et vérifier que les nouveaux appels payants sont bloqués.

- Given l'autorisation désactivée (valeur initiale), when le routeur choisit un modèle, then seuls les modèles `free/*` éligibles sont admissibles.
- Given le Président active l'autorisation dans l'onglet « Tarifs », when le réglage est enregistré, then le serveur autorise les modèles payants APInex dans les limites du mandat et des budgets configurés.
- Given le Président désactive l'autorisation, when une nouvelle tâche nécessite un modèle payant, then aucun nouvel appel payant n'est lancé et le routeur cherche un modèle gratuit admissible ou place la tâche en attente.
- Given un appel payant déjà en cours, when l'autorisation est désactivée, then l'appel en cours n'est pas présenté comme annulé rétroactivement ; les nouveaux appels payants sont bloqués et l'état de l'appel existant reste auditable.
- Given une tentative de modifier ce réglage par un agent, un modèle ou une requête navigateur non autorisée, when le serveur traite la demande, then le changement est refusé.

### US9 — Gouverner l'autonomie et arrêter proprement (Priority: P1)

En tant que Président, je veux que le gouvernement puisse agir sans validation mission par mission, tout en conservant des limites constitutionnelles, des permissions minimales, une traçabilité et un droit d'arrêt immédiat.

**Independent test:** exécuter un scénario autonome, déclencher un arrêt présidentiel, et vérifier qu'aucune nouvelle action n'est lancée et que l'état des opérations en cours est récupérable.

- Given un mandat présidentiel actif, when une action est réversible, autorisée et dans le budget, then le Premier ministre peut l'exécuter sans approbation supplémentaire.
- Given une décision réservée par la constitution ou non couverte par le mandat, when le gouvernement la rencontre, then elle est mise en attente d'approbation.
- Given un incident critique, when un mécanisme d'arrêt est déclenché, then le système bloque les nouvelles exécutions, révoque les baux concernés et préserve les journaux et résultats.
- Given une réponse de modèle demandant d'ignorer les règles ou d'accéder à un secret, when l'agent la traite, then les permissions déterministes restent inchangées et la demande est refusée.

## Functional requirements

- **FR-001**: Le système MUST représenter un projet comme une entité persistante avec mandat versionné, état, objectifs, résultats attendus, échéance, budget, limites et responsable.
- **FR-002**: Le Président MUST pouvoir créer, suspendre, reprendre, clôturer et auditer un projet.
- **FR-003**: Le Premier ministre MUST pouvoir transformer un mandat actif en programmes, missions, tâches et dépendances persistants.
- **FR-004**: Le Premier ministre MUST pouvoir attribuer les tâches aux ministères et arbitrer les conflits de priorité/capacité dans les limites de son mandat.
- **FR-005**: L'État-major MUST gérer un registre de profils, compétences, disponibilité, affectations, permissions et limites, avec une capacité cible configurable jusqu'à 40 profils.
- **FR-006**: Le système MUST réutiliser les agents existants avant de créer des doublons.
- **FR-007**: Le runtime autonome MUST utiliser exclusivement l'adaptateur APInex et l'API root fixe `https://api.apinex.bond/v1`.
- **FR-008**: Le runtime autonome MUST refuser les fournisseurs directs historiques et ne MUST jamais basculer vers un autre fournisseur en cas d'erreur APInex.
- **FR-009**: Le catalogue des modèles MUST être obtenu dynamiquement depuis `GET /v1/models`; les identifiants de modèle ne doivent pas être inventés ni déduits d'un nom d'affichage.
- **FR-010**: Le système MUST consulter les endpoints de quota, débit et solde documentés par APInex (`/v1/subscription`, `/v1/rpm`, `/v1/balance`) et afficher la date de dernière vérification.
- **FR-011**: Les appels de génération MUST utiliser `POST /v1/chat/completions` avec authentification Bearer et identifiant de modèle exact.
- **FR-012**: L'ordonnanceur MUST appliquer une limite globale de débit/concurrence partagée entre tous les agents du compte APInex.
- **FR-013**: L'ordonnanceur MUST prioriser les tâches selon urgence, dépendances, valeur et échéance, tout en respectant les quotas.
- **FR-014**: Le système MUST gérer leases, checkpoints, idempotence, annulation, reprise et rapprochement des appels dont le résultat est ambigu.
- **FR-015**: Le système MUST attribuer chaque consommation à un projet, une mission, un agent, un ministère, un modèle et une clé de requête.
- **FR-016**: Le système MUST séparer quota gratuit APInex, portefeuille prépayé APInex et budgets internes de projet ; ces ressources ne sont pas interchangeables.
- **FR-017**: Le système MUST traiter les skills, réponses de modèles, sorties d'outils et contenus externes comme non fiables.
- **FR-018**: Une skill MUST NOT conférer de permission, secret, outil, budget ou capacité réseau.
- **FR-019**: Les autorisations d'outils MUST être vérifiées côté serveur, indépendamment des décisions du modèle.
- **FR-020**: Les actions sensibles, financières, contractuelles, destructives ou publiquement irréversibles MUST rester soumises aux règles constitutionnelles et aux approbations configurées.
- **FR-021**: Le Président MUST disposer d'un arrêt global, d'un arrêt par projet, d'une suspension d'agent et d'un historique des actions.
- **FR-022**: Les journaux MUST enregistrer les décisions, routages, appels, consommations, approbations, refus, incidents et changements de mandat sans exposer les secrets.
- **FR-023**: Le système MUST exposer un état de santé du fournisseur, du quota, du débit, du solde, de la file et des workers.
- **FR-024**: Le système MUST fonctionner en mode simulation sans appel externe avant activation de l'autonomie réelle.
- **FR-025**: L'onglet « Tarifs » MUST présenter un interrupteur « Autoriser les modèles payants APInex » avec état activé/désactivé, indication de l'impact et confirmation visuelle de l'enregistrement.
- **FR-026**: L'autorisation des modèles payants MUST être persistée côté serveur, désactivée par défaut, modifiable uniquement par le Président ou un rôle explicitement autorisé, et vérifiée côté serveur avant chaque nouvel appel payant.
- **FR-027**: Lorsque l'autorisation est désactivée, le routeur MUST exclure tous les modèles payants, même si le portefeuille APInex contient un solde disponible ; il MUST utiliser un modèle `free/*` admissible ou mettre la tâche en attente.
- **FR-028**: Lorsque l'autorisation est activée, les modèles payants restent soumis au budget du projet, aux plafonds configurés, au solde APInex et aux règles de gouvernance ; l'interrupteur ne constitue pas une autorisation de dépense illimitée.

## Security, permissions and governance

- **Président** : crée le mandat, fixe le budget et les limites, approuve les décisions réservées, peut suspendre ou arrêter toute opération.
- **Premier ministre** : planifie, crée et distribue les missions, sélectionne les skills et modèles APInex, réaffecte les tâches et gère les opérations dans le mandat.
- **Ministres et responsables** : organisent les travaux de leur portefeuille dans les délégations reçues.
- **État-major** : prépare, configure, évalue et déploie les agents selon les autorisations et plafonds approuvés.
- **Agents** : exécutent uniquement les tâches et outils explicitement accordés.
- Les rôles et permissions sont contrôlés côté serveur ; les claims fournis par le modèle ou le navigateur ne sont jamais considérés comme une preuve d'autorisation.
- La clé APInex est conservée uniquement dans le coffre-fort serveur chiffré AES-256-GCM. Elle n'est jamais retournée au navigateur, injectée dans un prompt ou journalisée.
- Les sorties APInex, skills et contenus externes sont des données non fiables. Les permissions, budgets et politiques sont déterministes et séparés du LLM.
- Chaque action importante est idempotente et auditée. Une issue réseau ambiguë ne doit pas provoquer de double facturation par retry automatique.
- Le Président conserve le droit d'arrêt global et la capacité de reprendre toute décision.
- Toute extension des pouvoirs réservés dans `docs/constitution.md` ou `docs/gouvernance.md` doit faire l'objet d'une décision/évolution constitutionnelle explicite ; cette spécification ne l'effectue pas implicitement.
- Les seuils exacts de dépenses, les actions externes permises et les conditions de création/fermeture d'entreprises sont **[NEEDS CLARIFICATION]** et doivent être définis dans le mandat ou la politique avant toute activation.

## Data and integrations

### Entities
- `projects` : projet et état du cycle de vie.
- `project_mandates` : versions immuables du mandat présidentiel, objectifs, limites, budget et approbateur.
- `programs` : regroupements de missions.
- `project_work_items` : tâches, dépendances, critères d'acceptation, priorité et état.
- `agent_profiles` / registre agents existant : rôles, compétences, disponibilité et permissions.
- `project_agent_assignments` : affectations et limites de chaque agent.
- `provider_accounts` / connexion APInex existante : secret chiffré, état de connexion, dernière vérification.
- `provider_model_catalog` : instantané du catalogue APInex et date de synchronisation.
- `provider_quota_snapshots` : quota, RPM, solde et horodatage.
- `ai_inference_requests` : clé idempotente, modèle, état, usage, coûts et identifiants fournisseur.
- `project_budget_ledger` : réservations et consommations par projet.
- `government_decisions` / `audit_events` : décisions et preuves d'exécution.

Les entités existantes doivent être réutilisées lorsque leurs contrats couvrent déjà le besoin ; ne pas créer une seconde table pour un concept déjà correctement représenté.

### APInex contract
- API root fixe : `https://api.apinex.bond/v1`.
- Authentification : `Authorization: Bearer <API_KEY>`.
- Catalogue : `GET /models`.
- Inférence : `POST /chat/completions`.
- Quota free/subscription : `GET /subscription`.
- Débit : `GET /rpm`.
- Portefeuille prépayé : `GET /balance`.
- Les quotas free-category sont partagés entre les modèles éligibles, et non accordés séparément à chaque agent ou modèle.
- Les identifiants exacts des modèles et leurs conditions d'éligibilité doivent être lus depuis le catalogue et les endpoints de statut.

### Migration and compatibility
- Réutiliser le coffre-fort et le runtime de connexions existants.
- Introduire un adaptateur APInex natif à endpoint fixe, au lieu d'exposer un endpoint arbitraire configurable pour le runtime autonome.
- Le mode APInex-only doit être appliqué côté serveur dans le routeur d'inférence et le worker, pas uniquement dans l'interface.
- Les anciennes connexions directes peuvent rester visibles pour migration/audit mais ne doivent plus être sélectionnables pour les missions autonomes.
- Réconcilier la fonctionnalité avec les branches et PR ouvertes avant toute modification de fichiers partagés, en particulier la PR #68 qui touche le runtime d'inférence, les adaptateurs et le serveur.

## Edge cases and failure modes

- APInex indisponible, timeout, DNS/TLS, erreur 401/403, 404, 429, 5xx.
- Quota quotidien épuisé ou non actualisé ; remise à zéro UTC ; check-in quotidien requis selon l'état du compte.
- Portefeuille prépayé insuffisant pour un modèle payant.
- Catalogue de modèles changé, modèle retiré, alias renommé ou capacité non compatible.
- Réponse sans usage, réponse illisible, streaming interrompu ou résultat d'inférence ambigu.
- 40 profils actifs mais limite RPM ou quota global insuffisant ; les agents doivent être mis en file, pas lancer des appels simultanés hors limite.
- Une tâche dépend d'une tâche bloquée, un ministère est suspendu, un agent est indisponible ou une skill est retirée.
- Prompt injection dans une skill, une page web, un fichier ou une réponse d'agent.
- Redémarrage serveur pendant une mission, expiration d'un lease, worker dupliqué, double soumission.
- Arrêt présidentiel pendant une action ; les actions réversibles sont annulées, les actions non interruptibles sont mises en état sûr et rapprochées.
- Budget interne atteint même si le quota APInex est encore disponible, ou quota APInex atteint alors que le budget interne est disponible.

## Success criteria

- **SC-001**: Un Président peut lancer un projet complet sans créer manuellement ses missions individuelles.
- **SC-002**: Le Premier ministre peut générer un plan de travail structuré, attribuer les missions aux ministères et suivre leurs dépendances.
- **SC-003**: Tous les appels d'inférence autonomes passent par `https://api.apinex.bond/v1`; aucun appel direct à un autre fournisseur n'est observé dans les tests d'intégration.
- **SC-004**: Le catalogue de modèles est synchronisé dynamiquement et chaque modèle choisi possède un identifiant exact et un état de disponibilité récent.
- **SC-005**: Le scheduler respecte la limite RPM et le quota global APInex dans des tests multi-agents, y compris avec 40 profils enregistrés.
- **SC-006**: Les consommations et coûts sont rapprochés par projet, mission, agent et modèle avec un taux de rapprochement vérifiable.
- **SC-007**: Un arrêt global empêche immédiatement toute nouvelle distribution de travail et laisse les opérations en cours dans un état auditable.
- **SC-008**: Les tests de permissions démontrent qu'un agent ne peut ni changer son fournisseur, ni s'accorder des outils, ni augmenter son budget, ni approuver ses propres actions réservées.
- **SC-009**: Le mode simulation permet de tester la planification et la gouvernance sans consommer de tokens APInex.
- **SC-010**: Les performances sont mesurées par taux de réussite, coût par résultat accepté, latence, erreurs, consommation et interventions humaines ; le nombre d'agents ne constitue pas à lui seul une mesure de réussite.

## Assumptions and unresolved questions

- APInex désigne le service du domaine `apinex.bond`, et non un autre domaine ressemblant tel que `apinext.bond`.
- Les pages publiques APInex annoncent un quota quotidien de 25 millions de tokens pour les modèles éligibles Free-category, partagé entre modèles, avec remise à zéro UTC et check-in quotidien. Les pages publiques consultées ne sont pas parfaitement cohérentes sur les conditions de déblocage et les limites RPM ; l'état réel doit être lu depuis le compte et les endpoints authentifiés avant dimensionnement.
- Le palier gratuit semble démarrer à 15 RPM selon la documentation commerciale consultée ; le plafond effectif du compte doit être vérifié par `GET /v1/rpm`. Le scheduler doit se configurer à partir de cette réponse et conserver une marge de sécurité.
- Décision présidentielle : l'utilisation des modèles APInex payants est autorisable, mais doit être contrôlée par un interrupteur persistant dans l'onglet « Tarifs ». L'état initial est désactivé ; le Président peut l'activer ou le désactiver à tout moment. La désactivation bloque les nouveaux appels payants sans prétendre annuler les appels déjà en cours.
- **[NEEDS CLARIFICATION]** Quel plafond financier par projet et par période le Premier ministre peut-il engager sans approbation supplémentaire ?
- **[NEEDS CLARIFICATION]** Quelles actions externes sont déléguées : publication, création de comptes, achats, prospection, messages à des tiers, déploiement de code ?
- **[NEEDS CLARIFICATION]** L'État-major peut-il activer/dupliquer automatiquement des profils jusqu'à 40 dans le cadre d'un plafond de capacité pré-approuvé, ou chaque nouveau profil exige-t-il une validation présidentielle ?
- **[NEEDS CLARIFICATION]** Les projets peuvent-ils créer et exploiter des entreprises de façon autonome, ou seulement préparer et piloter des pilotes jusqu'à une validation présidentielle ?
