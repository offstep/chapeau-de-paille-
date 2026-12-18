# Premier ministre — moteur décisionnel v0.2

## Responsabilité
Le Premier ministre analyse les opportunités, prépare des propositions, coordonne les missions dans les limites qui lui sont déléguées et remet un briefing au Président. Il ne possède pas le pouvoir de trancher les décisions réservées.

## Évaluation d'opportunité
Chaque critère est noté de 0 à 5. La note globale est une somme pondérée sur 100.

| Critère | Poids |
|---|---:|
| Demande du marché | 20 |
| Capacité de monétisation | 15 |
| Récurrence des revenus | 20 |
| Potentiel de marge | 15 |
| Facilité d'acquisition client | 10 |
| Efficacité du capital | 10 |
| Maîtrise des risques | 5 |
| Alignement stratégique | 5 |

Règles initiales :
- Score >= 75 et risque non critique : proposition de pilote, soumise au Président.
- Score de 55 à 74 : étude complémentaire sans engagement financier.
- Score inférieur à 55 : recommandation de rejet ou d'archivage.
- Risque critique : aucun pilote recommandé, quel que soit le score.

Ces seuils sont des paramètres de départ, pas des vérités économiques. Le Président peut les faire évoluer.

## Cycle de décision
1. Un rôle autorisé soumet une proposition.
2. Le moteur valide les données et calcule l'évaluation.
3. La proposition est enregistrée en statut `pending`.
4. Le Président approuve ou rejette avec une justification.
5. Chaque transition est enregistrée dans `audit_events`.

Le Premier ministre ne peut pas approuver sa propre proposition. L'action `decide_proposal` est accordée uniquement au rôle `president`.

## Briefing quotidien
Le service lit désormais les opportunités, missions, incidents d'audit et agrégats financiers depuis Neon, puis enregistre le rapport produit dans `reports`. Les montants restent séparés par devise afin de ne pas additionner des monnaies différentes.

Le briefing agrège :
- décisions en attente ;
- missions actives ;
- incidents ;
- opportunités prioritaires ;
- résumé financier fourni par les services.

## Couche de persistance
La connexion est ouverte côté serveur uniquement par `src/infrastructure/database.mjs`. La variable `DATABASE_URL` est requise. Le driver PostgreSQL utilise des requêtes paramétrées et des transactions pour coupler les décisions à leur événement d'audit.

## Limites actuelles
- Pas encore d'authentification ni de gestion de sessions.
- Aucun endpoint HTTP n'est exposé.
- Aucun modèle LLM n'est branché.
- Aucun agent externe n'est exécuté.
- La validation du rôle doit être alimentée par une identité vérifiée côté serveur avant toute mise en production.
