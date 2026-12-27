# État du projet, passation et audit du dépôt — 2026-12-27

> **Statut général : SUSPENDU.** Ce document est un instantané de référence. Il ne donne aucune autorisation de reprise, de fusion ou de déploiement.

## 1. Résumé exécutif

Chapeau de Paille est un projet de plateforme de gouvernance et d'orchestration destiné à coordonner plusieurs activités/entreprises avec des capacités IA, sous contrôle humain. Le dépôt contient désormais un socle logiciel réel : API Node.js, règles de gouvernance, persistance PostgreSQL/Neon, migrations, authentification, suivi des budgets IA, intégrations, une interface de commandement et une cité 3D de présentation.

Ce n'est toutefois **pas encore une holding autonome opérationnelle**. Les agents et skills importés sont en grande partie des profils documentaires ou des capacités en cours d'intégration. Les preuves de déploiement réel, d'exploitation continue, de clients et de revenus ne sont pas établies par cet audit.

- Dépôt : https://github.com/offstep/chapeau-de-paille-
- Branche par défaut : `main`
- Commit `main` observé : `e26028a179842de1a17b2dcb15438d7c27dcd844`
- Branche de suspension et de passation : `docs/dev-01-global-task-freeze-20261227`
- Taille GitHub annoncée : environ 3,5 MB
- Arborescence : 371 entrées
- PR ouvertes : 15
- Stars / forks observés : 0 / 0
- Licence à la racine : absente
- Revenu/client prouvé dans les éléments audités : aucun

## 2. Progression sauvegardée — ce qui existe dans le dépôt

### Vision et gouvernance
- Constitution opérationnelle et chaîne d'autorité Président → État-major → Premier ministre → ministères.
- Principes de délégation, approbation humaine, journalisation et droit d'arrêt.
- Feuille de route couvrant les fondations, le noyau de gouvernance, les capacités de l'État-major, les ministères, une entreprise pilote et l'extension.
- Moteur d'évaluation d'opportunités et préparation de briefings du Premier ministre.

### Socle logiciel repéré sur `main`
- Backend Node.js (ES modules), API HTTP et architecture séparant domaine, application, infrastructure et repositories.
- Connexion PostgreSQL/Neon documentée et code de persistance.
- 17 migrations SQL présentes.
- Authentification Neon Auth/JWT et identités techniques d'agents par credentials de service.
- Contrôle d'accès par rôle, règles de gouvernance et journal d'audit.
- Portefeuille central, ledger financier, demandes de dépenses et revenus, avec approbations.
- Gestion des budgets et de la consommation IA, réservations de coûts, idempotence et mécanismes de réconciliation.
- Registre d'adaptateurs/intégrations et runtime d'outils.
- Fonctions de conversation directe avec fournisseur IA et intégrations OAuth sociales documentées.
- 39 entrées sous `src/`, 25 fichiers de tests et 17 migrations repérés dans l'arborescence.

### Interfaces et capacités IA préparées
- Application Cité centrale 3D et espaces institutionnels de démonstration.
- Interface/tableau de bord de commandement et scripts de publication.
- 14 profils de sous-agents Codex dans `.codex/agents/` (les 2 autres entrées de ce dossier sont README et licence).
- 72 profils ECC importés dans `agents/ecc/`, en statut standby/désactivé selon le registre.
- Le roster consolidé prévoit 83 profils canoniques après rapprochement de doublons. Cela reste un inventaire de profils, pas 83 agents actifs.
- Spec Kit est intégré dans `.specify/` et les skills `.agents/skills/speckit-*/`; 55 fichiers de spécifications/plans/tâches ont été repérés sous `specs/`.

