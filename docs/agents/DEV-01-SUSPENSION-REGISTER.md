# Registre de suspension globale des missions — Chapeau de Paille

- **Statut : SUSPENDU — aucune reprise automatique**
- **Décision :** demande du Président, 2026-12-27
- **Périmètre :** toutes les tâches de développement, d'intégration, de correction, de revue, de fusion et de déploiement de Chapeau de Paille, y compris le dispositif DEV-01.
- **Référence de coordination :** `agents/WORK_REGISTRY.md`
- **Branche documentaire :** `docs/dev-01-global-task-freeze-20261227`

## 1. Instruction générale

À compter de cette décision, toutes les missions connues ci-dessous sont mises en attente.

Aucun agent humain ou IA, sous-agent, automatisation ou contributeur ne doit :
- démarrer une nouvelle tâche du backlog ;
- reprendre, modifier, pousser ou rebaser une branche liée à une tâche suspendue ;
- modifier le contenu d'une PR suspendue, demander sa fusion ou la fusionner ;
- déclencher un déploiement, une migration, une modification de production ou une configuration externe au titre de ces tâches ;
- lancer un travail autonome DEV-01 ou réactiver une file de missions.

Les travaux déjà ouverts restent dans leur état GitHub actuel. **Cette suspension documentaire ne ferme, n'annule, ne fusionne et ne désactive aucune PR, branche, workflow ou automatisation externe.** Elle interdit simplement de poursuivre ces travaux jusqu'à une levée explicite de la suspension par le Président.

Les vérifications automatiques déclenchées par GitHub sur des événements déjà existants peuvent continuer selon leur configuration. Ne pas les relancer manuellement pour faire avancer une tâche suspendue.

## 2. Pull requests ouvertes placées en attente

État observé sur GitHub le 2026-12-27. Les numéros et titres sont conservés pour permettre la reprise exacte. « Suspendue » est le statut de gouvernance de ce registre, pas un changement de l'état natif GitHub.

