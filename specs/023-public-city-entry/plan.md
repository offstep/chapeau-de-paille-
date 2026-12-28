# Implementation Plan: accès public à la Cité centrale

**Branch**: `feat/public-city-entry-gpt6-20261228`  
**Spec**: [spec.md](./spec.md)

## Summary

Retirer le blocage d'entrée sans supprimer l'identité. La Cité devient la route d'entrée publique; le formulaire reste accessible depuis un bouton d'en-tête. La politique d'administration est isolée dans un module pur et testée avec le runner Node existant.

## Technical context

- Runtime / language: Vite, JavaScript ES modules, Three.js.
- Identity: Neon Auth Managed Better Auth via `@neon/neon-js`.
- API: `API_BASE` et les routes existantes.
- Tests: Node.js built-in test runner (`node --test`).
- Build: `npm run build` dans `city-3d`.

## Constitution and governance gate

- [x] Cohérent avec `docs/constitution.md` et `.specify/memory/constitution.md`.
- [x] Les rôles et permissions restent validés côté serveur.
- [x] Aucun secret ou identifiant privilégié ajouté.
- [x] Les fonctions sensibles restent protégées.
- [x] Aucune action financière ou irréversible ajoutée.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Faut-il supprimer Neon Auth ? | Le fournisseur existant gère connexion, session et reset. | Non. | Le besoin porte sur l'écran bloquant, pas sur la suppression d'identité. |
| Que voit un visiteur anonyme ? | La ville est un shell statique; les API métier exigent un jeton. | Cité et contenu statique uniquement. | Découverte sans exposer les données privées. |
| Où vérifier les privilèges UI ? | Contrôles actuels dispersés dans `main.js`. | Fonction pure partagée dans `access-policy.js`. | Testable et sans rôle auto-déclaré. |

## Architecture and data model

- `main.js` masque l'overlay au démarrage et affiche le bouton de connexion.
- `access-policy.js` expose les décisions UI dérivées de l'identité validée par `/api/me`.
- `apiRequest` continue d'exiger `accessToken`; le backend et ses autorisations ne changent pas.
- Le bouton ouvre l'overlay lorsqu'il n'existe pas de session; pour un compte connecté, il ouvre l'espace de compte.
- Un compte non administratif voit un panneau de compte limité, pas la gestion des utilisateurs.

## API / contracts

Aucun changement. `GET /api/me` reste l'unique source d'identité de l'interface. Les endpoints privés gardent leurs contrôles actuels.

## Files affected

- `city-3d/index.html` — masquer l'overlay dans le HTML initial pour éviter un flash de connexion.
- `city-3d/src/main.js` — entrée publique, connexion facultative, compte limité et déconnexion sans écran bloquant.
- `city-3d/src/access-policy.js` — politique UI pure des privilèges.
- `city-3d/test/access-policy.test.js` — tests de régression de politique.
- `specs/023-public-city-entry/{spec.md,plan.md,tasks.md}` — traçabilité.
- `agents/WORK_REGISTRY.md` — réservation et validation.

## Testing and verification

- [ ] `node --test` dans `city-3d`.
- [ ] `node --check src/main.js` dans `city-3d`.
- [ ] `npm run build` dans `city-3d`.
- [ ] Vérifier statiquement que `apiRequest` exige toujours un jeton.
- [ ] Vérifier que le parcours de reset continue à afficher l'overlay.
- [ ] Test navigateur manuel non automatisé à signaler explicitement.

## Rollout, migration and rollback

Aucune migration. Retour arrière en revertant uniquement la PR de cette branche; l'authentification serveur et les données ne sont pas modifiées.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Une vue privée est accessible sans session | Exposition de données | Aucun endpoint backend modifié; `apiRequest` exige toujours un jeton et les permissions serveur restent autoritaires. |
| Le parcours reset est masqué | Utilisateur bloqué pour réinitialiser son mot de passe | Détecter le jeton de reset et rouvrir explicitement le formulaire. |
| Un compte sans rôle voit des commandes privilégiées | Escalade visuelle ou tentatives API | Fonction pure de politique, commandes masquées, contrôles serveur inchangés. |
| PR #21 modifie aussi `main.js` | Conflit de fusion | Branche isolée basée sur le SHA actuel de `main`; ne jamais modifier la branche originale #21; coordination demandée dans la PR. |
