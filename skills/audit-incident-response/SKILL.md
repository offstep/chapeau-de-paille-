---
name: audit-incident-response
description: "Quand une action sensible doit être tracée, qu'une anomalie apparaît ou qu'un incident opérationnel ou de sécurité est signalé. Préserve les faits, limite les effets, escalade selon la gravité et documente la résolution."
metadata:
  version: 1.0.0
---

# Audit and Incident Response

## Objectif

Maintenir une trace fiable des actions et traiter les incidents sans détruire les éléments nécessaires à leur compréhension.

## Procédure de journalisation

Pour chaque événement, enregistrer si disponible :
- Identifiant unique et horodatage UTC.
- Acteur et rôle vérifiés côté serveur.
- Action et ressource concernées.
- Résultat : succès, refus, échec ou attente.
- Motif et identifiant de corrélation.
- Référence à la décision ou mission source.

Ne jamais journaliser des mots de passe, jetons, clés privées, codes OTP ou données biométriques.

## Procédure incident

1. Détecter et qualifier l'incident : sécurité, disponibilité, données, gouvernance ou exécution.
2. Préserver les journaux et éléments de preuve.
3. Évaluer la gravité, l'étendue et les ressources affectées.
4. Si un accès ou une action non autorisée est suspecté, suspendre les opérations concernées et révoquer les sessions ou secrets compromis selon les procédures approuvées.
5. Alerter le responsable compétent et le Président pour tout incident critique.
6. Éviter les corrections destructives avant d'avoir préservé les preuves.
7. Documenter la cause connue, les hypothèses et les inconnues.
8. Proposer des mesures correctives et préventives.
9. Vérifier le retour à un état sûr avant la reprise.
10. Clôturer avec un rapport et des actions de suivi.

## Garde-fous

- Ne jamais masquer ou réécrire un événement d'audit.
- Ne jamais affirmer qu'un incident est résolu sans vérification.
- Ne pas exposer les secrets dans les rapports.
- L'arrêt d'urgence ne doit pas supprimer les données d'audit.

## Sortie attendue

Rapport d'incident : gravité, chronologie, impact, preuves, actions de confinement, état actuel, cause, correctifs et responsable du suivi.

## Tests d'acceptation

- Les secrets sont absents des journaux.
- Les refus d'autorisation sont tracés.
- Un incident critique entraîne l'escalade prévue.
- La reprise exige une vérification explicite de l'état sûr.