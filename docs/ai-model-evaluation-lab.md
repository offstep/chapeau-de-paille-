# Laboratoire d’évaluation des modèles IA

## Objectif et gouvernance

Le laboratoire compare les modèles OpenAI, Anthropic et xAI à partir des appels, des missions, des évaluations, des décisions et des écritures financières réelles. Il mesure et recommande; il ne modifie pas les pouvoirs institutionnels et ne déclenche aucun paiement.

La Présidence contrôle les fournisseurs, les modèles, les prix, les budgets et les attributions financières vérifiées. Les budgets et fournisseurs sont désactivés par défaut. Aucun secret fournisseur n'est enregistré dans PostgreSQL ou dans Git.

## Migrations

Appliquer dans l'ordre, après les migrations précédentes :

1. `006_ai_usage_accounting.sql` — budgets globaux / agents et réservations historiques.
2. `007_agent_service_identities.sql` — identités techniques des agents.
3. `008_ai_model_evaluation_lab.sql` — fournisseurs, catalogue, évaluations, décisions, attributions et fonctions provider-aware.
4. `009_ai_layered_budgets.sql` — plafonds fournisseur, modèle et agent × modèle.
5. `010_mission_finance_linkage.sql` — rattachement explicite des dépenses du portefeuille à une mission.
6. `011_ai_mission_routing_policies.sql` — politiques de routage par catégorie et failover présidentiel.

Les migrations 008, 009 et 010 sont additives. Elles ne créent aucune clé fournisseur et n'activent aucun fournisseur, modèle ou budget. Vérifier le SQL sur une branche Neon isolée avant toute application à l'environnement principal. Aucune migration de production n'est exécutée par cette livraison.

## Secrets serveur

Configurer uniquement dans le gestionnaire de secrets de l'hébergement :

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `XAI_API_KEY`

Les noms de variables sont fixés dans le code. Les clés ne sont jamais stockées dans les tables, retournées par les API ou envoyées au navigateur. L'activation d'un fournisseur est refusée si sa clé serveur est absente.

## Fournisseurs et modèles

Le Président utilise **Gouvernance IA** dans la Cité 3D :

1. vérifier la présence du secret serveur ;
2. définir un plafond mensuel du fournisseur et l'activer ;
3. ajouter l'identifiant exact du modèle fourni par le fournisseur ;
4. saisir les tarifs d'entrée et de sortie en USD par million de tokens ;
5. définir le plafond mensuel du modèle et l'activer ;
6. activer le modèle ;
7. autoriser `provider/model` dans la liste des modèles d'un agent ;
8. activer les budgets global et individuel de l'agent.

Les tarifs sont saisis comme entiers en micro-USD par million de tokens. Exemple : 2,50 USD / million = 2 500 000 micro-USD. La version du prix est conservée avec l'événement pour permettre un audit historique. Ne pas copier un tarif sans vérifier le modèle, le contexte, le palier et la date chez le fournisseur.

Les plafonds appliqués à chaque appel sont : global, agent, fournisseur, modèle et, si configuré, agent × modèle. Une réservation est créée avant l'appel réseau avec une marge de sécurité de 20 % sur l'estimation. Le coût réel est réglé à partir des tokens renvoyés par le fournisseur; tout dépassement de la réservation est marqué dans les métadonnées et bloque ensuite les appels qui dépasseraient les plafonds.

Les agents envoient `input`, et éventuellement `provider`, `model`, `missionId`, `requestCategory` et `maxOutputTokens` à `POST /api/ai/responses`. Si seul le modèle est indiqué, OpenAI est choisi pour compatibilité avec les anciens clients. Si fournisseur et modèle sont omis ensemble, le gateway applique la politique active de la catégorie de mission. Les demandes de dépense du portefeuille doivent aussi inclure `missionId` pour relier la dépense exécutée à la mission. Si `provider` est omis, OpenAI est choisi pour compatibilité de contrat, mais le fournisseur, le modèle et tous les budgets doivent tout de même être activés côté serveur.

## API du laboratoire

Toutes les routes de gouvernance, d'évaluation et de rentabilité sont réservées à un Président actif, sauf la création de traces de décision par un agent autorisé.

- `GET /api/ai/providers` — configuration non secrète des fournisseurs et modèles.
- `PUT /api/ai/providers/:provider` — activation et plafond fournisseur.
- `PUT /api/ai/models` — activation, tarification et plafond du modèle.
- `PUT /api/ai/budgets/agent-models` — plafond facultatif par agent et modèle.
- `GET /api/ai/routing-policies` — politiques de routage par catégorie.
- `PUT /api/ai/routing-policies` — stratégie primaire, secours et failover contrôlés par la Présidence.
- `GET /api/ai/lab/overview?period=7|30|90` — synthèse filtrable.
- `GET /api/ai/lab/overview?period=custom&from=ISO&to=ISO` — période personnalisée, fin exclusive.
- `POST /api/ai/lab/evaluations` — évaluation qualité / autonomie / réussite avec provenance et preuve.
- `POST /api/ai/lab/decisions` — trace d'une décision proposée par un modèle.
- `PUT /api/ai/lab/decisions/:id/outcome` — validation présidentielle de l'approbation, de l'exécution et du résultat.
- `POST /api/ai/lab/attributions` — attribution directe ou influence indirecte par mission.

Les appels ordinaires restent authentifiés par une identité technique `cpa_...` ou une liaison Neon Auth existante. L'agent est résolu côté serveur; une identité fournie dans le corps ne remplace jamais l'identité authentifiée.

## Méthode d'évaluation

Chaque évaluation doit préciser :

