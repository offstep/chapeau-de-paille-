# 012 — Refonte du centre des intégrations

## Objectif
Remplacer l'écran technique en tableaux par un centre d'administration responsive, compréhensible et réellement relié aux routes backend existantes.

## Parcours
- Charger catalogue, connexions, outils, permissions, délégations et agents.
- Ajouter une connexion API chiffrée côté serveur.
- Tester une connexion et afficher immédiatement un dialogue d'attente, puis le résultat réel.
- Actualiser, déconnecter ou révoquer une connexion.
- Activer/désactiver un outil.
- Accorder à un agent actif les droits fournisseur et la délégation d'un outil activé.
- Modifier les permissions fournisseur et délégations existantes.

## Règles
- Aucun secret n'est rendu après enregistrement.
- Aucun succès n'est affiché avant confirmation du backend.
- Chaque action a un état occupé, une erreur visible et un retour de succès.
- Aucun pourcentage de progression inventé : le backend ne fournit pas de progression intermédiaire.
- Les actions sensibles restent explicites et ne déclenchent aucun appel fournisseur hors action utilisateur.
- L'interface mobile et desktop doit rester utilisable.

## Hors périmètre
- Modifier les clés existantes, les secrets, le schéma de base ou les permissions par défaut.
- Déclencher une mission ou un appel Claude automatique.
- Modifier les autres sections du dashboard.

## Critères d'acceptation
- Tous les boutons affichés sont reliés à une action ou retirés.
- Le test affiche le dialogue avant l'attente réseau.
- Les erreurs HTTP, réseau et backend sont visibles.
- Les données sont rechargées après chaque mutation.
- Le build invalide les anciens bundles statiques avec des URL versionnées.
