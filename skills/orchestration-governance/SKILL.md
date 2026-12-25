---
name: orchestration-governance
description: "Concevoir ou auditer la coordination entre le CEO, les pôles, responsables et agents : attribution, dépendances, état des missions, budgets, reprises et escalades."
metadata:
  version: 1.0.0
---

# Orchestration Governance

## Objectif

Garantir que chaque mission possède un responsable identifiable, un état fiable, des dépendances explicites et un chemin de résolution des blocages. Cette compétence décrit et contrôle l'orchestration ; elle ne lance pas d'agents et ne modifie pas la configuration de production.

## Entrées requises

- Objectif métier, périmètre et critères de réussite.
- Identifiant de mission et pôle responsable, si déjà attribués.
- Capacités, permissions et limites connues des agents concernés.
- Dépendances, échéances, budget et plafond de consommation.
- Source de vérité de l'état et mécanisme de journalisation.
- Règles d'escalade et autorité de validation.

Marquer chaque information comme déclarée, vérifiée, déduite ou manquante.

## Procédure

1. Décomposer la mission en livrables vérifiables et tâches avec identifiants stables.
2. Choisir un propriétaire unique pour chaque livrable et chaque partition d'état modifiable.
3. Construire le graphe de dépendances ; distinguer les tâches parallélisables des tâches séquentielles.
4. Vérifier que chaque tâche est compatible avec les capacités, permissions et budgets des agents envisagés.
5. Définir les états autorisés : pending, ready, assigned, running, blocked, needs_human, succeeded, failed, cancelled.
6. Définir les conditions d'entrée et de sortie de chaque état, les délais, les tentatives maximales et les règles de reprise.
7. Prévoir une clé de déduplication pour chaque effet externe et un mécanisme empêchant les doubles exécutions.
8. Définir les limites de concurrence, de coût, de durée et de consommation de contexte.
9. Définir comment un responsable réveille ou sollicite ses collaborateurs ; ne pas réveiller tous les agents sans nécessité.
10. Prévoir l'escalade vers le responsable du pôle puis le CEO ou le Président selon la nature du blocage.
11. Comparer les résultats à des métriques de référence avant toute optimisation.
12. Produire un plan d'orchestration et une liste de contrôles à implémenter.

## Garde-fous

- Une compétence ne confère aucune permission et ne crée aucun agent.
- Ne jamais attribuer une tâche à un agent dont les capacités ou autorisations ne sont pas établies.
- Ne pas paralléliser des écritures concurrentes sur un même état partagé sans mécanisme de coordination vérifiable.
- Ne pas relancer aveuglément une tâche ayant pu produire un effet externe.
- Une tâche créée, lancée ou partiellement exécutée n'est pas une tâche réussie.
- Suspendre et escalader en cas de budget dépassé, d'état incohérent ou de propriétaire absent.
- Toute modification de production, création d'agent ou exécution externe exige une autorisation distincte.

## Sortie attendue

Contrat d'orchestration : graphe des tâches, propriétaires, dépendances, transitions d'état, budgets, limites de concurrence, règles de reprise, risques, escalades et critères d'acceptation.

## Tests d'acceptation

- Deux agents ne sont jamais propriétaires en écriture du même livrable sans coordination explicite.
- Une dépendance non satisfaite empêche la tâche aval de passer à running.
- Une reprise après timeout vérifie d'abord si un effet externe a déjà eu lieu.
- Un dépassement de budget bloque les nouvelles tâches et déclenche une escalade.
- Une tâche sans preuve de livrable ne peut pas être déclarée succeeded.
