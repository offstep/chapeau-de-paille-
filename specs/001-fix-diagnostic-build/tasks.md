# Tâches — Réparer la compilation du diagnostic

**Prérequis** : spécification et plan établis. La demande utilisateur autorise la poursuite du correctif sur branche, sans fusion ni déploiement.

## Phase 1 — Baseline
- [x] T001 Récupérer le journal du workflow 50656714471 et identifier le fichier/ligne en échec — preuve : `vite:build-import-analysis`, `src/diagnostic.js:6:120`.

## Phase 2 — Test de non-régression (US1)
- [x] T002 Ajouter `test/diagnostic-syntax.test.js` exécutant `node --check src/diagnostic.js` — vérification : `npm test`.
- [x] T003 Ajouter les scripts `test` et `check` dans `city-3d/package.json` — vérification : `npm run check`.

## Phase 3 — Correctif minimal (US1)
- [x] T004 Corriger les regex suréchappées dans `city-3d/src/diagnostic.js` — vérification : `node --check src/diagnostic.js`.
- [x] T005 Corriger le séparateur de lignes du rapport — vérification : inspection du code et test de syntaxe.

## Phase 4 — Validation
- [ ] T006 Exécuter `npm test`, `npm run check` et `npm run build` — preuve : résultats des commandes.
- [x] T007 Ouvrir une PR sans fusion — preuve : URL PR.
- [ ] T008 Vérifier le workflow GitHub Pages et relever tout échec résiduel — preuve : run Actions.

## Dépendances et approbations

T002 précède T004. T003 et T004 sont requis avant T006. La fusion dans `main` et tout déploiement de production restent hors de portée jusqu'à validation explicite du Président/utilisateur.
