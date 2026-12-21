# Feature Specification: Laboratoire d’évaluation des modèles IA

**Branch**: `feat/model-evaluation-lab`  
**Date**: 2026-12-21  
**Status**: Draft — implementation candidate  
**Owner / approving authority**: Présidence pour la politique, les budgets et l’activation des fournisseurs

## Problem and desired outcome

Chapeau de Paille doit comparer objectivement les modèles OpenAI (GPT), Anthropic (Claude) et xAI (Grok), non seulement sur leur coût, mais aussi sur leur qualité, leur efficacité, leur autonomie, leur fiabilité, leurs décisions et leur contribution économique réelle.

Le laboratoire doit permettre à la Présidence de choisir le modèle adapté à chaque type de mission et de détecter les modèles coûteux, peu fiables ou peu rentables. Les rapports doivent distinguer les faits mesurés, les évaluations humaines, les estimations et les attributions économiques vérifiées.

## Scope

### In scope
- Un point d’accès IA central pour les fournisseurs OpenAI, Anthropic et xAI.
- Une identité d’agent unique, des budgets globaux et individuels et des autorisations de modèles communes aux fournisseurs.
- Un journal par appel : fournisseur, modèle, agent, mission, tokens, coût, latence, statut et identifiant fournisseur.
- Une évaluation par mission et modèle : qualité vérifiée, tâche terminée, fiabilité, intervention humaine et autonomie.
- Un registre des décisions importantes proposées par un modèle, exécutées par un agent et suivies jusqu’à leur résultat.
- Une attribution économique par mission et modèle, avec preuve, méthode, part attribuée et validation.
- Un tableau de bord filtrable par période (7, 30, 90 jours ou dates personnalisées), fournisseur, modèle, agent, type de mission et devise.
- Comparaisons de rentabilité, marge, coûts IA, revenus, bénéfice attribué et ROI du coût IA, sans conversion monétaire implicite ni double comptage.
- Gouvernance présidentielle : configuration des fournisseurs/modèles, budgets, autorisations, règles de routage et activation explicite.

### Out of scope
- Aucun achat de crédits, paiement, émission de carte ou mouvement d’argent.
- Aucun déploiement ni activation en production automatique.
- Aucun accès direct aux clés fournisseurs depuis les agents ou le navigateur.
- Aucun failover automatique entre fournisseurs sans politique explicitement autorisée.
- Aucun classement global qui confond des missions de complexité ou de catégorie différentes.
- Aucune attribution de profit fondée uniquement sur une corrélation ou sur le fait qu’un modèle a participé à une mission.
- Aucun entraînement ou fine-tuning des modèles.

## User stories and acceptance scenarios

### US1 — Comparer les modèles (Priority: P1)

En tant que Président, je veux comparer GPT, Claude et Grok par période et par catégorie de mission afin de sélectionner le modèle qui produit les meilleurs résultats au coût le plus pertinent.

**Independent test:** un jeu de données de test multi-fournisseurs produit des agrégats distincts par fournisseur/modèle, période et devise.

- Given des appels IA enregistrés, when je sélectionne 7, 30, 90 jours ou une plage personnalisée, then les indicateurs sont recalculés sur cette période.
- Given des missions de catégories différentes, when je compare les modèles, then les résultats restent segmentables par catégorie et complexité.
- Given des données insuffisantes, when le tableau de bord affiche un classement, then il signale le volume et l’insuffisance statistique au lieu d’affirmer un gagnant.

### US2 — Mesurer la qualité et l’autonomie (Priority: P1)

En tant que Président, je veux voir si un modèle termine correctement ses missions et avec quelle intervention humaine afin de distinguer une réponse rapide d’un résultat réellement utile.

**Independent test:** les évaluations enregistrées exposent score qualité, réussite, fiabilité, intervention humaine et autonomie, avec leur source.

- Given une mission évaluée, when le résultat est enregistré, then l’évaluateur, la méthode, la date et les preuves sont conservés.
- Given une mission nécessitant une correction humaine, when elle est évaluée, then elle ne peut pas être comptée comme entièrement autonome.
- Given une mission non évaluée, when le rapport est consulté, then les indicateurs de qualité restent inconnus et ne sont pas artificiellement notés à zéro.

### US3 — Suivre les décisions et leurs conséquences (Priority: P1)

En tant que Président, je veux retrouver les décisions importantes proposées par chaque modèle, leur validation, leur exécution et leur résultat afin d’évaluer la pertinence de leurs recommandations.

**Independent test:** une décision enregistrée relie le modèle proposant, l’agent exécutant, la mission, la preuve, le niveau de risque, l’approbation et le résultat.

- Given une décision nécessitant une validation présidentielle, when elle est proposée, then son état reste en attente tant qu’une approbation explicite n’est pas enregistrée.
- Given une décision exécutée, when son résultat est connu, then le résultat et les conséquences sont enregistrés séparément de la proposition initiale.
- Given une décision rejetée ou non exécutée, when les statistiques sont calculées, then elle n’est pas comptée comme une décision réussie.

### US4 — Mesurer la rentabilité réelle (Priority: P1)

