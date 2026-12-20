# Étape 1 — Portefeuille central

## Objectif
Créer un portefeuille opérationnel partagé, visible et auditable, qui centralise les soldes, dépôts, paiements et dépenses de l'organisation.

## Périmètre livré dans cette première tranche
- Comptes centraux distincts par devise (EUR, USD et XOF initialement).
- Registre des moyens de paiement : virement, carte bancaire, mobile money et prestataires.
- Registre des transactions avec statut, référence, auteur et approbateur.
- Demandes de dépôt, dépense, paiement ou remboursement.
- Soldes calculés à partir des seules transactions comptabilisées (posted), jamais saisis manuellement.
- Paramètres de sécurité : paiements externes et émission de cartes désactivés par défaut.

## Circuit de contrôle
1. Un agent ou responsable soumet une demande avec montant, devise et motif.
2. La demande reste en attente et ne modifie aucun solde.
3. La Présidence examine et approuve ou rejette.
4. Une transaction ne peut être comptabilisée qu'après approbation et confirmation de l'opération réelle.
5. Chaque mouvement conserve l'auteur, l'approbateur, la référence et son historique.

Aucun agent ne peut s'attribuer un budget, créditer le portefeuille ou confirmer son propre paiement. Une approbation ne signifie pas que le paiement externe a été exécuté.

## Sécurité des cartes
La base ne stocke jamais le numéro complet d'une carte (PAN), le CVV, le PIN, les identifiants bancaires ou les secrets API. Une future intégration de carte devra passer par un prestataire agréé et ne conserver qu'un identifiant/token de référence et des métadonnées non sensibles.

## Limites explicites
Cette migration ne crée pas de compte bancaire, ne commande pas de carte physique ou virtuelle et ne déplace pas d'argent. Ces opérations nécessitent un prestataire de paiement/bancaire, une vérification réglementaire, des clés sécurisées et une validation distincte. Le portefeuille est d'abord un registre interne fiable.

## Migration
Appliquer migrations/002_central_wallet.sql au projet Neon chapeau-de-paille (PostgreSQL 17). Les comptes EUR, USD et XOF sont initialisés à solde nul. La migration est réexécutable.


## Analyse financière et coûts IA

La migration complémentaire `migrations/003_finance_analytics.sql` ajoute :
- un journal des appels IA avec fournisseur, modèle, tokens, coût, devise, agent, mission et référence unique ;
- un registre de revenus qui reste en attente jusqu'à confirmation présidentielle ;
- une catégorie de dépense pour séparer les coûts IA des autres dépenses et éviter le double comptage.

Le tableau de bord financier est exposé par `GET /api/finance/overview`. Le bénéfice net est calculé séparément pour chaque devise : revenus confirmés moins dépenses opérationnelles comptabilisées moins coûts IA enregistrés. Aucune conversion EUR/USD/XOF n'est supposée.

Les routes `POST /api/ai-usage` et `POST /api/revenues` sont protégées par rôle. Une consommation IA exige une référence unique ; un revenu n'entre dans les revenus encaissés qu'après confirmation présidentielle et référence externe. Les données doivent provenir des relevés réels des fournisseurs et des paiements reçus.
