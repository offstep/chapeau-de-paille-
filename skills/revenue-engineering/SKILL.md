---
name: revenue-engineering
description: "Évaluer et concevoir un modèle de revenus : offre, tarification, coûts variables, marge, récurrence, scénarios, seuil de rentabilité et économie unitaire."
metadata:
  version: 1.0.0
---

# Revenue Engineering

## Objectif

Vérifier qu'une offre peut produire des revenus soutenables et que son prix, ses coûts et son mode de vente sont cohérents. Cette compétence calcule et recommande ; elle n'engage aucune dépense et ne modifie aucun prix en production.

## Entrées requises

- Offre, segment client et résultat promis.
- Prix envisagé, devise, taxes et conditions commerciales connues.
- Coûts variables par vente ou par client.
- Coûts fixes, coûts d'acquisition et coûts de service.
- Volumes, fréquence d'achat, churn et durée de vie si observés.
- Hypothèses, période d'analyse et sources des données.

## Procédure

1. Décrire précisément l'unité économique analysée : commande, client, abonnement, siège ou transaction.
2. Séparer prix affiché, chiffre d'affaires facturé, revenu encaissé et revenu reconnu si pertinent.
3. Lister les coûts directs, variables, frais de paiement, livraison, support, infrastructure, IA, remboursements et commissions.
4. Calculer la marge contributive par unité : revenu net de l'unité moins coûts variables associés.
5. Calculer le coût d'acquisition seulement si les dépenses attribuables et les nouveaux clients sont connus.
6. Pour les abonnements, analyser revenu récurrent, churn, rétention et cohortes ; ne pas extrapoler une durée de vie non observée.
7. Calculer le seuil de rentabilité avec coûts fixes et marge contributive, en explicitant les hypothèses.
8. Construire des scénarios prudent, central et favorable ; faire varier les facteurs les plus incertains.
9. Tester la sensibilité au prix, au volume, au churn, aux coûts fournisseurs et au coût de service.
10. Comparer les options tarifaires : forfait, abonnement, usage, paliers, commission ou frais d'installation.
11. Documenter les conditions de remboursement, impayés, taxes et risques de concentration.
12. Formuler une recommandation et les données à collecter avant décision.

## Garde-fous

- Ne jamais confondre chiffre d'affaires, marge, bénéfice et trésorerie.
- Ne jamais présenter une projection comme un résultat réalisé.
- Ne pas inventer de coûts, taux de churn, conversion ou durée de vie client.
- Signaler les coûts oubliés et les hypothèses qui dominent le résultat.
- Un modèle rentable sur le papier n'autorise pas un investissement.
- Toute modification de prix, contrat, facturation ou dépense exige une validation de l'autorité compétente.

## Sortie attendue

Modèle économique documenté : définitions, hypothèses, coûts, calculs, scénarios, sensibilité, seuil de rentabilité, risques et recommandation.

## Tests d'acceptation

- Le revenu encaissé est distingué du revenu simplement prévu ou facturé.
- Les coûts variables sont inclus dans la marge contributive.
- Un seuil de rentabilité précise les coûts fixes, la marge unitaire et la période.
- Les données manquantes produisent une fourchette ou un statut inconnu, pas une précision artificielle.
- Aucun prix ni contrat n'est modifié par cette compétence.
