# Tâches — Pôle Commerce AI

## Audit et conception
- [x] T001 Auditer modèle organisationnel, types d'unités et affichage : pole existe déjà via migration 010 et Command Center.
- [ ] T002 Auditer missions, décisions, permissions, budget, portefeuille et audit.
- [ ] T003 Réconcilier PR ouvertes et séquence de migrations avant d'attribuer un numéro.
- [ ] T004 Inventorier canaux, API officielles, capacités et restrictions régionales.
- [ ] T005 Définir contrats de données catalogue, produits sourcés, commandes et événements.

## Fondations du pôle
- [x] T006 Réutiliser le type d'unité pole existant ; aucune migration de type supplémentaire requise.
- [ ] T007 Créer Commerce AI sous Économie & Commerce et afficher sa page en réutilisant /api/poles.
- [ ] T008 Vérifier puis compléter permissions du directeur et des agents spécialistes.
- [ ] T009 Étendre les mandats existants sans remplacer pole_mandates ; distinguer achats, publicité, remboursements, fonds de roulement et coût IA.
- [ ] T010 Valider en CI la préservation des champs omis dans PUT /api/poles/:id, le rattachement parent et les tests de droits, hiérarchie et coupe-circuit (correctif et premiers tests ajoutés dans cette PR ; validation CI en attente).

## Commerce propriétaire et sourcing
- [ ] T011 Créer le catalogue unifié et la provenance des champs.
- [ ] T012 Séparer produits propriétaires des produits sourcés/revendus.
- [ ] T013 Intégrer recherche produit, sourcing, économie unitaire et réapprovisionnement existants.
- [ ] T014 Implémenter vérification fournisseur et coût rendu.
- [ ] T015 Implémenter commandes fournisseurs avec mandat, réservation, plafond et idempotence.

## Distribution et opérations
- [ ] T016 Définir contrat d'adaptateur et registre de capacités par canal.
- [ ] T017 Implémenter le premier connecteur officiel validé.
- [ ] T018 Implémenter annonces, stock/prix et commandes selon capacités réelles.
- [ ] T019 Implémenter messagerie client avec consentement et limites de négociation.
- [ ] T020 Maintenir Facebook Marketplace en brouillon manuel tant que l'API officielle autorisée n'est pas disponible.
- [ ] T021 Ajouter tests webhooks, doublons, erreurs, annulations, remboursements et indisponibilité fournisseur.

## Validation et activation
- [ ] T022 Ajouter le mode simulation sans effets externes.
- [ ] T023 Construire dashboard financier par devise et ligne commerciale.
- [ ] T024 Vérifier rapports de marge et rapprochements.
- [ ] T025 Exécuter CI backend, tests dashboard, revue sécurité et tests d'intégration.
- [ ] T026 Préparer un pilote avec limites configurées et bouton d'arrêt ; aucune action réelle sans mandat financier explicite.