### Décisions utilisateur à préserver
- Chapeau de Paille doit servir à bâtir et coordonner plusieurs activités économiques, pas simplement être un assistant personnel.
- Le Président conserve l'autorité finale sur les décisions réservées.
- DEV-01 est envisagé comme un sous-agent développeur à autonomie complète de développement, fusion et déploiement uniquement sous conditions de sécurité et autorisations explicites.
- DEV-01 doit utiliser ChatGPT comme cerveau plutôt que dépendre d'appels API LLM payants. Une exécution persistante après fermeture de l'application ChatGPT n'est pas démontrée ni construite.
- Le plafond de 3 USD évoqué dans le projet ne doit pas être interprété comme une autorisation de dépenses : la PR vidéo #55 précise que le plafond documenté concerne les conversations IA directes, et pas nécessairement les coûts séparés vidéo/audio.
- Open Agent Skills et Spec Kit doivent être consultés pour les travaux futurs.
- Aucune reprise automatique n'est autorisée.

## 3. État GitHub au moment de l'audit

15 PR sont ouvertes. 14 sont en draft et la PR #11 n'est pas en draft. Les statuts de gouvernance sont suspendus même si GitHub les affiche encore comme ouvertes.

| PR | Sujet | Branche de tête | État GitHub |
|---:|---|---|---|
| #55 | Spécification YouTube AI Studio | `feat/youtube-ai-studio-gpt6-20261227` | Draft |
| #52 | Verrouillage publication Pages sur main (Supabase) | `fix/pr21-pages-main-only-gpt6-20261226` | Draft |
| #51 | Verrouillage publication Pages sur main | `fix/pr18-pages-production-trigger-gpt6-20261226` | Draft |
| #49 | Types du workspace missions | `fix/pr35-mission-types-gpt6-20261226` | Draft |
| #47 | Runtime client MCP gouverné | `feat/mcp-native-runtime` | Draft |
| #46 | Runtime d'exécution des skills | `feat/skill-execution-engine` | Draft |
| #45 | Deuxième génération de skills holding | `feat/holding-skills-generation-2` | Draft |
| #40 | Skill d'intelligence de marché | `feat/market-intelligence-skill` | Draft |
| #35 | Création de missions dans l'interface dédiée | `feat/missions-page-create-flow` | Draft |
| #34 | Moteur de raisonnement ECC gouverné | `feat/009-ecc-reasoning-engine` | Draft |
| #21 | Migration de l'identité vers Supabase Auth | `feat/supabase-auth` | Draft |
| #18 | Centre de commandement dans la Cité 3D | `feat/command-center-ui-integration` | Draft |
| #13 | Laboratoire d'évaluation multi-fournisseurs | `feat/model-evaluation-lab` | Draft |
| #11 | Playbook de lancement produit à petit budget | `docs/product-launch-low-budget-playbook` | Open, non-draft |
| #4 | Installation du skill UI/UX Pro Max | `install-ui-ux-pro-max-skill` | Draft |

### CI et workflows
- Les deux exécutions CI consultées sur le commit actuel de `main` sont terminées avec succès.
- Le workflow CI lance installation, build de la cité 3D, vérification syntaxique et tests Node.
- Un workflow GitHub Pages existe et peut publier les frontends sur push `main` dans les chemins configurés.
- La suspension est une règle de gouvernance documentée. Elle ne désactive pas les workflows GitHub, les intégrations Vercel ou d'autres systèmes externes. Ne pas confondre CI verte et autorisation de reprise.
- Cet audit n'a pas exécuté localement les tests, n'a pas inspecté les secrets du fournisseur d'hébergement et n'a pas vérifié les migrations sur la base Neon de production.

## 4. Résultats de l'audit — points forts

1. **Architecture cohérente avec la vision** : gouvernance, politiques, finance, agents et missions ont des frontières logiques.
2. **Sécurité pensée dans les fondations** : contrôles serveur, rôles, secrets hors du dépôt, budgets, audit trail, idempotence et approbations.
3. **Traçabilité du développement** : registre de travail, PR, spécifications, plans et tâches Spec Kit.
4. **Base technique exploitable** : backend réel, migrations, tests, interface de commandement et CI.
5. **Réutilisabilité potentielle** : les profils, skills et composants peuvent alimenter plusieurs produits ou activités une fois validés et intégrés.

## 5. Risques, lacunes et incohérences à traiter à la reprise

