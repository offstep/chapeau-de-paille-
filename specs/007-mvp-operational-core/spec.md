# MVP opérationnel — noyau de pilotage

## Objectif
Livrer une première version utilisable rapidement, en réutilisant le backend existant. Le MVP n'est pas une plateforme multi-tenant ni un système d'agents à grande échelle.

## Parcours prioritaire
1. Le Président se connecte avec Neon Auth.
2. Il consulte les chiffres réels disponibles : trésorerie, coûts IA, revenus encaissés, dépenses et résultat net.
3. Il peut consulter les décisions en attente et le briefing opérationnel déjà fournis par l'API.
4. Un agent doté d'une identité de service peut appeler le gateway IA existant, dans les limites budgétaires configurées.
5. Les résultats et coûts sont présentés sans inventer de données ni convertir implicitement des devises.

## Périmètre immédiat
- Remplacer les panneaux financiers fictifs par des données de `GET /api/finance/overview`.
- Afficher USD en premier et isoler les autres devises.
- Signaler clairement les données absentes et les erreurs de connexion.
- Conserver les contrôles d'accès serveur existants.
- Documenter le parcours de test manuel de bout en bout.

## Hors périmètre immédiat
- Fusion/reconstruction de PR #13.
- Multi-provider et routage intelligent.
- Nouvelle hiérarchie institutionnelle détaillée.
- Exécution autonome d'actions externes, paiements ou déploiements.
- Migration de base ou changement de schéma.
- Conversion XOF/USD sans taux vérifié et daté.

## Critères d'acceptation
- Aucun chiffre de démonstration n'est présenté comme une donnée réelle.
- Les vues Budget, Coûts IA et Profits interrogent l'API authentifiée.
- Les montants sont séparés par devise; USD est mis en avant.
- Une erreur API est visible et ne fait pas disparaître l'interface.
- Le build front et les tests backend existants restent verts.
- Aucune migration ni activation de fournisseur réel n'est réalisée par cette fonctionnalité.
