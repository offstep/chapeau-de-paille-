# Spécification : deuxième génération de compétences de la holding

## Contexte

La bibliothèque initiale de Chapeau de Paille couvre déjà la gouvernance, l'évaluation d'opportunités, la planification de missions, le staffing, les ressources, les risques, les incidents, les briefings et la recherche. L'audit d'Agentic Awesome Skills a identifié des méthodes complémentaires à adapter sans importer les instructions ou dépendances tierces telles quelles.

## Objectif

Ajouter six procédures originales et contrôlées pour renforcer l'acquisition, la rentabilité, la production de contenu, la sécurité, l'évaluation des agents et la gouvernance de l'orchestration.

## Périmètre

- orchestration-governance
- customer-acquisition
- revenue-engineering
- content-production
- security-engineering
- agent-evaluation

## Exigences fonctionnelles

1. Chaque skill doit être une procédure réutilisable, pas un agent ni un mécanisme d'exécution.
2. Chaque skill doit préciser objectif, entrées, procédure, garde-fous, sortie et tests d'acceptation.
3. Les compétences commerciales doivent distinguer preuves, hypothèses, engagements, ventes et revenus encaissés.
4. Les compétences de contenu et d'acquisition ne doivent jamais publier, contacter ou dépenser sans autorisation explicite.
5. La compétence sécurité doit rester défensive et respecter le périmètre autorisé.
6. L'évaluation des agents doit inclure une baseline, des cas limites, des erreurs critiques et des mesures de coût/latence.
7. L'orchestration doit préciser propriétaire unique, état, dépendances, reprise, idempotence, budget et escalade.
8. Chaque skill est enregistré avec statut documented jusqu'à validation effective.
9. Les scénarios déclaratifs ne sont pas réputés exécutés.
10. Aucun adaptateur runtime ni permission n'est créé par cette spécification.

## Exigences non fonctionnelles

- Instructions indépendantes d'un fournisseur ou d'un framework lorsque possible.
- Aucune clé, donnée sensible ou instruction non fiable intégrée.
- Provenance et limites des méthodes documentées.
- Aucun import de texte tiers sans examen de licence et attribution.

## Critères d'acceptation

- Les six fichiers existent et respectent le format du catalogue.
- Le registre contient six identifiants uniques avec statut documented.
- Les scénarios référencent uniquement des skills existants.
- Le README décrit les nouvelles compétences et rappelle les limites runtime.
- Le validateur structurel passe ; les tests comportementaux restent séparés.