En tant que Président, je veux savoir quels modèles contribuent réellement au chiffre d’affaires et au bénéfice, après coûts directs et coûts IA, afin d’allouer les budgets sur des preuves financières.

**Independent test:** les agrégats financiers utilisent uniquement les revenus encaissés, les dépenses opérationnelles enregistrées et les coûts IA réels, avec une attribution vérifiée et des parts qui ne dépassent pas 100 % par mission.

- Given un revenu encore en attente, when le bénéfice est calculé, then ce revenu est exclu.
- Given plusieurs modèles sur une même mission, when une attribution directe est validée, then la somme de leurs parts attribuées ne dépasse jamais 100 %.
- Given une participation seulement indirecte, when le rapport est calculé, then elle est présentée comme influence et n’ajoute pas de bénéfice attribué.
- Given un coût IA nul ou inconnu, when le ROI est calculé, then le ROI est affiché comme non calculable et non comme une valeur infinie.
- Given plusieurs devises, when le rapport est consulté, then les résultats restent séparés par devise tant qu’aucun taux de change vérifié n’est fourni.

### US5 — Gouverner les fournisseurs et les budgets (Priority: P1)

En tant que Président, je veux activer ou suspendre chaque fournisseur, contrôler les modèles disponibles, les plafonds et le routage afin que les agents ne puissent pas élargir eux-mêmes leurs capacités.

**Independent test:** un agent ne peut pas consulter ou modifier la configuration de gouvernance, et aucun appel n’est envoyé à un fournisseur désactivé ou non autorisé.

- Given un fournisseur désactivé ou sans secret serveur, when un agent demande un modèle de ce fournisseur, then l’appel est refusé avant tout appel externe.
- Given un budget dépassé, when un agent demande un appel, then la réservation échoue et aucun appel facturable n’est envoyé.
- Given une politique sans autorisation de failover, when le fournisseur échoue, then le système retourne l’échec sans appeler un autre fournisseur.

## Functional requirements

- **FR-001**: Le système MUST fournir un gateway commun aux fournisseurs OpenAI, Anthropic et xAI avec des adaptateurs isolés.
- **FR-002**: Le système MUST conserver les secrets fournisseurs exclusivement côté serveur et ne jamais les retourner aux agents.
- **FR-003**: Le système MUST identifier chaque appel par agent authentifié, fournisseur, modèle et mission éventuelle.
- **FR-004**: Le système MUST réserver le budget avant l’appel et comptabiliser le coût réel à partir de l’usage renvoyé par le fournisseur.
- **FR-005**: Le système MUST utiliser une tarification serveur explicite et versionnée par fournisseur/modèle; aucune tarification ne peut être devinée.
- **FR-006**: Le système MUST conserver la latence, les erreurs, les tokens, le coût et la référence de requête.
- **FR-007**: Le système MUST permettre une configuration explicite des fournisseurs actifs, des modèles autorisés, des budgets et des politiques de routage.
- **FR-008**: Le système MUST enregistrer les évaluations qualité et autonomie avec une provenance (humain, règle automatisée ou évaluation indépendante) et un horodatage.
- **FR-009**: Le système MUST distinguer réussite technique de l’appel, réussite de la mission et qualité du résultat.
- **FR-010**: Le système MUST enregistrer les décisions importantes, leur modèle proposant, leur agent exécutant, le contexte probant, le risque, l’approbation, l’exécution et l’issue.
- **FR-011**: Le système MUST distinguer l’attribution économique directe vérifiée de l’influence indirecte et des estimations provisoires.
- **FR-012**: Le système MUST empêcher les parts d’attribution directe de dépasser 100 % du revenu et des dépenses d’une mission.
- **FR-013**: Le système MUST calculer, par devise, revenu attribué, dépenses directes attribuées, coût IA, bénéfice attribué, marge et ROI IA sans double comptage; un bénéfice net/ROI n'est calculable que si les montants sont dans la même devise que le coût IA (USD), sinon il doit être marqué non calculable sans taux de change vérifié.
- **FR-014**: Le système MUST exposer les filtres de dates 7/30/90 jours et dates personnalisées, avec filtres fournisseur, modèle, agent, catégorie, complexité et devise.
- **FR-015**: Le système MUST présenter le nombre d’échantillons, les données manquantes et les limites de comparaison.
- **FR-016**: Seul un Président actif peut modifier la gouvernance fournisseur, les budgets globaux et individuels, les règles de routage et les validations d’attribution financière.
- **FR-017**: Les agents peuvent enregistrer des résultats et des propositions de décision selon leurs permissions, mais ne peuvent ni s’auto-approuver ni valider leurs propres attributions financières.
- **FR-018**: Les erreurs, délais d’attente, annulations et échecs de comptabilisation doivent être auditables et réconciliables.
- **FR-019**: Les appels déjà existants OpenAI doivent rester compatibles pendant la migration vers le gateway multi-fournisseurs.
- **FR-020**: Les modèles non configurés, non tarifés ou désactivés doivent être refusés avant toute dépense.
- **FR-021**: Le système MUST appliquer des plafonds séparés au niveau global, agent, fournisseur, modèle et, lorsqu'il est configuré, agent × modèle.

