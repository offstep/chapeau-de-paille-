# Registre des décisions

## DEC-001 — Noyau métier indépendant de l'IA

- **Statut :** adopté pour v0.1
- **Décision :** implémenter les permissions, workflows et audits dans des fonctions déterministes indépendantes des fournisseurs IA.
- **Raison :** un modèle IA peut recommander ou préparer une action, mais ne doit pas définir lui-même ses propres pouvoirs.
- **Conséquence :** toutes les actions sensibles passent par le noyau de règles.

## DEC-002 — Refus par défaut

- **Statut :** adopté pour v0.1
- **Décision :** toute action ou permission inconnue est refusée.
- **Raison :** éviter qu'une nouvelle capacité soit automatiquement autorisée.

## DEC-003 — Validation présidentielle des renforts

- **Statut :** adopté selon la Constitution v1.0
- **Décision :** l'État-major évalue les demandes et les présente à la Présidence ; seul le Président peut approuver ou rejeter le renfort.
- **Conséquence :** l'État-major ne déploie qu'une demande au statut approuvé.

## DEC-004 — Effectifs minimaux

- **Statut :** adopté
- **Décision :** les postes de l'organigramme sont des responsabilités logiques, pas une obligation de créer un agent par poste.
- **Conséquence :** mutualiser les compétences compatibles et ne séparer les agents que si la charge, la sécurité ou la qualité l'exige.

## DEC-005 — Mode contrôlé initial

- **Statut :** adopté pour v0.1
- **Décision :** aucune action externe, dépense réelle ou opération irréversible n'est activée dans le premier noyau.
- **Raison :** valider les mécanismes de gouvernance avant de donner une autonomie opérationnelle.
