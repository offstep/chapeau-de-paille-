# Feature Specification: PR #18 — réconciliation du centre de commandement

**Feature Branch**: `fix/pr18-reconciliation-gpt6-20261228`  
**Created**: 2026-12-28  
**Status**: Draft — implementation in progress

## Contexte

La PR #18 ajoute les vues Décisions et Portefeuille à la Cité 3D, mais elle cible `feat/mvp-operational-core`, branche qui n'est pas intégrée à `main`. Le travail de cette tranche porte ces capacités vers l'état actuel de `main` sans réécrire l'historique des branches contributrices ni fusionner aveuglément le socle de la PR #17.

## User story P1 — Consulter les décisions en attente

En tant qu'utilisateur authentifié autorisé à consulter les rapports, je peux ouvrir la vue Décisions et lire les propositions encore en attente, sans pouvoir les approuver ou les rejeter depuis cette interface.

### Scénarios d'acceptation
- Étant connecté avec la permission serveur requise, lorsque j'ouvre Décisions, alors l'interface charge `GET /api/decisions` et affiche le titre, le type, la date et la description disponibles.
- Lorsque la liste est vide, un état vide explicite est affiché.
- Lorsque l'API refuse l'accès ou échoue, un message d'erreur et une action de nouvelle tentative sont affichés ; aucune donnée fictive n'est présentée.
- Aucune action d'approbation/rejet n'est ajoutée.

## User story P1 — Consulter le portefeuille

En tant qu'utilisateur authentifié disposant de la permission portefeuille, je peux consulter les soldes, demandes et transactions enregistrés, en lecture seule.

### Scénarios d'acceptation
- La vue charge `GET /api/wallet` et affiche les soldes par devise, les demandes récentes et les transactions récentes.
- Les collections absentes ou vides sont affichées comme telles ; seules les huit demandes et huit transactions les plus récentes sont rendues.
- Une réponse refusée ou une panne affiche un état d'erreur et permet de réessayer.
- Aucune écriture, validation, exécution de paiement ou mutation financière n'est possible depuis cette vue.

## Exigences transversales

- L'authentification existante et les contrôles de permission côté serveur restent la source d'autorité.
- Le rendu des données API utilise des nœuds DOM et `textContent`, jamais l'injection HTML.
- La navigation doit rester utilisable sur mobile et au clavier.
- Les vues financières existantes, l'authentification, la scène Three.js et le workflow Pages de `main` doivent rester inchangés.

## Hors périmètre

- Réconcilier ou modifier la branche originale de la PR #18 ou celle de la PR #17.
- Modifier `.github/workflows/pages.yml` (suivi séparé par les PR #51 et #52).
- Ajouter ou modifier des routes backend, migrations, rôles ou permissions.
- Ajouter des actions d'approbation, de rejet, de transfert ou de paiement.
- Merger, déployer ou modifier la production.

## Critères de succès

- Les deux vues sont accessibles via la navigation et consomment les routes existantes sur `main`.
- Les états chargement/vide/erreur sont explicites.
- Les modules Agents et Missions restent désactivés tant que leurs routes ne sont pas disponibles.
- Les tests existants et le build passent sans modifier les workflows de déploiement.
