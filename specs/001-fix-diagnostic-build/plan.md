# Plan d'implémentation — Réparer la compilation du diagnostic

**Branche**: `fix/diagnostic-build-spec-kit`  
**Spécification**: [spec.md](./spec.md)

## Résumé

Corriger les échappements invalides dans les regex de masquage d'URL et la normalisation d'URL API du module de diagnostic. Corriger le séparateur de lignes du rapport. Ajouter des scripts npm et un test Node.js sans nouvelle dépendance.

## Contexte technique

- Runtime : Node.js 20, modules ES.
- Frontend : Vite 6, projet `city-3d`.
- Test runner : module intégré `node:test`.
- Build : `npm run build`.

## Gate constitutionnel

- [x] Aucun changement de pouvoirs, rôles ou délégations.
- [x] Aucun secret ajouté.
- [x] Vérification de non-régression prévue avant le changement.
- [x] Changements isolés sur une branche ; fusion/déploiement réservés à une validation explicite.

## Recherche et décisions

| Question | Preuve / options | Décision | Raison |
|---|---|---|---|
| Cause de l'échec | Log Actions : Vite import-analysis signale `diagnostic.js:6:120` | Corriger les regex suréchappées | Cause directe identifiée dans le log |
| Contrôle de régression | `node --check`, test externe ou test runner | `node:test` qui exécute `node --check` | Aucun package supplémentaire |
| Rapport texte | `join('\\\\n')` crée un séparateur littéral incorrect | `join('\\n')` | Produit de vrais retours à la ligne |

## Architecture

Pas de changement d'architecture. Le module diagnostic demeure un module navigateur importé par le frontend. Le test Node vérifie uniquement sa syntaxe et ne l'exécute pas, car il dépend de `window`, `document` et Neon Auth.

## Contrats

Aucun changement API. Les fonctions de masquage d'URL restent locales au module. Le rapport garde son format textuel avec sections et lignes.

## Fichiers affectés

- `city-3d/src/diagnostic.js` — échappements regex et séparateur du rapport.
- `city-3d/package.json` — scripts `check` et `test`.
- `city-3d/test/diagnostic-syntax.test.js` — test de syntaxe non-régression.
- `specs/001-fix-diagnostic-build/*` — artefacts Spec Kit.

## Tests et vérification

1. `npm test`
2. `npm run check`
3. `npm run build`
4. Vérifier le résultat GitHub Actions avant toute publication.

## Livraison et retour arrière

La PR reste non fusionnée. Si le build échoue encore, conserver la branche, lire le nouveau journal et corriger la cause avec un nouveau test. Retour arrière : fermer la PR sans fusion ; aucun changement de production n'est requis.

## Risques

| Risque | Impact | Atténuation |
|---|---|---|
| Une seconde regex mal échappée reste présente | Build échoue après la première correction | `node --check` couvre tout le module |
| Le module compile mais le diagnostic a un bug runtime | Tableau inutilisable | Build seul ne prouve pas le fonctionnement navigateur ; validation runtime à faire après publication autorisée |
