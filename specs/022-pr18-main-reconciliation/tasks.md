# Tasks: réconciliation de la PR #18

## P1 — Décisions et portefeuille

- [x] T001 Réserver la branche isolée et lire les règles de coordination, la constitution et les skills Spec-Kit.
- [x] T002 Vérifier les routes `GET /api/decisions` et `GET /api/wallet`, les permissions serveur et les formes de réponse sur `main`.
- [x] T003 Écrire les scénarios d'acceptation et le plan de portage sélectif.
- [x] T004 Ajouter les entrées Décisions/Portefeuille et les onglets Agents/Missions désactivés dans `city-3d/index.html`.
- [x] T005 Porter le rendu des deux vues en lecture seule dans `city-3d/src/main.js`.
- [x] T006 Ajouter les adaptations responsive de navigation dans `city-3d/src/style.css`.
- [x] T007 Exécuter les tests backend, vérifications syntaxiques et builds sur le commit final (CI runs 52343908377, 52343908433, 52343908461 : succès).
- [x] T008 Inspecter le diff final contre `main` (9 commits ahead, 0 behind, 7 fichiers); aucun workflow, backend, migration, auth ou écriture financière modifiés; registre actualisé.
- [x] T009 Ouvrir la PR draft #56 vers `main`; aucune fusion ni aucun déploiement.

## Garde-fous

- Ne pas modifier la branche originale #18, la branche de #17 ou les branches #51/#52.
- Ne pas ajouter de permission ni d'action d'écriture côté client.
- Les tests doivent être exécutés; ne pas marquer T007/T008 terminés sur la seule base d'une revue statique.
