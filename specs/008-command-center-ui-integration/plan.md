# Plan: Intégration du centre de commandement

## Approche technique

Conserver le runtime Three.js vanilla comme hôte et ajouter une couche UI intégrée, plutôt que d'embarquer l'application ZIP entière avec un second routeur, un second store et des routes backend manquantes.

### Étape 1 — Audit et découpage
- Classer les pages/composants du ZIP par réutilisabilité.
- Cartographier les routes du ZIP avec les routes réelles du serveur.
- Identifier les points d'entrée de la navigation et des bureaux 3D.

### Étape 2 — Shell intégré
- Ajouter un panneau de commandement cohérent avec le HUD existant.
- Conserver les accès à la Cité 3D, aux bâtiments et à l'authentification.
- Prévoir un retour accessible et mobile.

### Étape 3 — Modules réels prioritaires
- Réutiliser les motifs Overview/Finance/Activity et les brancher sur les endpoints existants.
- Afficher les budgets IA et contrôles IA uniquement via les routes existantes et leurs permissions.
- Aucun fallback de démonstration silencieux en mode connecté.

### Étape 4 — Modules métier après disponibilité API
- Agents, missions, organisation, skills et intégrations restent masqués ou explicitement en aperçu jusqu'à la disponibilité des endpoints et des tests de droits.
- Définir les contrats minimaux avant d'activer leurs actions d'écriture.

### Étape 5 — Validation
- Build front, tests backend, vérification responsive et navigation.
- Vérifier qu'aucun écran ne présente de fausses données.
- Préparer une PR draft, sans fusion ni déploiement.
