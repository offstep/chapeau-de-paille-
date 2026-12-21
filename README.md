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
- [Politique d'import des compétences externes](docs/skills-import-policy.md)
- [Feuille de route des intégrations MCP](docs/mcp-integrations-roadmap.md)
- [Architecture de la plateforme centrale MCP](docs/mcp-platform-architecture.md)
- [Catalogue des intégrations](docs/mcp-catalog.md)
- [Permissions MCP des agents](docs/mcp-agent-access.md)
- [Gouverneur de consommation IA OpenAI](docs/ai-usage-governor.md)
- [Passerelle OpenAI et quotas](docs/openai-usage-gateway.md)
- [Fiche de conception de l'agent Commerce](agents/commerce/AGENT.md)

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

Une première passerelle serveur OpenAI Responses est en cours d'intégration : les agents authentifiés peuvent appeler le compte central sous réserve de quotas Neon globaux et individuels. Elle n'est pas activée en production tant que la migration et les secrets serveur ne sont pas configurés.

## Persistance

Le projet utilise Neon PostgreSQL pour conserver les unités, agents, opportunités, décisions, missions, demandes de renfort, mouvements budgétaires, rapports et événements d'audit. La migration initiale est documentée dans [docs/database.md](docs/database.md). La chaîne `DATABASE_URL` doit rester dans les secrets du backend et ne jamais être exposée au navigateur ni commitée dans Git.

## Statut

Fondations documentaires et techniques — version 1.2. Les règles sont initiales et évolutives. Toute modification des pouvoirs du Président, du Premier ministre ou de l'État-major doit être soumise au Président.

## Règle de sécurité

Aucun agent ne doit prétendre avoir exécuté une action externe sans confirmation technique. Les opérations financières, suppressions, engagements contractuels et changements irréversibles sont soumis aux autorisations définies dans la gouvernance.
