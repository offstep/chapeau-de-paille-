# Feature Specification: Intégration du centre de commandement

**Feature Branch**: `feat/command-center-ui-integration`
**Created**: 2026-12-22
**Status**: Draft

## Objectif

Réutiliser les éléments pertinents de `chapeau-command-center.zip` dans l'application de la Cité 3D, sans remplacer l'expérience 3D ni créer une seconde application déconnectée.

## Décisions produit

- La Cité 3D reste l'accueil et le repère spatial de l'organisation.
- Les institutions/bâtiments ouvrent les espaces métier correspondants : Présidence, État-major, Finances, Technologie, Opérations et Archives.
- Réutiliser les composants, la hiérarchie de navigation, les pages et les motifs d'interaction du ZIP ; ne pas recopier aveuglément son application autonome.
- Adapter le style du ZIP (clair, verre, accent brun) à l'identité existante de la Cité 3D (bleu nuit, or, surfaces translucides).
- Le backend existant et ses règles d'accès restent la source de vérité.
- Aucune donnée fictive ne doit être présentée comme réelle. Si un module n'a pas de route backend, il doit être explicitement indisponible/en aperçu, pas simuler une connexion.
- Conserver l'authentification actuelle ; aucun jeton ne doit être stocké ou exposé par le nouveau front.
- USD reste la devise principale ; toute équivalence XOF est informative et séparée de la comptabilité.

## Périmètre MVP

1. Un espace de commandement intégré à la maquette, accessible depuis les bureaux et la navigation existante.
2. Réutilisation de motifs visuels et fonctionnels du ZIP : cartes KPI, listes d'événements, statuts, filtres, formulaires de mission/agent lorsque les API existent.
3. Connexion uniquement aux routes réellement disponibles.
4. États de chargement, vide, erreur et accès refusé.
5. Responsive desktop/mobile, fermeture/retour à la Cité 3D, navigation clavier et respect de prefers-reduced-motion.

## Hors périmètre

- Déployer ou publier l'application.
- Fusionner cette branche ou la PR financière.
- Ajouter des secrets fournisseurs ou lancer des appels IA réels.
- Créer tout le backend d'intégrations (OAuth, MCP, permissions et grants) dans cette tranche.
- Remplacer le moteur Three.js ou le modèle 3D existant.

## Contraintes d'intégration constatées

Le front du ZIP est une application React 19 + TypeScript avec son propre shell, son store et un contrat API étendu. Son README indique explicitement que l'écran de connexion n'est pas inclus et que les routes métier doivent être fournies par le backend.

Les routes confirmées dans le backend actuel couvrent notamment l'identité, les décisions, les finances, le portefeuille, les revenus et l'administration IA. Les routes du contrat ZIP pour agents, missions, organisation, skills, événements, entreprises et intégrations ne sont pas encore exposées par le serveur actuel. Ces pages ne doivent donc pas être activées en mode réel avant l'implémentation et les tests des endpoints correspondants.

## Critères d'acceptation

- [ ] L'entrée dans le centre de commandement ne détruit pas la scène 3D ; le retour restaure la vue.
- [ ] Les modules réutilisés ont une identité visuelle cohérente avec la Cité 3D.
- [ ] Les données financières proviennent exclusivement de l'API existante.
- [ ] Les modules sans endpoint réel affichent un état honnête et n'inventent aucune donnée.
- [ ] L'authentification et les autorisations restent contrôlées côté serveur.
- [ ] Le build existant et les tests backend passent.
- [ ] Aucun déploiement ni merge n'est effectué dans cette tâche.
