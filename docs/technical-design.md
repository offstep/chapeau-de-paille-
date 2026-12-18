# Conception technique — Noyau v0.1

## Objectif du premier incrément

Transformer les règles institutionnelles en règles vérifiables par le logiciel, avant de connecter des modèles IA, des comptes externes ou des moyens de paiement.

## Choix du socle initial

- Runtime : Node.js 20 ou supérieur.
- Langage : JavaScript moderne en modules ES.
- Tests : runner natif `node:test`, sans dépendance d'exécution.
- Architecture : noyau métier pur, séparé des interfaces, bases de données et fournisseurs IA.
- Configuration : règles explicites dans `config/policies.json`.

Ce choix réduit les dépendances et permet de tester les règles de gouvernance indépendamment de l'infrastructure finale. Le choix du framework web et du stockage persistant sera arrêté dans un ADR avant leur intégration.

## Modules

- `src/domain/policy.mjs` : contrôle d'accès et délégations.
- `src/domain/staffing.mjs` : cycle de vie des demandes de renfort.
- `src/domain/audit.mjs` : création et ajout d'événements d'audit.
- `test/domain.test.mjs` : tests des règles critiques.

## Flux de demande de renfort

```text
Demandeur
   |
   v
Soumission d'une demande complète
   |
   v
État-major : évaluation et justification
   |
   v
Présidence : approbation ou rejet
   |
   +---- rejet ---> demande rejetée / archivée
   |
   v
État-major : configuration, tests et déploiement
   |
   v
Suivi des résultats et audit
```

Le Premier ministre ne peut pas s'auto-accorder une validation présidentielle. L'État-major ne peut pas déployer un agent tant que le statut n'est pas `approved`.

## Principes de sécurité

1. Refus par défaut pour toute action inconnue.
2. Séparation entre demande, évaluation, approbation et exécution.
3. Aucune action externe activée dans ce premier incrément.
4. Aucune clé secrète ou donnée d'accès dans Git.
5. Toute décision importante doit produire un événement d'audit.
6. Les règles de permission doivent être vérifiées côté serveur, jamais uniquement dans l'interface.
7. Les montants et seuils financiers restent désactivés tant qu'ils ne sont pas configurés et approuvés.

## Limites actuelles

Ce noyau est une première implémentation métier locale. Il ne fournit pas encore :
- d'authentification réelle ni de gestion de sessions ;
- de base de données persistante ;
- d'interface Président ;
- de connexion à un modèle IA ;
- d'exécution d'agents ou d'actions externes ;
- de déploiement cloud.

Ces composants seront ajoutés après validation des règles et de leur modèle de sécurité.
