# Feature Specification: accès public à la Cité centrale

**Branch**: `feat/public-city-entry-gpt6-20261228`  
**Date**: 2026-12-28  
**Status**: Draft — implementation in progress  
**Owner / approving authority**: Présidence

## Problem and desired outcome

L'écran de connexion masque actuellement toute la Cité centrale. Un visiteur doit pouvoir découvrir et parcourir l'interface 3D dès l'ouverture, sans créer de compte ni s'authentifier. L'authentification reste disponible à la demande pour les fonctions qui nécessitent une identité et des permissions.

## Scope

### In scope
- Déclarer l'overlay de connexion masqué dès le HTML initial, afin d'éviter un flash de l'écran de connexion avant le chargement JavaScript.
- Ouvrir la Cité 3D directement lorsqu'aucune session n'existe.
- Garder un bouton de connexion visible dans l'en-tête.
- Afficher le formulaire d'authentification uniquement à la demande et pour les liens de réinitialisation de mot de passe.
- Restaurer une session existante sans réafficher inutilement le formulaire.
- Après déconnexion, laisser la Cité accessible et remettre le bouton en état « CONNEXION ».
- Autoriser le rendu public de la ville, de ses bâtiments et des contenus statiques.
- Garder les données et actions privées derrière les contrôles d'identité et d'autorisation existants.

### Out of scope
- Rendre publics les comptes, rôles, décisions, portefeuilles, finances, budgets privés, coûts IA privés ou fonctions de gouvernance.
- Modifier les routes backend, les migrations, les rôles, les permissions, les secrets ou le fournisseur d'identité.
- Supprimer Neon Auth ou les parcours de connexion/inscription/réinitialisation.
- Déployer en production ou fusionner automatiquement.

## User stories and acceptance scenarios

### US1 — Entrer dans la Cité sans compte (Priority: P1)

En tant que visiteur, je veux ouvrir la Cité centrale directement, afin de la découvrir sans écran bloquant.

**Independent test**: charger l'application sans session et vérifier que la Cité est visible et que l'écran d'authentification est masqué.

- Given aucune session n'existe, when la page s'ouvre, then la Cité 3D et ses commandes de navigation sont utilisables.
- Given aucune session n'existe, when le visiteur ouvre le bouton « CONNEXION », then le formulaire s'affiche et reçoit le focus.
- Given le visiteur ferme la session, when la déconnexion se termine, then la Cité reste visible et le bouton « CONNEXION » revient.

### US2 — Conserver l'authentification optionnelle et les privilèges (Priority: P1)

En tant qu'utilisateur authentifié, je veux me connecter depuis la Cité, afin d'accéder uniquement aux fonctions correspondant à mon rôle.

**Independent test**: vérifier les états de session et la politique de rôle; les API privées doivent continuer à refuser une requête sans jeton ou sans permission.

- Given un utilisateur admin ou président actif se connecte, when son identité est validée par `/api/me`, then les commandes administratives correspondantes deviennent disponibles.
- Given un utilisateur sans rôle administratif se connecte, when son identité est validée, then la Cité reste accessible mais la gestion des comptes et la gouvernance restent masquées.
- Given aucun jeton valide n'est disponible, when une vue privée tente de charger ses données, then l'appel est bloqué côté client et aucune donnée privée ou simulée n'est affichée.
- Given une URL de réinitialisation de mot de passe est ouverte, when l'application démarre, then le formulaire de réinitialisation reste visible.

## Functional requirements

- **FR-001**: Le HTML initial MUST marquer l'écran d'authentification comme masqué, avant toute exécution JavaScript ou restauration de session.
- **FR-002**: L'application MUST afficher un bouton de connexion visible aux visiteurs non authentifiés.
- **FR-003**: Le formulaire MUST pouvoir être ouvert depuis le bouton de connexion et recevoir le focus.
- **FR-004**: La déconnexion MUST ramener l'application à la Cité publique, sans réafficher un écran bloquant.
- **FR-005**: L'interface MUST déterminer les commandes administratives à partir de l'identité validée par le serveur, jamais d'un rôle fourni par le navigateur.
- **FR-006**: Les appels API privés MUST continuer à exiger un jeton et les autorisations serveur existantes.
- **FR-007**: Une identité sans rôle administratif MUST pouvoir parcourir la Cité, mais MUST NOT accéder aux commandes d'administration.
- **FR-008**: Le parcours de réinitialisation par jeton MUST continuer à ouvrir le formulaire.

## Security, permissions and governance

- L'accès public ne concerne que la présentation statique de la Cité.
- Le serveur reste l'autorité pour les rôles et permissions; les vérifications UI ne sont qu'une couche d'expérience utilisateur.
- `apiRequest` continue d'exiger un jeton pour toute requête protégée.
- Les vues financières, décisions, portefeuille, comptes et gouvernance restent soumises aux permissions serveur existantes.
- Aucun secret, jeton ou identifiant privé n'est ajouté au dépôt.
- Aucun privilège n'est accordé automatiquement à la création d'un compte.

## Data and integrations

- Identité existante : Neon Auth Managed Better Auth.
- API d'identité : `GET /api/me`.
- Aucun changement de schéma ou de contrat API.

## Edge cases and failure modes

- Session absente ou expirée : afficher la Cité et conserver la connexion facultative.
- Session valide mais rôle en attente ou non administratif : afficher la Cité avec un accès de compte limité.
- Échec réseau pendant la connexion : conserver le formulaire ouvert et présenter l'erreur.
- Déconnexion : fermer les overlays de compte et ne pas bloquer la Cité.
- Jeton de réinitialisation présent dans l'URL : ouvrir le formulaire de réinitialisation.

## Success criteria

- **SC-001**: Une ouverture sans session montre la Cité sans écran de connexion.
- **SC-002**: Le bouton de connexion permet toujours d'ouvrir et d'utiliser le parcours existant.
- **SC-003**: Les tests de politique d'accès prouvent que seuls les comptes actifs admin/président sont considérés administrateurs.
- **SC-004**: Les tests et le build du frontend passent.
- **SC-005**: Aucun code backend, permission, migration ou secret n'est modifié.

## Assumptions and unresolved questions

- La Cité 3D et les descriptions institutionnelles sont des contenus publics de présentation.
- Les données réelles des modules métier ne sont pas publiques et restent protégées côté serveur.
