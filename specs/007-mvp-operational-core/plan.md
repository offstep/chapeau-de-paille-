# Plan — MVP opérationnel

## Découpage
1. Réutiliser l'API financière existante, sans nouvelle migration.
2. Connecter les panneaux Budget, Coûts IA et Profits à `GET /api/finance/overview`.
3. Mettre en évidence USD et lister séparément les autres devises.
4. Préserver l'affichage de secours en cas d'erreur API.
5. Valider le build Vite et la suite de tests Node existante.

## Choix techniques
- Frontend : module existant `city-3d/src/main.js`.
- Backend : endpoint existant `GET /api/finance/overview`.
- Authentification : fonction `apiRequest` existante et jeton Neon Auth.
- Aucun nouveau endpoint, fournisseur, secret ou schéma SQL.
- Les valeurs de base de données sont insérées dans le DOM via `textContent`, pas comme HTML exécutable.

## Garde-fous
- Les données absentes sont affichées comme absentes, jamais simulées.
- Les monnaies restent distinctes.
- Aucun taux FX n'est supposé.
- Les permissions restent décidées côté serveur.
- Aucun déploiement ni changement de production.