- **FR-022**: Le système MUST permettre des politiques de routage par catégorie (coût, qualité, valeur, équilibré) et un failover secondaire désactivé par défaut, activable uniquement par la Présidence après erreur HTTP définitive non ambiguë.

## Security, permissions and governance

- **Présidence**: seule autorité de configuration, activation des fournisseurs, budgets, politiques de routage, failover et approbation finale des attributions financières.
- **Agents**: identité technique interne; accès au gateway selon budget et modèles autorisés; peuvent soumettre des données de mission et des propositions mais ne peuvent pas modifier les règles centrales.
- **Évaluateurs**: identité de l'acteur conservée; une auto-évaluation par l'agent évalué doit être signalée et ne peut pas être considérée comme validation indépendante.
- **Secrets**: variables d’environnement / gestionnaire de secrets serveur uniquement; aucun secret dans le dépôt, le navigateur, les journaux ou les réponses API.
- **Audit**: changements de configuration, appels, décisions, évaluations, attributions, approbations et réconciliations doivent laisser une trace.
- **Arrêt**: désactivation fournisseur, suspension agent, désactivation budget ou arrêt global doivent empêcher les nouveaux appels; les réservations en cours restent réconciliables.
- **Aucune autorité nouvelle**: le laboratoire observe et recommande; il ne donne pas aux agents le droit d’engager des dépenses ou de déployer des changements.

## Data and integrations

- Réutiliser le registre existant `ai_usage_events`, les missions, agents, décisions, revenus confirmés, transactions du portefeuille et audit events.
- Les budgets doivent être cumulables : plafond global, plafond de l'agent, plafond fournisseur, plafond modèle et plafond facultatif agent × modèle.
- Étendre les réservations IA pour inclure le fournisseur sans casser les réservations OpenAI existantes.
- Ajouter des tables d'évaluation, de décision et d'attribution économique.
- Les missions et revenus restent reliés par identifiants existants; les preuves financières doivent référencer les écritures réellement enregistrées.
- Fournisseurs externes: OpenAI, Anthropic et xAI; appels réseau uniquement depuis le serveur.

## Edge cases and failure modes

- Fournisseur indisponible, HTTP 429, délai dépassé ou réponse malformée.
- Usage fournisseur absent: conserver la réservation pour rapprochement plutôt que déclarer un coût nul.
- Échec de persistance après appel facturable: marquer la réconciliation requise et ne pas relancer automatiquement.
- Modèle sans prix ou prix périmé: refuser l'appel.
- Répétition d'une référence d'appel, décision ou évaluation: appliquer une clé d'idempotence ou retourner un conflit.
- Mission sans revenu confirmé, sans dépense ou sans attribution: afficher les éléments manquants, pas un profit inventé.
- Mission multi-devises ou modèle sans coût imputable: isoler les montants et indiquer la limite.
- Faible nombre d'échantillons: ne pas présenter de vainqueur définitif.
- Approbation manquante: conserver l'état en attente et ne pas déclencher l'action réservée.

## Success criteria

- **SC-001**: Un appel de test par fournisseur est normalisé vers le même contrat interne et journalisé avec fournisseur, modèle, tokens, coût et latence.
- **SC-002**: Un appel désactivé, non tarifé ou hors budget est bloqué avant l'appel réseau.
- **SC-003**: Les rapports 7/30/90 jours et dates personnalisées renvoient des agrégats exacts et séparés par devise.
- **SC-004**: Les décisions peuvent être suivies de la proposition à l'issue sans confondre proposition, approbation et exécution.
- **SC-005**: Une attribution multi-modèles refuse toute somme de parts directes supérieure à 1.
- **SC-006**: Les revenus en attente et les attributions indirectes ne gonflent jamais le bénéfice attribué.
- **SC-007**: Les tests vérifient l'autorisation présidentielle, l'absence d'exposition de secrets, l'idempotence et la réconciliation des erreurs.
- **SC-008**: Aucun fournisseur n'est activé et aucune clé réelle n'est nécessaire pour réussir les tests automatisés.
- **SC-009**: Un agent sans modèle explicite est routé uniquement par une politique de mission active; le failover n'a lieu que si cette politique l'autorise et jamais après un timeout ambigu.

## Assumptions and unresolved questions

- Les prix et identifiants exacts des modèles sont fournis par configuration serveur et maintenus à jour par la Présidence.
- Les appels réels Claude/Grok ne peuvent être activés qu'après ajout des secrets côté hébergement et activation explicite du fournisseur.
- Les évaluations qualité peuvent être saisies par un évaluateur autorisé; l'évaluation automatique ne constitue pas à elle seule une vérité terrain.
- Les décisions à enregistrer sont les décisions importantes ayant une conséquence opérationnelle, financière, stratégique ou externe; les réponses conversationnelles ordinaires ne sont pas toutes des décisions.
- Le périmètre n'inclut pas la conversion de devises.
- Les politiques de routage restent désactivées par défaut; aucun agent ne peut modifier la politique ni autoriser le failover.
