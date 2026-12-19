# Bibliothèque de compétences — Chapeau de Paille

Cette bibliothèque rassemble des procédures réutilisables pour les fonctions de gouvernance et d'exploitation de Chapeau de Paille.

## Principes

- Les compétences sont des procédures documentées, pas des agents autonomes.
- Elles ne supposent aucun fournisseur de modèle, aucune clé API et aucun service IA externe.
- Elles peuvent être lues par un opérateur humain, un agent compatible avec le format Agent Skills ou adaptées en règles déterministes dans le moteur Node.js.
- Une compétence ne donne jamais de nouveaux pouvoirs à son exécutant.
- Le Président conserve l'autorité finale définie dans la constitution.
- Aucune action externe, financière, contractuelle, destructive ou irréversible n'est exécutée sans autorisation explicite.
- Les résultats, hypothèses, décisions et erreurs doivent être traçables.

## Structure

Chaque compétence réside dans son propre dossier et contient un `SKILL.md` avec un frontmatter YAML (`name`, `description`) et une procédure.

## Compétences initiales

| Compétence | Fonction |
|---|---|
| [decision-governance](./decision-governance/SKILL.md) | Qualifier une décision et appliquer la chaîne d'autorité |
| [opportunity-assessment](./opportunity-assessment/SKILL.md) | Évaluer une opportunité avec le barème officiel |
| [mission-planning](./mission-planning/SKILL.md) | Transformer une décision autorisée en mission contrôlable |
| [daily-executive-briefing](./daily-executive-briefing/SKILL.md) | Préparer le briefing quotidien du CEO au Président |
| [staffing-assessment](./staffing-assessment/SKILL.md) | Évaluer une demande de renfort de l'État-major |
| [audit-incident-response](./audit-incident-response/SKILL.md) | Tracer les actions et traiter les incidents |

## Cycle de vie

1. Proposer une compétence avec un objectif et un périmètre précis.
2. Vérifier les dépendances, permissions, risques et sources.
3. Tester avec des scénarios normaux, limites et refus.
4. Faire approuver la compétence avant son activation.
5. Versionner les changements et conserver un historique.

## Limite actuelle du moteur

Le CEO actuel est un moteur logiciel déterministe. Ajouter des fichiers `SKILL.md` ne lui donne pas automatiquement la capacité de les interpréter. Il faudra ensuite créer un registre de compétences et des adaptateurs explicites pour convertir les procédures compatibles en fonctions testées du moteur.