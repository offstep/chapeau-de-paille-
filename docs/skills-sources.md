# Sources et provenance de la bibliothèque de compétences

Date de première revue : 2026-12-19.

Cette bibliothèque est écrite pour Chapeau de Paille. Les dépôts ci-dessous ont servi à étudier les formats, méthodes de documentation et catégories de compétences. Les procédures présentes dans `skills/` sont rédigées spécifiquement pour les règles de gouvernance et le moteur actuel de Chapeau de Paille ; elles ne sont pas des copies de leurs fichiers.

## Références examinées

| Dépôt | Utilisation de la revue | Licence / précaution |
|---|---|---|
| [anthropics/skills](https://github.com/anthropics/skills) | Format de dossier, fichier `SKILL.md`, description et frontmatter | Le README indique que plusieurs skills sont Apache-2.0, mais pas nécessairement chaque élément du dépôt. Vérifier le fichier de licence du skill avant toute reprise de contenu. |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | Taxonomie des agents, instructions, skills et plugins | Collection communautaire ; vérifier la licence et la provenance de chaque contribution. |
| [sickn33/agentic-awesome-skills](https://github.com/sickn33/agentic-awesome-skills) | Découverte de compétences et index de catégories | Le README annonce une grande collection et une licence MIT pour le dépôt ; vérifier néanmoins la provenance/licence des éléments importés individuellement. |
| [coreyhaines31/makerskills](https://github.com/coreyhaines31/makerskills) | Méthodes de décision, recherche, CFO et cycle de vie des skills | Le dépôt indique une licence MIT. Les concepts ont été étudiés ; aucun fichier source n'a été copié dans cette première bibliothèque. |

## Règles d'importation futures

1. Vérifier la licence à la racine et toute licence propre au sous-dossier.
2. Enregistrer le dépôt, le chemin source, la version ou le commit et la date de revue.
3. Classer chaque élément : conserver, adapter, réécrire ou exclure.
4. Conserver les notices de copyright lorsque du contenu sous licence est repris.
5. Ne pas importer de secrets, scripts opaques, dépendances non nécessaires ou commandes destructrices.
6. Examiner les appels réseau, installations, accès fichiers et permissions avant d'exécuter un script.
7. Tester chaque skill dans un bac à sable avant activation.

## Compatibilité

Le format `SKILL.md` suit le modèle ouvert Agent Skills autant que possible. Une skill est une procédure documentaire ; elle n'est pas automatiquement exécutable par le moteur déterministe Node.js actuel.

Référence du format : https://agentskills.io/specification
