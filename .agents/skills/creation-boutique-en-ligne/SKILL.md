---
name: creation-boutique-en-ligne
description: Créer, refaire ou raccorder une boutique en ligne mobile en assemblant des modules (sections, catalogue, panier, commande, paiement Mobile Money, administration), avec une identité propre à chaque boutique. À utiliser dès qu'on parle de boutique, e-commerce, vitrine, catalogue, site de vente, admin de boutique ou « inspire-toi de cette maquette », même sans demander un « site ».
version: 2.0.0
---

# Création de boutique en ligne

Une boutique se compose : on choisit seulement les modules utiles, on les vérifie ensemble, on les adapte à la pile existante, puis on prouve que le parcours marche.

## Bibliothèque
| Dossier | Contenu |
|---|---|
| `modules/sections/` | blocs visuels indépendants |
| `modules/features/` | fonctions métier |
| `modules/shared/` | briques techniques communes |
| `modules/integrations/` | services externes |
| `modules/themes/` | système d'identité |
| `lib/` | code des modules `implemented` (pile vanilla) |
| `scripts/` | composition, thèmes, validation, vérification |

Chaque fiche `<couche>/<id>.json` donne : description, propriétés, dépendances, variantes, compatibilité, intégration, tests. `maturity: "spec"` signifie **aucun code fourni** : le dire au client, puis réaliser le module dans son projet. Ne lire que les fiches retenues.

## Méthode
1. **Examiner** le dépôt et le backend : pile, données réelles, paiement, droits, hébergement. Ne rien remplacer qui fonctionne.
2. **Cadrer** : seulement les questions qui changent le résultat (produits, devise, paiements, livraison, qui administre). Ne jamais inventer prix, zones, numéros, avis, stock ou textes légaux.
3. **Choisir les modules.** Un besoin exprimé = un module ; le reste se propose, ne s'impose pas.
4. **Choisir l'identité** (`references/identite.md`) :
   `python3 scripts/generer_theme.py --nom X --secteur mode --registre themes.json`
5. **Composer** : écrire `boutique.json` (voir `exemples/boutique.json`), puis `python3 scripts/composer.py boutique.json`.
   - `capabilities` : uniquement ce que le backend fait réellement, vérifié dans son code.
   - `errors` non vide : corriger avant de coder. `to_build` : modules sans code.
6. **Intégrer** (`references/code.md`)
   - Pile vanilla neuve : `composer.py boutique.json --sortie dossier --donnees donnees.json`, puis raccorder `adapter.js`. `--demo` seulement pour une maquette signalée fictive.
   - Autre pile (React, Vue, PHP…) : garder sa pile ; reprendre la logique de `lib/features/` et les propriétés des sections.
7. **Vérifier** : adapter `exemples/parcours-achat.json` à la boutique, puis
   `python3 scripts/verifier_boutique.py URL --scenario parcours.json`, et regarder la capture. Code 2 = non exécuté, donc non vérifié. Relire `references/erreurs.md`.
8. **Livrer** en disant : modules installés, modules à construire, tests exécutés avec quelles données, ce qui n'a pas été testé.

## Limites à ne pas franchir
- Prix, remises, frais et totaux sont calculés par le serveur.
- Aucun secret côté navigateur ; droits vérifiés en base.
- Texte dynamique : `esc()` ; URL : `safeUrl()` ; jamais de donnée dans un `onclick`.
- Une capture de paiement ne prouve rien : un humain vérifie le compte.
- Pas de faux avis, faux compte à rebours ou fausse rareté.
- Publier, déployer, migrer une base ou déclencher un paiement exige une autorisation explicite.

## Étendre la bibliothèque
Voir `references/ajouter-un-module.md`.