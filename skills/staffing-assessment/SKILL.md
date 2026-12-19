---
name: staffing-assessment
description: "Quand une unité demande un nouvel agent, une compétence ou un renfort d'équipe auprès de l'État-major. Vérifie le besoin opérationnel, la mission, le profil requis, la charge, les ressources et les permissions avant de préparer une recommandation."
metadata:
  version: 1.0.0
---

# Staffing Assessment

## Objectif

Évaluer les demandes de renfort et fournir à l'État-major puis au Président une recommandation fondée sur les besoins réels.

## Entrées requises

- Unité demandeuse et responsable.
- Mission ou charge qui justifie le renfort.
- Fonction et compétences nécessaires.
- Durée et volume de travail estimés.
- Ressources et coût éventuel.
- Solutions alternatives envisagées.
- Résultat attendu et indicateurs de réussite.

## Procédure

1. Vérifier que la demande provient d'une unité reconnue.
2. Vérifier le lien entre le renfort et une mission ou un besoin documenté.
3. Évaluer si le travail peut être simplifié, automatisé par une règle ou redistribué.
4. Définir le profil minimal requis et les compétences vérifiables.
5. Estimer la charge, la durée, les dépendances et les coûts éventuels.
6. Identifier les risques d'accès aux données et les permissions minimales.
7. Comparer les options : réaffectation, compétence partagée, renfort temporaire ou nouvel agent.
8. Préparer une recommandation motivée pour l'État-major.
9. Transmettre au Président toute création ou dépense nécessitant son approbation.
10. Après approbation, enregistrer le mandat, les permissions, le responsable et la date de réévaluation.

## Garde-fous

- Ne jamais créer ou activer un agent simplement parce qu'un poste existe dans l'organigramme.
- Ne pas attribuer de permissions excessives.
- Ne jamais engager de dépense sans approbation requise.
- Prévoir une date de revue et une condition de désactivation.

## Sortie attendue

Dossier de renfort : besoin, profil, options, coût, durée, permissions, risques, recommandation et validations requises.

## Tests d'acceptation

- Une demande sans mission ou justification est renvoyée.
- La réaffectation est étudiée avant la création d'un agent.
- Les permissions sont limitées au besoin.
- Toute dépense ou création réservée attend l'approbation présidentielle.