### Bloquants ou importants
- **Pas de preuve d'exploitation complète** : l'audit GitHub ne prouve pas que l'ensemble du parcours fonctionne en production avec de vrais utilisateurs, des missions exécutées et des résultats mesurés.
- **Autonomie DEV-01 non réalisée** : pas de preuve d'un worker durable capable de continuer à travailler après fermeture de ChatGPT, ni d'un cycle complet mission → code → tests → revue → fusion → déploiement.
- **Runtime agents incomplet** : les profils standby ne sont pas des agents exécutables. Les PR #34, #45, #46 et #47 portent sur des briques essentielles encore non fusionnées.
- **Dépendances en branches/PR** : plusieurs PR sont empilées sur d'autres branches. Leur ordre et leurs propriétaires doivent être vérifiés avant toute reprise.
- **Production non certifiée** : la présence de migrations et d'URLs de services dans la documentation ne prouve ni leur état réel, ni la bonne configuration des secrets, ni la réussite d'un test de bout en bout.
- **Licence racine absente** : la réutilisation, la distribution ou la vente de l'ensemble du dépôt nécessitent une clarification des droits et des licences des éléments importés. Les profils ECC et Codex ont des fichiers de licence/provenance propres, mais cela ne constitue pas une licence globale du dépôt.

### Dette documentaire repérée
- `docs/technical-design.md` décrit encore un noyau local sans base persistante, sans interface Président et sans connexion IA, alors que le README et les sources actuelles décrivent ces composants.
- `docs/api.md` présente encore `AUTH_TOKENS_JSON` comme mécanisme central, tandis que `src/http/auth.mjs` prend déjà en charge Neon Auth et les credentials d'agents.
- `docs/database.md` se concentre sur les premières migrations alors que 17 migrations sont présentes.
- Certaines descriptions d'intégration de la cité 3D doivent être comparées aux migrations et à l'API réellement en place.
- Le nombre et le statut des profils importés doivent être décrits uniformément : distinguer profil, skill, agent activé et agent exécutant.

### Sécurité — portée limitée
Une lecture statique ciblée a confirmé des contrôles d'authentification, de rôle, de taille d'entrée, de budget et d'idempotence dans les fichiers consultés. Ce n'est pas un audit de sécurité exhaustif : aucun test d'intrusion, scan complet de dépendances, examen de secrets d'hébergement ou test de production n'a été réalisé.

## 6. Estimation de progression

Estimation de gestion, pas métrique calculée automatiquement :

| Domaine | Estimation |
|---|---:|
| Vision, gouvernance et documentation | 80 % |
| Backend, API, base et logique métier | 55 % |
| Interfaces et tableau de bord | 45 % |
| Agents, skills, MCP et autonomie | 25 % |
| Préparation production / exploitation réelle | 25 % |
| Validation commerciale / revenus prouvés | 0 % |

**Progression globale indicative : environ 35 %.** La marge d'incertitude est importante : certaines briques sont dans des PR non fusionnées et les tests de production n'ont pas été exécutés dans cet audit. Le projet n'est donc pas « terminé à 35 % » au sens d'un produit livrable ; ce chiffre sert uniquement à piloter l'avancement.

## 7. Valeur économique indicative du dépôt

Il faut distinguer trois valeurs différentes.

### A. Coût de reconstruction
Estimation de travail nécessaire pour reconstruire un ensemble comparable à partir des fonctionnalités visibles : environ **45 à 80 jours-personne** (backend/API, gouvernance, base/migrations, interfaces, intégrations, tests, documentation et coordination).

En appliquant une fourchette indicative de **50 000 à 130 000 FCFA par jour** pour un travail intermédiaire/senior, cela donne environ **2,25 à 10,4 millions FCFA** de coût de reconstruction. Une enveloppe arrondie de **2,5 à 10 millions FCFA** est plus lisible.

Ce calcul n'est pas une facture réelle : il s'agit d'un ordre de grandeur basé sur l'effort estimé et des tarifs publiés à titre indicatif, non sur un barème officiel.

