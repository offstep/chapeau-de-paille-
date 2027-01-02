# Plan — Pôle Commerce AI

## Principe
Réutiliser le noyau organisationnel, moteur de missions, portefeuille central, registre de décisions, permissions, skills et journaux existants. Ne pas ajouter un second orchestrateur, portefeuille ou couche d'agents parallèle.

## État confirmé
Le modèle pole existe déjà : migration 010 autorise le type pole ; migration 011 crée pole_mandates ; migration 024 répare cette table ; command-center-service expose les routes de base. Le travail doit étendre les capacités manquantes, pas créer un second système.

Le formulaire actuel n'exposait pas parent_id, autonomie, cadence ni plafonds de cycle/mois. Cette PR ajoute ces contrôles, un sélecteur de ministères actifs (avec Économie & Commerce présélectionné), et corrige le PUT pour préserver les champs omis. La base principale contient déjà le ministère Économie & Commerce et le pôle Intelligence & Stratégie avec ATLAS actif : réutiliser ce dernier pour la veille et la recherche, sans dupliquer sa mission.

## Audit préalable obligatoire
1. Cartographier le modèle organizational_units, les types, routes de création/affectation, navigation et politiques d'accès.
2. Cartographier tables et services pour missions, décisions, budget, revenus, dépenses, fournisseurs, connexions et audit.
3. Vérifier la branche de réconciliation #90 et les migrations intégrées à main avant de choisir un numéro.
4. Identifier les fichiers détenus par d'autres PR ouvertes et éviter les conflits.
5. Inventorier les canaux et leurs API officielles, preuves, limitations et disponibilité régionale.

## Tranches
### T1 — Modèle organisationnel et gouvernance
- Réutiliser le type pole et les routes existantes.
- Rattacher Commerce AI au ministère Économie & Commerce via parent_id.
- Réutiliser décisions, permissions et journal d'audit.
- Définir mandats commerciaux et enveloppes séparées.

### T2 — Données commerciales
- Catalogue unifié avec provenance de chaque champ.
- Séparation propriétaire / sourcé.
- Variantes, médias, coût rendu, prix plancher, stock et vérification fournisseur.
- Commandes, événements, paiements et remboursements idempotents.

### T3 — Skills et direction
- Réutiliser product-opportunity-research, supplier-discovery, commerce-unit-economics et inventory-replenishment-planning.
- Ajouter marketplace-channel-operations après revue et tests.
- Directeur de pôle planifie et délègue ; spécialistes mutualisés à la demande.

### T4 — Connecteurs
- Interface de capacités par canal.
- Commencer par un canal avec API officielle et accès réellement disponible.
- Facebook Marketplace reste en brouillon manuel tant qu'une API officielle autorisée ne couvre pas les actions visées.
- Secrets côté serveur, webhooks signés, exécution idempotente.

### T5 — Simulation et lancement progressif
- Simuler catalogue, annonces, commandes, messages, retours et achats.
- Tests d'intégration sur comptes de test.
- Activer d'abord lecture/synchronisation, puis publication, service client et enfin achats dans les mandats plafonnés.
- Mesurer marge contributive réelle, incidents, remboursements et coûts IA avant extension.

## Fichiers probables
À confirmer par l'audit de code : migrations SQL et validations du type d'unité ; services d'organisation, permissions et missions ; contrats API ; pages/navigation dashboard ; catalogue/connecteurs/événements ; tests ; registres de skills et de travail.

## Risques
- Divergence de PR/migrations : aucune migration numérotée avant réconciliation de main.
- API marketplace indisponible : capability=false et brouillon manuel, pas de scraping ni automatisation de contournement.
- Dépenses involontaires : fail-closed, mandats plafonnés, réservations transactionnelles et arrêt d'urgence.
- Stock divergent : source de vérité explicite, synchronisation idempotente et suspension automatique.
- Fausse rentabilité : marge contributive complète, données sourcées, séparation commandes/paiements/encaissements.
- Agent trop puissant : permissions côté serveur ; un skill ne confère jamais d'autorité.

## Vérification
Tests migration/rétrocompatibilité, droits/isolation, plafonds/réservations, idempotence, capacités de canal, simulation et CI backend/dashboard. Aucun achat, publication ou paiement réel pendant les tests.