- la mission et le fournisseur/modèle ;
- la catégorie et la complexité quand elles sont connues ;
- la qualité (0–100), la fiabilité (0–100), le statut d'achèvement ;
- le nombre d'interventions humaines et l'autonomie (0–100) ;
- l'évaluateur, la méthode et une référence de preuve.

Une valeur absente reste `null`, jamais zéro. Un appel HTTP réussi n'est pas une mission réussie. Un score automatique ou un auto-rapport d'agent n'est pas une validation indépendante.

Les comparaisons doivent être segmentées par catégorie et complexité, et lues avec le volume d'échantillons. Les filtres permettent aussi de limiter l'analyse par fournisseur, modèle, agent et devise financière; le filtre de devise n'altère pas les coûts IA, toujours comptabilisés en USD. Les résultats globaux ne suffisent pas à choisir un modèle pour toutes les missions.

## Routage par mission

La Présidence peut créer une politique par catégorie ou une politique `*` par défaut. Stratégies disponibles :

- `fixed` : modèle principal explicite.
- `lowest_cost` : plus faible somme des tarifs d'entrée et de sortie configurés.
- `best_quality` : meilleure qualité moyenne sur les 30 derniers jours, uniquement si le nombre minimal d'évaluations notées est atteint.
- `best_value` : qualité et fiabilité fournisseur rapportées au tarif combiné.
- `balanced` : score pondérant qualité, fiabilité évaluée, autonomie, fiabilité observée, latence et coût.

Les stratégies dynamiques ne choisissent que des modèles autorisés pour l'agent, actifs, budgétés et disposant d'un secret serveur. Si l'échantillon qualité est insuffisant, le gateway utilise le modèle principal configuré, sinon le modèle disponible le moins coûteux. Une politique désactivée ne route aucun appel.

Le failover est désactivé par défaut. Il ne se produit que si la politique correspond à la catégorie et au modèle primaire, qu'un modèle de secours a été configuré et que la Présidence a activé le failover. Il est limité aux réponses HTTP 429 ou 5xx explicites, hors 504. Un timeout réseau ambigu n'entraîne jamais de basculement automatique; la réservation reste à réconcilier.

## Décisions

Une trace de décision conserve le modèle proposant, l'agent proposant, l'agent exécutant, la mission, la justification, les preuves, le risque, l'approbation présidentielle requise, l'exécution et l'issue.

Les états sont distincts : proposée, approuvée/rejetée, exécutée/échouée/non exécutée, puis résultat inconnu/succès/partiel/échec. Une décision réservée ne peut pas être marquée exécutée sans approbation présidentielle. Les décisions à risque élevé ou critique exigent une preuve et une approbation présidentielle. Un agent ne peut pas proposer au nom d'un autre agent ni se désigner comme exécutant d'un autre agent. Une proposition n'est jamais comptée comme une décision réussie.

## Rentabilité et attribution

Le laboratoire utilise les sources existantes :

- revenus uniquement quand `revenue_entries.status='received'` ;
- dépenses directes uniquement quand une transaction du portefeuille est publiée (`wallet_transactions.status='posted'`), débitrice, de type `expense` ou `payment`, hors catégorie `ai_usage`, et liée explicitement à la mission ;
- coûts IA réels issus de `ai_usage_events` et des tokens renvoyés par le fournisseur ;
- attributions directes seulement quand elles sont `verified` par la Présidence.

Pour une attribution directe de part (s) :

- revenu attribué = revenu confirmé × (s) ;
- dépense directe attribuée = dépense enregistrée × (s) ;
- bénéfice attribué USD = revenu attribué USD − dépense directe attribuée USD − coût IA réel du modèle ;
- marge = bénéfice attribué / revenu attribué ;
- ROI IA = bénéfice attribué / coût IA réel du modèle.

Si le dénominateur est nul, le ratio est `null`. Les parts directes vérifiées d'une mission ne peuvent pas dépasser 100 % au total. Les revenus, dépenses et coûts IA sont filtrés sur la période choisie; une attribution est prise en compte si elle a été validée au plus tard à la fin de cette période. Les participations de type `influenced` ont une part nulle et n'ajoutent aucun bénéfice attribué.

**Aucune conversion EUR/XOF/USD n'est supposée.** Si une mission comporte des revenus ou dépenses non USD, le bénéfice net et le ROI restent non calculables tant qu'un taux de change vérifié n'est pas fourni. Les montants d'origine sont présentés séparément.

Le bénéfice attribué à un modèle ne signifie pas que le modèle a généré seul le revenu. Il s'agit d'une allocation documentée du résultat de la mission, soumise à une preuve et à une validation présidentielle. Les revenus en attente, les coûts estimés et les influences indirectes ne sont jamais présentés comme un bénéfice vérifié.

## Incidents et rapprochement

- HTTP 4xx/5xx explicite : l'appel échoué est journalisé et la réservation est libérée.
- Timeout réseau ambigu : la réservation est conservée avec l'état `reconciliation_required`; aucun retry aveugle.
- Réponse fournisseur sans usage : conserver la réservation pour rapprochement.
- Échec d'écriture après réponse réussie : conserver la réservation et créer une trace de réconciliation.
- Aucun failover automatique entre fournisseurs n'est activé par défaut; seules les politiques activées par la Présidence peuvent l'autoriser.

## Vérification

- `npm run check`
- `npm test`
- build de production de `city-3d`
- tests provider avec `fetch` simulé; aucun secret réel ni appel payant requis.

La migration, les secrets, les budgets, les fournisseurs, les modèles et les déploiements de production doivent être activés séparément après validation.