### B. Prix de vente aujourd'hui
**Aucune valeur de vente fiable ne peut être certifiée avec les seules données GitHub.** Le dépôt a 0 star, 0 fork observé, aucun revenu ni client prouvé dans les éléments audités, et sa licence globale reste à clarifier. Un acheteur paierait probablement moins que le coût de reconstruction, car il reprendrait aussi les risques, les dépendances, les PR non fusionnées et le travail de validation.

Ne pas annoncer les 2,5–10 M FCFA comme une valorisation ou un prix de vente garanti : c'est un coût de remplacement estimatif, pas une transaction observée.

### C. Valeur stratégique
Le meilleur actif n'est pas le nombre de fichiers ou d'agents importés. C'est la combinaison potentielle :
- gouvernance et délégation d'autorité ;
- budget et traçabilité des coûts ;
- orchestration de missions ;
- intégration d'outils et de skills ;
- capacité à coordonner plusieurs entreprises ;
- architecture réutilisable pour des produits commerciaux.

Cette valeur ne deviendra défendable que lorsque le système sera démontré de bout en bout et qu'une première activité générera des revenus.

### Sources de repères tarifaires
- Bendavakan, comparaison de tarifs développeurs Bénin/France (fourchettes annoncées comme indicatives, non officielles) : https://bendavakan.com/blog/developpeur-web-au-benin-ou-en-france-quels-ecarts-de-tarifs
- Prestataire basé à Cotonou, tarifs publiés pour sites et applications : https://www.bamosg.dev/services/developpeur-web-cotonou-benin/
- Richard Salanon, tarifs publiés en octobre 2026 : https://richardsalanon.com/services/developpeur-web-freelance

## 8. Influence actuelle et potentiel

- **Influence actuelle : faible / embryonnaire.** Le dépôt est public, mais les indicateurs GitHub consultés affichent 0 star et 0 fork. Aucun usage externe, communauté, client ou revenu n'a été vérifié.
- **Potentiel technique : élevé mais conditionnel.** Une plateforme qui gouverne les missions, les permissions, les coûts et les résultats de plusieurs agents/équipes pourrait intéresser développeurs, studios IA, PME et entrepreneurs.
- **Potentiel commercial : non prouvé.** Il faudra une offre étroite, un cas d'usage qui fonctionne, un premier client payant et des résultats chiffrés avant de parler d'influence ou de valorisation forte.
- **Risque principal :** construire une architecture de holding très vaste avant d'avoir démontré un seul moteur de revenus récurrent.

Évaluation qualitative actuelle : influence 1/10 ; potentiel stratégique 7/10 si l'exécution et la demande sont validées. Ces notes sont des jugements de pilotage, pas des mesures de marché.

## 9. Ordre de reprise recommandé — uniquement après levée explicite de la suspension

1. Faire un état frais de toutes les branches, PR, propriétaires, workflows et déploiements.
2. Résoudre les dépendances et choisir un seul chemin de fusion.
3. Exécuter les tests backend, dashboard, migrations et parcours d'authentification dans un environnement de test.
4. Réconcilier la documentation technique avec le code réel.
5. Définir le MVP : une mission réelle, un agent/outil, un budget, une validation humaine, un résultat et un rapport auditable.
6. Démontrer DEV-01 et ses limites avant d'autoriser une autonomie plus large.
7. Valider un premier cas commercial et un premier revenu avant d'étendre les ministères ou le roster.

## 10. Conditions de suspension

- Aucune nouvelle mission, correction, intégration, revue de code, fusion ou publication ne doit être engagée.
- Toutes les PR et branches existantes sont conservées comme traces de travail.
- Aucun agent ne peut considérer une CI verte ou une branche mise à jour comme une autorisation de reprise.
- La reprise nécessite une instruction explicite du Président.
- Ce document et le registre de suspension sont sauvegardés sur la branche documentaire dédiée. Ils ne sont pas fusionnés dans `main` pendant la suspension.

---
**Fin de l'instantané — 2026-12-27.**
