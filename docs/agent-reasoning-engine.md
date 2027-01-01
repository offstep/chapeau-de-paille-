# Moteur de raisonnement ECC

## État actuel

Le moteur transforme un profil ECC sélectionné en une exécution bornée, liée à une mission et à une identité opérationnelle existante.

- Les 72 fichiers ECC restent inchangés.
- Le registre conserve pour chaque profil une empreinte de blob Git et la révision upstream épinglée.
- Le dépôt charge un seul profil à la demande. Le texte du profil est toujours traité comme contenu non fiable.
- La boucle de raisonnement utilise le gateway de consommation OpenAI existant : réservation, idempotence et règlement par usage fournisseur.
- Le moteur n'exécute pas les outils. Il peut produire une proposition structurée qui reste en attente d'autorisation.
- Les limites d'étapes, de durée, de tokens et de coût sont obligatoires et configurées côté serveur.
- Chaque demande de dispatch et chaque étape sont journalisées avant de poursuivre.
- Le moteur et ses routes restent désactivés par défaut.

## Gouvernance et autorisations

La constitution opérationnelle reste prioritaire.

1. Une instance ECC opérationnelle doit être créée à partir d'un profil précis, avec empreinte, mission, pôle et identité d'agent.
2. La création et le déploiement du renfort exigent une ligne de décision existante dans decisions, liée par approval_decision_id et dont le statut est approved. L'auteur et la date sont repris de la décision ; une simple référence textuelle ne suffit pas.
3. Le moteur n'exécute que les instances déjà activées et liées à une mission approuvée ou en cours.
4. La première version des routes d'exécution est réservée au Président actif. Aucun pouvoir nouveau n'est accordé aux directeurs de pôle.
5. Une proposition d'action est un objet en attente. Elle n'est pas un appel d'outil et n'entraîne aucun effet externe.

Aucune route publique de provisioning d'instance ECC n'est fournie dans cette tranche. Le déploiement réel d'un profil reste bloqué jusqu'à validation et mise en place du processus gouverné.

## Configuration serveur requise

Pour un pilote explicitement autorisé, le backend doit recevoir :

- ECC_REASONING_ENABLED=true — absent ou différent de true, le moteur refuse tout démarrage.
- ECC_REASONING_MODEL — modèle unique autorisé pour ce pilote.
- ECC_REASONING_LIMITS_JSON — objet JSON contenant des entiers strictement positifs : maxSteps, maxDurationMs, maxInputTokens, maxOutputTokens, maxCostMicroUsd. maxOutputTokensPerStep peut aussi être fourni.
- OPENAI_MODEL_PRICING_JSON — tarification serveur du modèle.
- OPENAI_API_KEY — secret backend existant, jamais stocké dans Git.

Il n'existe aucun plafond de production implicite. Les valeurs et leur source de configuration doivent être approuvées séparément avant activation. Les budgets global et par agent de la base restent des contrôles supplémentaires ; ils ne sont pas remplacés par les plafonds de l'exécution.

## API ajoutée

Toutes les routes requièrent une authentification Bearer. Pour cette première tranche, les opérations sont réservées à un Président actif.

- POST /api/missions/:missionId/agent-executions
  - Corps : { "profileInstanceId": "<uuid>" }
  - En-tête obligatoire : Idempotency-Key
  - L'instance doit déjà être active, approuvée, rattachée à la mission et à un agent actif du pôle correspondant.
- GET /api/agent-executions/:executionId
  - Retourne l'état et les métadonnées de l'exécution.
- POST /api/agent-executions/:executionId/stop
  - Demande l'arrêt et signale l'annulation au processus en cours. L'état terminal n'est confirmé qu'après prise en compte par l'exécution.
- POST /api/agent-tool-proposals/:decisionId/approve
  - Corps : { "rationale": "justification de 8 à 2 000 caractères" }. Réservé au Président actif ; l'approbation est suivie d'une vérification des grants, permissions, connexion et secret avant la recherche Web.

## Politique des outils ECC V1

- Seul \`web_search\` est autorisé ; les outils d'écriture et de scraping sont refusés.
- La requête est limitée à 500 caractères et cinq résultats maximum.
- Les identités mission/agent sont dérivées côté serveur, jamais depuis la proposition du modèle.
- L'exécuteur interne est partagé par la route d'intégration existante et le moteur ECC. Il relit les permissions fournisseur, grants par outil, état de l'agent, connexion et secret du coffre-fort avant chaque appel.
- Les résultats sont traités comme des données non fiables, bornés et expurgés avant persistance. Les adaptateurs existants appliquent un timeout fournisseur fini.
- Chaque proposition crée une décision \`ecc_tool_execution\` ; aucun appel externe n'est effectué avant approbation.

## Persistance

La migration 016_ecc_reasoning_engine.sql ajoute :

- agent_profile_instances — liaison profil ECC / mission / pôle / identité et preuve d'approbation.
- agent_executions — état, clé idempotente, plafonds et métriques.
- agent_execution_steps — journal d'étapes append-only avec résumés expurgés.

La migration est présente sur la branche de fonctionnalité, mais n'a pas été appliquée à la base de production. Elle doit d'abord être répétée sur une base PostgreSQL de validation isolée.

## Limites de cette tranche

- Les propositions ECC V1 sont limitées à la recherche Web en lecture seule. Elles créent une décision en attente ; le dispatch est bloqué jusqu'à l'approbation explicite du Président.
- La création et l'activation d'une instance restent sous contrôle présidentiel et ne sont pas automatisées par cette API.
- Les autres fournisseurs restent désactivés pour le raisonnement V1 jusqu'à validation de leur comptabilisation réelle.
- Aucun profil n'est activé automatiquement ; aucune planification autonome n'est ajoutée.
- Une réponse fournisseur ambiguë reste bloquée pour rapprochement ; elle n'est jamais redispatchée automatiquement.
