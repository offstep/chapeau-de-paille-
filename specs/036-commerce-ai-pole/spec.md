# 036 — Pôle Commerce AI

## Objectif
Créer un pôle opérationnel de commerce autonome au sein de Chapeau de Paille. Il gère deux lignes : (1) commercialiser les produits appartenant à l'organisation ou à ses boutiques, dont Offstep ; (2) détecter, sourcer et revendre des produits tiers lorsque rentabilité, conformité et capacité logistique sont démontrées.

Le pôle est une unité organisationnelle rattachée au ministère Économie & Commerce. Il ne crée pas un nouveau ministère ni une hiérarchie d'agents artificielle.

## Décisions produit
- Niveau d'autonomie demandé : maximum, dans un mandat explicite et plafonné.
- Un directeur coordonne les capacités spécialisées. Les spécialistes sont mutualisés et activés à la demande ; pas d'agent permanent par canal sans charge le justifiant.
- Deux lignes commerciales : catalogue propriétaire et sourcing/revente.
- Un catalogue central sert de source de vérité pour produits, variantes, prix, coûts, disponibilité et médias.
- Les connecteurs exposent leurs capacités réelles ; une plateforme non compatible ne doit jamais être simulée comme connectée.
- Facebook Marketplace est un canal cible, mais aucune automatisation ne contourne l'absence d'API officielle autorisée. Si aucune interface officielle utilisable n'est disponible, l'agent prépare les annonces et indique la publication manuelle requise.
- Les dépenses commerciales, le coût IA, le budget publicitaire et le fonds de roulement sont des enveloppes distinctes. Le plafond IA de 3 USD est un garde-fou séparé ; il ne constitue pas un budget d'achat ou de publicité.

## Responsabilités
- Président : définit mandat, limites de dépenses, marchés autorisés et droit d'arrêt.
- Directeur Commerce AI : propose le plan commercial, répartit les travaux et rend compte.
- Agents spécialistes à la demande : sourcing, économie unitaire, catalogue, publication, service client, commandes/logistique et contrôle financier. La recherche et l'intelligence de marché sont mutualisées avec le pôle Intelligence & Stratégie existant, qui conserve son mandat propre.
- Système : applique autorisations, limites, idempotence, traçabilité et arrêts automatiques.

## Parcours A — Vente des produits propres
1. Importer le catalogue propriétaire depuis une source autorisée.
2. Normaliser produits, variantes, médias, prix, disponibilité et restrictions.
3. Sélectionner les canaux réellement connectés et compatibles.
4. Générer les annonces à partir de faits vérifiés et adapter les champs à chaque canal.
5. Publier ou mettre à jour via une API officielle autorisée ; sinon produire un brouillon exportable.
6. Synchroniser commandes, disponibilité et statuts lorsque le canal le permet.
7. Répondre aux clients dans les limites de prix, stock, livraison et retours configurés.

## Parcours B — Sourcing et revente
1. Détecter des hypothèses produit et documenter les preuves de demande.
2. Comparer plusieurs fournisseurs, vérifier identité, conditions, disponibilité, délais et coûts rendus.
3. Calculer la marge contributive après coût produit, transport, droits/taxes, frais plateforme/paiement, retours, publicité et coûts variables.
4. Exclure les produits à risque juridique, sécurité, propriété intellectuelle, qualité ou logistique non résolu.
5. Ajouter un produit au catalogue uniquement lorsque fournisseur, coût rendu, stock, délais, droits de revente et budget sont vérifiés.
6. Commander automatiquement uniquement si un mandat financier actif définit devise, plafond par commande, plafond cumulé, fournisseurs autorisés et limite de perte ; sinon préparer une demande sans paiement.
7. Réévaluer les marges et suspendre les annonces si coût, stock ou délai sort des seuils.

