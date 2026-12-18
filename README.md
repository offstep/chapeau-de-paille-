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

## Noyau logiciel v0.1

Le dépôt contient un premier noyau métier JavaScript : contrôle d'accès, workflow de renfort de l'État-major et journal d'audit. Il est conçu pour être testé avec Node.js (`npm test`). Le mode initial est contrôlé : aucune action externe n'est activée.

- `src/domain/` : règles métier déterministes.
- `test/` : tests des permissions et du circuit de validation.
- `config/policies.json` : politiques initiales.
- `migrations/` : migrations SQL versionnées de la base PostgreSQL.

## Premier ministre — noyau décisionnel v0.2\n\nLe premier moteur du Premier ministre évalue les opportunités sur 8 critères pondérés (demande, monétisation, récurrence, marge, acquisition, capital, risque et alignement stratégique). Il prépare des propositions et des briefings. Les décisions stratégiques restent dans une file d’attente et ne peuvent être approuvées ou rejetées que par le rôle Président dans le moteur de politiques.\n\n- `src/domain/opportunity.mjs` : notation déterministe des opportunités.\n- `src/domain/prime-minister.mjs` : préparation des propositions et briefings quotidiens.\n- `src/application/prime-minister-service.mjs` : orchestration et contrôle des rôles.\n- `src/repositories/decision-repository.mjs` : persistance transactionnelle et audit.\n- `src/repositories/operations-repository.mjs` : lecture des indicateurs, missions et incidents.\n- `src/repositories/report-repository.mjs` : archivage des briefings dans Neon.\n- `src/infrastructure/database.mjs` : connexion PostgreSQL via `DATABASE_URL`.\n\nCe noyau ne contient pas encore de modèle LLM, de compte utilisateur, d’API publique ou d’exécution autonome d’actions externes.\n\n## Persistance

Le projet utilise Neon PostgreSQL pour conserver les unités, agents, opportunités, décisions, missions, demandes de renfort, mouvements budgétaires, rapports et événements d'audit. La migration initiale est documentée dans [docs/database.md](docs/database.md). La chaîne `DATABASE_URL` doit rester dans les secrets du backend et ne jamais être exposée au navigateur ni commitée dans Git.

## Statut

Fondations documentaires et techniques — version 1.1. Les règles sont initiales et évolutives. Toute modification des pouvoirs du Président, du Premier ministre ou de l'État-major doit être soumise au Président.

## Règle de sécurité

Aucun agent ne doit prétendre avoir exécuté une action externe sans confirmation technique. Les opérations financières, suppressions, engagements contractuels et changements irréversibles sont soumis aux autorisations définies dans la gouvernance.
