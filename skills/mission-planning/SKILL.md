---
name: mission-planning
description: "Quand une décision ou un objectif autorisé doit être transformé en travail exécutable par une équipe ou un agent. Décompose le résultat en tâches, attribue un responsable, des critères de réussite, des dépendances et des points de contrôle sans dépasser les pouvoirs accordés."
metadata:
  version: 1.0.0
---

# Mission Planning

## Objectif

Transformer une demande autorisée en mission limitée, mesurable, attribuable et auditable.

## Entrées requises

- Décision ou mandat source.
- Résultat attendu et définition du terminé.
- Responsable autorisé.
- Ressources et budget disponibles.
- Échéance et contraintes.
- Risques et dépendances.

## Procédure

1. Vérifier l'existence et la portée du mandat.
2. Reformuler le résultat attendu en termes vérifiables.
3. Décomposer le travail en tâches courtes avec livrables.
4. Affecter chaque tâche à une unité ou un agent disposant des compétences nécessaires.
5. Définir les dépendances, échéances, critères d'acceptation et preuves attendues.
6. Identifier les actions nécessitant une autorisation séparée.
7. Définir les points de contrôle, conditions d'escalade et critères d'arrêt.
8. Enregistrer la mission avant son lancement.
9. Suivre les statuts : proposée, autorisée, planifiée, en cours, bloquée, terminée, annulée.
10. Clôturer uniquement après vérification des livrables.

## Limites d'autorité

- Une mission ne peut pas élargir le mandat qui l'a autorisée.
- Aucun agent ne peut s'auto-attribuer un budget, un accès ou une permission.
- Les actions externes, financières, contractuelles ou destructives exigent les validations prévues par la gouvernance.
- Une mission bloquée doit être signalée, pas marquée artificiellement comme terminée.

## Sortie attendue

Fiche mission avec mandat source, responsable, tâches, ressources, échéances, critères d'acceptation, risques, statut et journal d'événements.

## Tests d'acceptation

- Une mission sans mandat valide ne démarre pas.
- Une tâche sans responsable ou critère de réussite est signalée.
- Un dépassement de budget suspend la mission.
- Une mission n'est terminée qu'après vérification de ses livrables.