## Exigences fonctionnelles
- FR-001 : créer Commerce AI en réutilisant le type « pole », les routes /api/poles et la table pole_mandates déjà présents ; le rattacher explicitement au ministère Économie & Commerce. Ne pas recréer le modèle organisationnel ni ajouter une nouvelle couche de pôles.
- FR-002 : la page affiche état, directeur, missions, agents mobilisés, canaux, catalogue, commandes, dépenses, revenus, marge et alertes.
- FR-003 : distinguer catalogue propriétaire et produits sourcés/revendus.
- FR-004 : chaque canal possède un adaptateur déclarant ses capacités : catalogue, annonces, stock/prix, commandes, messages, remboursements et annulations.
- FR-005 : une action n'est proposée que si canal, compte et permissions la supportent réellement.
- FR-006 : secrets de connexion côté serveur dans le coffre existant ; jamais dans les skills, le navigateur ou les journaux.
- FR-007 : annonces fondées sur des données vérifiées ; pas de faux avis, fausse rareté, caractéristiques inventées ou prix trompeurs.
- FR-008 : stock et commandes synchronisés avec idempotence ; les événements répétés ne créent ni commande ni paiement en double.
- FR-009 : négociations automatiques limitées par un prix plancher et des conditions configurés.
- FR-010 : commandes, messages et retours respectent règles du canal, consentement et délais configurés.
- FR-011 : achats fournisseurs autonomes seulement dans un mandat préalablement autorisé et plafonné ; sinon bloquer et demander une décision.
- FR-012 : plafonds distincts pour achats, publicité, remboursements, frais de plateforme et coût IA.
- FR-013 : plafond IA de 3 USD indépendant ; aucun transfert implicite depuis le fonds commercial.
- FR-014 : bénéfice calculé par devise, sans conversion implicite.
- FR-015 : toute action externe journalise acteur, mandat, canal, compte, objet, coût estimé/réel, statut, clé idempotente et preuve de résultat.
- FR-016 : coupe-circuit suspend les nouvelles publications, achats et messages automatisés ; les opérations engagées restent visibles et réconciliables.
- FR-017 : mode simulation sans publication, commande, paiement ni contact client.
- FR-018 : actions indisponibles via API officielle restent en brouillon manuel ; aucun contournement par automatisation de navigateur.

## Critères d'acceptation
- AC-001 : pôle visible sous Économie & Commerce, sans duplication d'un ministère.
- AC-002 : les deux lignes commerciales sont séparées dans données et rapports.
- AC-003 : canal sans capacité de publication ne peut recevoir le statut « publié ».
- AC-004 : Facebook Marketplace reste non publiable automatiquement tant qu'une intégration officielle autorisée n'est pas disponible et validée.
- AC-005 : commande fournisseur au-dessus d'un plafond, hors fournisseur autorisé ou sans fonds disponibles bloquée avant tout effet externe.
- AC-006 : événement de commande rejoué ne génère aucun doublon.
- AC-007 : marge négative, rupture ou hausse de coût au-delà du seuil suspend l'annonce et déclenche une alerte.
- AC-008 : distinguer commande, paiement en attente et paiement encaissé.
- AC-009 : coût IA comptabilisé séparément et sous son plafond.
- AC-010 : coupe-circuit empêche toute nouvelle action externe automatisée et conserve la traçabilité.
- AC-011 : tests couvrent les deux lignes, les canaux, erreurs fournisseur, doublons, remboursements et limites de dépenses.

## Hors périmètre de cette tranche
- Création d'un système de paiement ou compte bancaire.
- Contournement des restrictions ou politiques des marketplaces.
- Déploiement d'un agent par marketplace sans besoin démontré.
- Achat, publicité ou engagement réel avant configuration et validation des mandats financiers et intégrations.

## État initial confirmé par l'audit du code
- Le schéma existant autorise déjà organizational_units.unit_type='pole' (migration 010), et le ministère actif « Économie & Commerce » existe déjà dans la base principale.
- Le pôle « Intelligence & Stratégie » existe déjà, avec l'agent ATLAS actif et un mandat de recherche/analyse de marché. Commerce AI doit consommer cette capacité plutôt que créer un second pôle de recherche.
- Le service command-center expose GET/POST /api/poles, GET/PUT /api/poles/:id et inclut les pôles dans l'overview.
- pole_mandates stocke directeur, mandat, objectifs, autonomie, cadence et plafonds par cycle/mois (migrations 011/024).
- Le formulaire actuel de création de pôle n'expose pas le rattachement parent, les budgets, la cadence ni l'autonomie. L'API de création accepte parent_id, autonomy_enabled, cadence_minutes, cycle_budget_limit et monthly_budget_limit ; l'API de modification accepte les budgets et l'autonomie, mais pas parent_id.
- Le formulaire de modification n'expose que le directeur parmi ces paramètres. L'API de modification remet autonomy_enabled à false si le champ est omis ; ce comportement doit être corrigé pour éviter une désactivation involontaire.

## Dépendances à résoudre
- Auditer routes, types d'unités, dashboard, décisions, portefeuille central et journaux existants. Le modèle pole, les routes /api/poles et pole_mandates existent déjà ; vérifier leurs lacunes avant toute migration.
- Réconcilier la branche APInex/ECC avant de fixer le numéro définitif de migration.
- Inventorier API officielles et conditions d'accès par pays/canal ; ne pas coder une capacité supposée.
- Définir mandats : devises, capital initial, plafond par achat, plafond cumulé, plafond publicitaire, perte maximale, prix planchers et fournisseurs autorisés.
- Vérifier exigences fiscales, protection du consommateur, importation et propriété intellectuelle pour chaque marché.
