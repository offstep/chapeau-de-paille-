# Spécification — Réparer la compilation du diagnostic technique

**Branche**: `fix/diagnostic-build-spec-kit`  
**Date**: 2026-12-20  
**Statut**: Prêt pour implémentation dans le cadre de la demande utilisateur  
**Autorité**: Demande explicite de poursuivre la correction du diagnostic

## Problème et résultat attendu

Le workflow GitHub Pages échoue pendant `vite build`. Le journal du run 50656714471 identifie une erreur d'analyse JavaScript dans `city-3d/src/diagnostic.js`, ligne 6. Le module de diagnostic ne peut donc pas être livré au navigateur.

Le résultat attendu est que le module soit syntaxiquement valide, que la compilation Vite réussisse et que le diagnostic existant reste accessible depuis l'interface de connexion.

## Périmètre

### Inclus
- Corriger les expressions régulières mal échappées du module diagnostic.
- Corriger la construction du rapport texte pour produire de vrais retours à la ligne.
- Ajouter une vérification automatisée de syntaxe JavaScript afin de détecter une régression avant la compilation.
- Ajouter un script de test et un script de contrôle dans le package frontend.
- Vérifier la compilation de production par GitHub Actions.

### Exclu
- Modifier le fournisseur d'authentification, les rôles, les politiques CORS ou l'API.
- Modifier les permissions GitHub Pages ou Vercel.
- Fusionner dans `main` ou effectuer un déploiement de production sans validation explicite distincte.

## Histoires utilisateur et critères d'acceptation

### US1 — Construire le frontend avec le diagnostic (P1)

En tant qu'opérateur, je veux que le frontend compile avec le module de diagnostic inclus afin de pouvoir inspecter les erreurs de connexion depuis le site.

**Test indépendant** : exécuter le contrôle de syntaxe puis le build Vite.

- Étant donné le code actuel, quand le contrôle de syntaxe est lancé, alors `diagnostic.js` est accepté par Node.
- Étant donné le frontend, quand `npm run build` est lancé, alors Vite termine avec un code de sortie 0.
- Le correctif ne doit pas supprimer les contrôles, le tableau réseau, les erreurs runtime ou l'export du rapport.

## Exigences fonctionnelles

- **FR-001** : Le module `diagnostic.js` MUST être analysable par Node.js 20.
- **FR-002** : Le rapport copié MUST contenir des retours à la ligne entre ses sections.
- **FR-003** : Le package frontend MUST exposer une commande de contrôle de syntaxe et une commande de test.
- **FR-004** : La compilation Vite MUST rester le contrôle final de compatibilité du bundle.

## Sécurité et gouvernance

- Aucun mot de passe, jeton d'accès ou secret ne doit être ajouté aux rapports.
- Aucun changement d'autorisation, de rôle ou de politique de sécurité n'est inclus.
- Les changements restent sur une branche dédiée et une PR ; aucune fusion ni publication de production n'est autorisée par cette spécification.

## Données et intégrations

Aucune migration, donnée persistante ou API nouvelle. Le correctif concerne le JavaScript frontend, les scripts npm et un test Node intégré.

## Cas limites

- Les URL avec protocole doivent être masquées dans les messages d'erreur.
- Le rapport doit conserver les sections même lorsqu'aucune requête ou erreur runtime n'a été capturée.
- Le contrôle de syntaxe doit échouer avec un code non nul si le module redevient invalide.

## Critères de réussite

- **SC-001** : `node --check src/diagnostic.js` réussit.
- **SC-002** : `npm test` réussit.
- **SC-003** : `npm run check` réussit.
- **SC-004** : `npm run build` réussit sur GitHub Actions.

## Hypothèses

Le journal du workflow 50656714471 correspond bien au commit de tête observé, `7a5e1ded36d02f3188f6f09e74b59e07b5cbf472`.