| PR | Titre | Branche | État de gouvernance |
|---:|---|---|---|
| [#55](https://github.com/offstep/chapeau-de-paille-/pull/55) | spec(youtube): define YouTube AI Studio pipeline | `feat/youtube-ai-studio-gpt6-20261227` | SUSPENDUE |
| [#52](https://github.com/offstep/chapeau-de-paille-/pull/52) | fix: gate Supabase branch Pages publishing to main | `fix/pr21-pages-main-only-gpt6-20261226` | SUSPENDUE |
| [#51](https://github.com/offstep/chapeau-de-paille-/pull/51) | fix: restrict GitHub Pages publishing to main | `fix/pr18-pages-production-trigger-gpt6-20261226` | SUSPENDUE |
| [#49](https://github.com/offstep/chapeau-de-paille-/pull/49) | fix: align mission workspace types with API model | `fix/pr35-mission-types-gpt6-20261226` | SUSPENDUE |
| [#47](https://github.com/offstep/chapeau-de-paille-/pull/47) | Add governed native MCP client runtime | `feat/mcp-native-runtime` | SUSPENDUE |
| [#46](https://github.com/offstep/chapeau-de-paille-/pull/46) | Add governed skill execution runtime | `feat/skill-execution-engine` | SUSPENDUE |
| [#45](https://github.com/offstep/chapeau-de-paille-/pull/45) | Add second-generation holding skills | `feat/holding-skills-generation-2` | SUSPENDUE |
| [#40](https://github.com/offstep/chapeau-de-paille-/pull/40) | feat(skills): add market intelligence skill | `feat/market-intelligence-skill` | SUSPENDUE |
| [#35](https://github.com/offstep/chapeau-de-paille-/pull/35) | Add mission creation to the dedicated Missions page | `feat/missions-page-create-flow` | SUSPENDUE |
| [#34](https://github.com/offstep/chapeau-de-paille-/pull/34) | feat: add governed ECC reasoning engine | `feat/009-ecc-reasoning-engine` | SUSPENDUE |
| [#21](https://github.com/offstep/chapeau-de-paille-/pull/21) | feat(auth): migrate identity to Supabase Auth | `feat/supabase-auth-migration` | SUSPENDUE |
| [#18](https://github.com/offstep/chapeau-de-paille-/pull/18) | feat: intégrer le centre de commandement à la Cité 3D | `feat/command-center-city-3d` | SUSPENDUE |
| [#13](https://github.com/offstep/chapeau-de-paille-/pull/13) | Build multi-provider AI model evaluation lab | `feat/model-evaluation-lab` | SUSPENDUE |
| [#11](https://github.com/offstep/chapeau-de-paille-/pull/11) | Ajouter le playbook de lancement d’un produit digital à petit budget | `docs/product-launch-low-budget-playbook` | SUSPENDUE |
| [#4](https://github.com/offstep/chapeau-de-paille-/pull/4) | Install UI/UX Pro Max design skill | `install-ui-ux-pro-max-skill` | SUSPENDUE |

## 3. Missions planifiées DEV-01 — toutes suspendues

| ID | Mission | État |
|---|---|---|
| DEV01-001 | Définir et construire le dispositif d'exécution du sous-agent développeur autonome | SUSPENDUE |
| DEV01-002 | Vérifier une voie d'exécution ChatGPT/Codex sans API LLM payante | SUSPENDUE |
| DEV01-003 | Concevoir la file persistante de missions, les reprises et le registre de coordination | SUSPENDUE |
| DEV01-004 | Intégrer le skill `montage-short-vertical` au moteur de montage | SUSPENDUE |
| DEV01-005 | Construire la chaîne vidéo FFmpeg, sous-titres, LUT, audio et export à coût nul | SUSPENDUE |
| DEV01-006 | Reprendre et traiter les PR existantes après vérification des propriétaires et dépendances | SUSPENDUE |
| DEV01-007 | Améliorer le moteur de skills : découverte, installation, permissions et exécution | SUSPENDUE |
| DEV01-008 | Améliorer les connexions MCP et leur gouvernance | SUSPENDUE |
| DEV01-009 | Améliorer les interfaces frontend et backend | SUSPENDUE |
| DEV01-010 | Réaliser les optimisations et innovations techniques secondaires | SUSPENDUE |

## 4. Autres travaux explicitement mis en attente

- Validation opérationnelle du noyau en conditions réelles.
- Corrections et améliorations techniques non encore enregistrées dans une PR.
- Missions et spécifications Spec-Kit non terminées ou non encore démarrées.
- Toute nouvelle mission qui serait ajoutée au backlog pendant la période de suspension.

Aucun élément ne doit être considéré comme implicitement prioritaire ou autorisé parce qu'il n'apparaît pas dans les tableaux ci-dessus : la règle générale de suspension s'applique à tout nouveau travail.

## 5. Conditions de reprise

La reprise exige une instruction explicite du Président. À la reprise :

1. relire ce registre et `AGENTS.md` ;
2. vérifier l'état actuel des PR, branches, commits, CI et déploiements ;
3. consulter les propriétaires et réservations de `agents/WORK_REGISTRY.md` ;
4. confirmer les priorités et les dépendances ;
5. ne réactiver que les missions explicitement sélectionnées ;
6. suivre les skills Open Agent Skills disponibles et le workflow Spec-Kit du dépôt ;
7. respecter la constitution, les plafonds financiers et les autorisations de fusion/déploiement.

Une simple modification de statut GitHub, un commit automatique, une CI verte ou une échéance planifiée ne constitue pas une levée de suspension.

## 6. Historique

- **2026-12-27 :** suspension globale demandée par le Président pendant la conception du dispositif DEV-01. Registre créé pour préserver la liste des travaux et empêcher toute reprise implicite.
- Ce document est un registre de gouvernance. Il ne prétend pas avoir arrêté des processus externes ni modifié les états natifs des PR.


## 7. Passation et audit du dépôt — 2026-12-27

Un instantané consolidé de la progression, de l'état GitHub, des lacunes, des risques, de l'estimation de reconstruction et du potentiel stratégique a été sauvegardé dans :

- [État du projet, passation et audit du dépôt](../PROJECT-HANDOFF-AND-AUDIT-2026-12-27.md)

Constats GitHub à cette date :
- 15 PR toujours ouvertes (14 en draft, #11 ouverte sans draft) ;
- commit `main` observé : `e26028a179842de1a17b2dcb15438d7c27dcd844` ;
- les deux exécutions CI consultées sur ce commit sont vertes ;
- workflows GitHub Actions et intégrations externes non désactivés par cet audit ;
- aucune fusion, aucun déploiement, aucune migration et aucune modification de `main` réalisés dans le cadre de cette passation.

La documentation de passation est ajoutée à cette branche de suspension uniquement. Elle ne lève pas la suspension.
