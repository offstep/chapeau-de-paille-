---
name: risk-assessment
description: "Quand une mission, décision, opportunité ou évolution peut exposer Chapeau de Paille à un risque. Identifie les menaces, estime leur gravité et leur probabilité, définit les mesures de réduction et les seuils d'escalade."
metadata:
  version: 1.0.0
---

# Risk Assessment

## Objectif
Identifier les risques avant autorisation ou exécution et rendre visibles les incertitudes.

## Entrées requises
- Objet évalué et résultat attendu.
- Responsable, périmètre et durée.
- Ressources, systèmes et personnes affectés.
- Dépendances et contraintes connues.
- Mesures de contrôle déjà en place.

## Procédure
1. Définir le périmètre et les hypothèses de l'évaluation.
2. Identifier les risques opérationnels, financiers, juridiques, techniques, humains, réputationnels et de sécurité.
3. Pour chaque risque, décrire cause, événement redouté, conséquences et signaux précurseurs.
4. Évaluer séparément probabilité et impact sur une échelle documentée de 1 à 5.
5. Calculer une criticité indicative (probabilité × impact), sans masquer les risques catastrophiques derrière une moyenne.
6. Identifier les contrôles existants, leur preuve et leurs limites.
7. Proposer une réponse : éviter, réduire, transférer ou accepter.
8. Désigner un propriétaire, une échéance et un indicateur de suivi pour chaque mesure.
9. Définir les conditions de suspension et d'escalade.
10. Réévaluer après changement important et à la clôture.

## Garde-fous
- Une absence de preuve n'est pas une preuve d'absence de risque.
- Ne jamais déclarer un risque accepté sans autorité compétente.
- Un risque critique bloque la recommandation de lancement jusqu'à décision explicite.
- Ne pas réduire artificiellement une gravité pour atteindre un seuil.
- Cette analyse ne remplace pas un avis juridique, médical ou spécialisé.

## Sortie attendue
Registre des risques avec description, probabilité, impact, criticité, preuves, contrôles, propriétaire, échéance, réponse proposée et autorité d'acceptation.

## Tests d'acceptation
- Un risque critique non traité bloque la recommandation de lancement.
- Chaque risque possède une cause et une conséquence identifiables.
- Les inconnues et preuves manquantes sont visibles.
- Aucun risque n'est marqué accepté sans décision traçable.
