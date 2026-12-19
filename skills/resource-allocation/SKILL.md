---
name: resource-allocation
description: "Quand plusieurs missions ou unités sollicitent les mêmes ressources humaines, techniques ou financières. Compare les priorités, la capacité disponible et les dépendances pour proposer une répartition sans dépasser les autorisations."
metadata:
  version: 1.0.0
---

# Resource Allocation

## Objectif
Proposer une allocation cohérente des ressources limitées, en privilégiant la réutilisation et la transparence.

## Entrées requises
- Missions et mandats valides.
- Priorités approuvées et échéances.
- Ressources disponibles et capacité réelle.
- Coûts, contraintes et engagements existants.
- Compétences, dépendances et indisponibilités.

## Procédure
1. Écarter toute demande sans mandat valide.
2. Vérifier la disponibilité réelle et éviter le double comptage d'une ressource.
3. Comparer les missions selon priorité approuvée, urgence, impact, risque et dépendances.
4. Identifier les possibilités de mutualisation, réaffectation ou simplification.
5. Préserver les ressources déjà engagées sur des obligations prioritaires.
6. Construire un scénario recommandé et au moins une alternative si l'arbitrage est significatif.
7. Montrer les compromis : mission retardée, capacité restante, coût et risque.
8. Vérifier les plafonds budgétaires et délégations.
9. Soumettre les arbitrages hors délégation à l'autorité compétente.
10. Enregistrer l'allocation approuvée et réévaluer à chaque changement de capacité.

## Garde-fous
- Ne jamais créer un agent, acheter une ressource ou engager une dépense par simple allocation.
- Ne pas dépasser les budgets ou permissions accordés.
- Ne pas présenter une capacité estimée comme une disponibilité confirmée.
- Le score de priorité ne remplace pas une décision réservée au Président.

## Sortie attendue
Plan d'allocation, ressources affectées, capacité restante, conflits, compromis, coûts, hypothèses et validations requises.

## Tests d'acceptation
- Une mission sans mandat ne reçoit aucune ressource.
- Une même ressource ne peut être affectée simultanément au-delà de sa capacité.
- Un dépassement budgétaire entraîne une suspension et une escalade.
- Les arbitrages non délégués restent en attente d'approbation.
