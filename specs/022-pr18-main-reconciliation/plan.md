# Plan: réconciliation sélective de la PR #18 sur main

## Décision d'intégration

Ne pas merger ni rebaser `feat/mvp-operational-core` sur `main` dans cette tranche. PR #17 a été fusionnée dans `feat/ai-usage-mainline`, tandis que la PR #18 repose sur `feat/mvp-operational-core`. La branche de travail part de `main` et porte uniquement le comportement UI de Décisions/Portefeuille qui manque sur `main`.

## Contrats vérifiés sur main

- `GET /api/decisions` est présent dans `src/server.mjs`, exige `ACTION.VIEW_REPORTS` et retourne `{ decisions }` via `listPendingDecisions()`.
- `GET /api/wallet` est présent dans `src/server.mjs`, exige `ACTION.VIEW_WALLET` et retourne `{ wallet }` avec `balances`, `requests`, `transactions` et `paymentMethods`.
- Les dépôts SQL renvoient bien les propriétés lues par l'interface (`title`, `decision_type`, `created_at`, `description`; `currency`, `balance`, `amount`, `reason`, `request_type`, `status`, `occurred_at`, `direction`, `transaction_type`).
- Les routes et permissions sont existantes sur `main` : aucune modification backend n'est requise.

## Fichiers concernés

- `city-3d/index.html`: ajouter les deux entrées de navigation et les onglets; laisser Agents/Missions désactivés.
- `city-3d/src/main.js`: ajouter les deux rendus en lecture seule avant le chemin financier existant; conserver les erreurs et les données en texte.
- `city-3d/src/style.css`: préserver le style existant et rendre la navigation multi-onglets défilable/adaptée aux petits écrans.
- `specs/022-pr18-main-reconciliation/{spec.md,plan.md,tasks.md}`: traçabilité.
- `agents/WORK_REGISTRY.md`: réservation, avancement et preuve.

## Risques et mesures

- **Permissions** : les vues sont filtrées par les autorisations serveur; aucun rôle client n'est considéré comme une preuve d'accès.
- **Données sensibles** : le portefeuille peut refuser l'accès; conserver l'erreur sans afficher de valeurs simulées.
- **Régression navigation** : ne pas remplacer les handlers existants; ajouter les contrôles via les attributs data existants.
- **Conflit Pages** : ne pas toucher au workflow; PR #51/#52 restent les propriétaires des corrections correspondantes.
- **Conflit avec la PR #18 originale** : travailler sur une branche isolée basée sur `main`; ne pas pousser sur sa branche source.

## Validation

1. Vérifier le diff contre `main` et confirmer qu'il ne contient aucun workflow, backend, migration ou changement d'authentification.
2. Exécuter `npm test`, `npm run check` et `npm run build` (ou les commandes déclarées dans le package principal).
3. Exécuter le build Vite de `city-3d` et le test de syntaxe du frontend si les scripts les exposent.
4. Examiner les états chargement/vide/erreur et les breakpoints mobile; documenter les vérifications non automatisées.

## Retour arrière

Revenir sur la PR de cette branche uniquement; aucun état de production ou de base de données n'est modifié.
