# CHAPEAU DE PAILLE

**Une vision. Un gouvernement. Plusieurs entreprises. Une seule organisation.**

Chapeau de Paille est l'architecture de gouvernance et d'exécution assistée par IA conçue pour créer, développer, coordonner et piloter plusieurs activités économiques sous l'autorité du Président.

## Principes fondateurs

- **Le Président décide en dernier ressort.** Il fixe la vision, valide les décisions réservées et peut intervenir ou interrompre une initiative.
- **Le Premier ministre exécute et coordonne.** Il dirige les opérations quotidiennes dans le cadre de ses délégations.
- **L'État-major constitue les forces.** Il évalue les besoins en personnel IA, prépare les agents et équipes, puis les déploie après validation présidentielle.
- **La rentabilité durable prime.** Les opportunités sont évaluées selon leur potentiel économique, leur récurrence, leur risque et leur capacité à fonctionner avec peu d'intervention quotidienne.
- **La structure reste légère.** Les fonctions hiérarchiques ne supposent pas un agent IA distinct par poste. Les responsabilités compatibles peuvent être regroupées.
- **La transparence est permanente.** Décisions, dépenses, résultats, incidents et changements doivent être traçables.

## Documents de référence

- [Constitution opérationnelle](docs/constitution.md)
- [Architecture institutionnelle](docs/architecture.md)
- [Gouvernance et délégations](docs/gouvernance.md)
- [État-major et recrutement IA](docs/etat-major.md)
- [Ministères et missions](docs/ministeres.md)
- [Feuille de route de réalisation](docs/roadmap.md)
- [Conception technique du noyau](docs/technical-design.md)
- [Registre des décisions techniques](docs/decision-log.md)
- [Architecture de la base Neon](docs/database.md)
- [Moteur du Premier ministre](docs/prime-minister-engine.md)

## Noyau logiciel

Le dépôt contient un premier noyau métier JavaScript : contrôle d'accès, workflow de renfort de l'État-major, journal d'audit, évaluation d'opportunités et préparation de briefings. Le mode initial reste contrôlé : aucune action externe n'est activée.

- `src/domain/` : règles métier déterministes.
- `src/application/` : orchestration des cas d'usage.
- `src/infrastructure/` : connexion PostgreSQL côté serveur.
- `src/repositories/` : persistance et lecture des données.
- `test/` : tests des permissions, du staffing et du moteur décisionnel.
- `migrations/` : migrations SQL versionnées.

## API serveur v0.3

Une API HTTP Node.js expose les propositions d’opportunités, les décisions en attente et la génération de briefings. Elle utilise des jetons Bearer stockés dans `AUTH_TOKENS_JSON` côté serveur ; le rôle n’est jamais accepté depuis le corps d’une requête. Le Président est le seul rôle autorisé à approuver ou rejeter une décision. Voir [la documentation API](docs/api.md).

## Premier ministre — noyau décisionnel v0.3

Le premier moteur du Premier ministre évalue les opportunités sur 8 critères pondérés : demande, monétisation, récurrence, marge, acquisition, capital, risque et alignement stratégique. Il prépare des propositions et des briefings. Les décisions stratégiques restent dans une file d'attente et ne peuvent être approuvées ou rejetées que par le rôle Président dans le moteur de politiques.

Les briefings sont construits à partir des données Neon : opportunités, missions, incidents et mouvements financiers. Ils sont archivés dans la table `reports`.

Ce noyau ne contient pas encore de modèle LLM, de compte utilisateur, d'API publique ou d'exécution autonome d'actions externes.

## Persistance

Le projet utilise Neon PostgreSQL pour conserver les unités, agents, opportunités, décisions, missions, demandes de renfort, mouvements budgétaires, rapports et événements d'audit. La migration initiale est documentée dans [docs/database.md](docs/database.md). La chaîne `DATABASE_URL` doit rester dans les secrets du backend et ne jamais être exposée au navigateur ni commitée dans Git.

## Statut

Fondations documentaires et techniques — version 1.2. Les règles sont initiales et évolutives. Toute modification des pouvoirs du Président, du Premier ministre ou de l'État-major doit être soumise au Président.

## Règle de sécurité

Aucun agent ne doit prétendre avoir exécuté une action externe sans confirmation technique. Les opérations financières, suppressions, engagements contractuels et changements irréversibles sont soumis aux autorisations définies dans la gouvernance.


## Spec-Driven Development — GitHub Spec Kit

Le dépôt inclut un espace de travail Spec Kit adapté à l'architecture et à la gouvernance de Chapeau de Paille.

- [Guide d'intégration et d'installation du CLI](.specify/README.md)
- [Constitution de développement](.specify/memory/constitution.md)
- [Modèle de spécification](.specify/templates/spec-template.md)
- [Modèle de plan technique](.specify/templates/plan-template.md)
- [Modèle de tâches](.specify/templates/tasks-template.md)
- Skills Codex dans `.agents/skills/speckit-*/SKILL.md`

Commandes Codex disponibles : `$speckit-constitution`, `$speckit-specify`, `$speckit-clarify`, `$speckit-plan`, `$speckit-tasks`, `$speckit-checklist`, `$speckit-analyze`, `$speckit-implement` et `$speckit-converge`.

Les artefacts de chaque fonctionnalité doivent être conservés dans `specs/NNN-feature-name/`. Spec Kit structure le développement, mais ne remplace ni les validations humaines ni les autorisations de la constitution opérationnelle.


## UI/UX Pro Max — design intelligence

Le dépôt inclut le skill Codex [UI/UX Pro Max](.agents/skills/ui-ux-pro-max/SKILL.md), avec son moteur de recherche local, ses jeux de données de design, ses références UX et ses profils de 23 stacks. Il aide à concevoir, améliorer et auditer les interfaces, l'accessibilité, les interactions et le responsive.

- [Guide d'utilisation et commandes](.agents/skills/ui-ux-pro-max/README.md)
- [Licence MIT et provenance](.agents/skills/ui-ux-pro-max/LICENSE.txt)

Le moteur de recherche nécessite Python 3.x. Il peut être lancé depuis la racine du dépôt avec `python .agents/skills/ui-ux-pro-max/scripts/search.py ...`. Le skill fournit des recommandations ; il ne remplace pas les règles de gouvernance ni les validations du projet.
