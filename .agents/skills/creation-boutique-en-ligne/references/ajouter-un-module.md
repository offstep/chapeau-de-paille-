# Ajouter un module

1. `python3 scripts/nouveau_module.py features gift-cards --nom "Cartes cadeaux" --description "…"`
2. Compléter la fiche : propriétés, `requires` (modules), `requires_capabilities` (ce que le backend doit faire), `provides`, `needs`, `conflicts`, variantes, compatibilité, intégration, tests.
3. La fiche reste `spec` tant qu'il n'y a pas de code.
4. Pour passer à `implemented` : code dans `lib/`, chemin dans `code`, tests dans `tests/lib.test.mjs` (dont données vides et hostiles), branchement dans `lib/app.js` s'il apparaît à l'écran, étape de parcours.
5. `python3 scripts/bibliotheque.py` puis, depuis la racine du dépôt, `python3 -m unittest discover -s tests`.

Aucune modification de `SKILL.md` ni du compositeur n'est nécessaire pour une fiche. Une nouvelle section d'accueil s'ajoute à `ORDRES` (`composer.py`) et à `home` (`lib/app.js`).