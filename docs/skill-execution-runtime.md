# Moteur d'exécution des skills

## État

Le runtime de base est un harness d'exécution : il charge une compétence du catalogue, transmet ses instructions et une entrée JSON à un adaptateur d'exécution, suit l'état du run et contrôle les limites de sécurité.

Ce n'est pas encore un moteur de production connecté à un fournisseur LLM, à des agents ou à des outils externes.

## Cycle

1. Résoudre le skill par identifiant dans le catalogue.
2. Vérifier son statut et le mode demandé.
3. Valider et borner l'entrée JSON.
4. Vérifier la clé d'idempotence si elle existe.
5. Créer un run et un événement de démarrage.
6. Transmettre les instructions, l'entrée et une politique sans outils à l'adaptateur injecté.
7. Appliquer un timeout ou une annulation.
8. Valider et borner la sortie.
9. Enregistrer le résultat ou un échec expurgé.

## Modes

- evaluation : exécution isolée pour tests et évaluations. Aucun outil, shell, réseau ou effet externe n'est fourni.
- production : réservé aux skills au statut integrated, avec une approbation présidentielle explicite, horodatée et liée au skill.

Un statut documented ou structurally_valid n'autorise jamais la production.

## Contrat de l'adaptateur

L'adaptateur est une fonction asynchrone recevant :

- runId
- skill (identifiant, version et métadonnées)
- instructions (contenu de SKILL.md)
- input (objet JSON)
- mode
- policy (outils, réseau et effets externes désactivés)
- signal (annulation/timeout)

Il doit retourner une valeur sérialisable en JSON. Le runtime ne suppose pas que la sortie du modèle est correcte : les validateurs métier et les tests d'acceptation restent nécessaires.

## Sécurité et limites actuelles

- Les instructions Markdown sont considérées comme du contenu non fiable et ne peuvent pas modifier la politique du runtime.
- Aucun outil n'est exposé à l'adaptateur dans cette première version.
- Les événements ne contiennent pas le prompt complet ni les secrets.
- Le store fourni par défaut (createInMemoryRunStore) est uniquement mémoire et réservé aux tests/développement.
- Un adaptateur createPostgresRunStore et la migration 002_skill_execution_runs.sql fournissent maintenant une persistance durable des runs et événements, avec contrainte unique PostgreSQL sur la clé d'idempotence.
- Le store PostgreSQL est composé via `createPersistentSkillRuntime` avec le client partagé. Il n'est pas encore instancié automatiquement au démarrage du serveur ni exposé par une route HTTP.
- La migration peut être appliquée explicitement avec `npm run migrate:skills` après configuration de `DATABASE_URL`. Elle n'a pas été exécutée sur la base réelle.
- Pas encore de workers, reprise après redémarrage, ordonnanceur, broker d'outils, intégration LLM, streaming ou interface utilisateur.

## Étapes avant production

1. Configurer `DATABASE_URL`, exécuter `npm run migrate:skills`, puis tester la persistance/idempotence sur une base de préproduction.
2. Configurer un fournisseur LLM et vérifier les limites de coût, modèle, timeout et traitement des données avant tout appel réel.
3. Construire un broker d'outils à permissions minimales, avec validation de schémas, consentement et journal d'audit.
4. Ajouter workers durables, lease/heartbeat, reprise et dead-letter queue.
5. Évaluer les skills avec jeux de tests comportementaux et validation humaine pour les risques élevés/critique.
6. Brancher le runtime aux missions/pôles uniquement après tests et approbation.

Ne pas exposer un endpoint HTTP de production avant ces étapes.
