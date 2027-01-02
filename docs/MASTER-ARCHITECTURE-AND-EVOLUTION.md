# Architecture maîtresse et registre d'évolution — Chapeau de Paille

> **Document de référence évolutif.** Il décrit la forme cible du système, les responsabilités de ses composants, leurs contrats, leur ordre de construction et l'historique des décisions. Les composants marqués « prévu » ou « brouillon » sont des plans, pas des fonctionnalités installées ou actives.

- **Vision / autorité de changement** : Président (utilisateur).
- **Maintien du document** : assistant de développement, sous autorisation.
- **Dernière mise à jour** : 2027-01-02.
- **État général** : architecture cible en conception ; inventaire technique existant en cours.
- **Mission de travail liée** : [Spec Kit 037 — Assistant de gestion de la consommation IA](../specs/037-ai-consumption-manager/spec.md).

## 1. Objectif final

Construire Chapeau de Paille comme une plateforme d'orchestration et de pilotage d'un ensemble d'activités et d'entreprises assistées par IA, sous l'autorité du Président. La plateforme doit permettre de définir des objectifs, constituer des capacités IA, créer et coordonner des missions, choisir les fournisseurs et modèles, observer les coûts et résultats, contrôler les autorisations et conserver une traçabilité vérifiable.

Le système doit rester modulaire : les composants peuvent être conçus et spécifiés avant leur installation. Une capacité prévue ne devient active qu'après son implémentation, ses tests et son activation explicite lorsque celle-ci est nécessaire.

**Règle absolue :** l'assistant peut proposer des améliorations de conception, relever les contradictions et préparer des révisions. Il ne modifie pas de sa propre initiative la vision, l'objectif final, les frontières d'autorité ou les décisions adoptées par le Président. Toute modification de ces éléments attend une autorisation explicite.

## 2. Méthode de construction : la voiture

Nous construisons dans cet ordre :

1. **Forme / châssis** — architecture globale, domaines, composants, responsabilités, dépendances, flux et contrats.
2. **Plan électrique et mécanique** — règles métier, états, interfaces, permissions, données, erreurs, observabilité et tests attendus.
3. **Inventaire des pièces** — distinguer ce qui existe réellement, ce qui est incomplet, ce qui est prévu et ce qui est abandonné.
4. **Installation progressive** — implémenter un composant à la fois dans les emplacements prévus, sans reconstruire le socle.
5. **Essais isolés** — tests unitaires, intégration, sécurité, compatibilité et scénarios d'échec.
6. **Mise en service** — activation uniquement après validation et autorisation appropriée.
7. **Amélioration récursive** — apprendre des résultats, proposer des corrections, mettre à jour le plan et conserver l'historique.

Un siège dessiné dans le plan n'est pas un siège installé. De même, un module documenté n'est pas une fonctionnalité disponible. L'interface ne doit pas présenter comme actif un composant seulement prévu.

## 3. Principes d'architecture

- **Audit avant ajout** : rechercher les fonctions, tables, services et interfaces existants avant de créer une nouvelle couche.
- **Réutilisation par défaut** : étendre le bon composant existant plutôt que dupliquer ses responsabilités.
- **Séparation des responsabilités** : domaine métier, application/orchestration, infrastructure/persistance, API et interface ne doivent pas être confondus.
- **Contrats explicites** : chaque module décrit ses entrées, sorties, états, erreurs, dépendances, autorisations et événements.
- **Autorité vérifiée côté serveur** : aucun rôle ou droit sensible ne peut être auto-déclaré par un agent ou par l'interface.
- **Refus par défaut pour les actions non autorisées** : une capacité technique ne vaut pas permission d'utilisation.
- **Traçabilité** : décisions, exécutions, coûts, suspensions, reprises et changements d'architecture doivent être audités.
- **Résilience** : idempotence, reprise sûre, traitement des résultats ambigus et absence de répétition automatique dangereuse.
- **Pas d'autonomie implicite** : les permissions d'exécuter une mission, de reprendre une mission et d'effectuer une action externe sont distinctes.
- **Pas de seuil de dépense IA imposé par défaut dans la vision actuelle** : la consommation doit être mesurée et les anomalies gérées intelligemment ; aucun plafond global, par agent ou par mission ne doit servir de blocage d'inférence dans la mission 037.
- **Aucune action financière ou externe implicite** : achat, paiement, recharge, publication, envoi et engagement externe gardent leurs propres permissions et approbations.

## 4. Carte logique cible (architecture conceptuelle)

Cette carte est un modèle fonctionnel. Elle ne prétend pas que chaque bloc existe déjà comme service indépendant.

```text
                         PRÉSIDENT
                 vision / arbitrage / autorisations
                            |
                 CONSOLE DE PILOTAGE
       objectifs • missions • alertes • résultats • audit
                            |
                 NOYAU DE GOUVERNANCE
        identité • permissions • décisions • délégations
                            |
          +-----------------+------------------+
          |                 |                  |
   ÉTAT-MAJOR         PREMIER MINISTRE     OBSERVABILITÉ
 capacités / équipes   planification /     usages / coûts /
 agents / compétences coordination         anomalies / audit
          |                 |                  |
          +-----------------+------------------+
                            |
                 ORCHESTRATION DES MISSIONS
         planification • affectation • exécution • état
                            |
              EXÉCUTEURS / AGENTS / OUTILS
       fournisseurs IA • modèles • MCP • APIs connectées
                            |
                   RÉSULTATS & DONNÉES
         livrables • événements • coûts • historiques

     Socle transverse : sécurité, identité, configuration,
      persistance, notifications, journal d'audit, tests.
```

Les relations hiérarchiques et institutionnelles existantes restent définies par [l'architecture institutionnelle](architecture.md) et la [constitution](constitution.md). Le schéma ci-dessus décrit les domaines techniques, pas une nouvelle hiérarchie d'agents.

## 5. Catalogue des domaines et contrats attendus

Les statuts décrivent la maturité documentaire, pas une promesse de livraison.

| Domaine | Responsabilité cible | Contrat / garde-fou | État documentaire |
|---|---|---|---|
| Présidence & gouvernance | Vision, arbitrage, autorisations, interruption | Les décisions réservées exigent le Président | Existant partiel ; à auditer |
| Identité & accès | Authentifier utilisateurs et identités de service | Rôle vérifié côté serveur, secrets protégés | Existant partiel |
| État-major | Définir, configurer, tester et affecter les capacités IA | Création/déploiement selon délégations | Existant partiel |
| Premier ministre | Transformer les objectifs en plans et missions | Ne peut pas s'accorder ses propres permissions | Existant partiel |
| Ministères / entreprises | Organiser les domaines et activités | Responsabilités et périmètres explicites | Existant partiel |
| Missions & orchestration | Cycle de vie, dépendances, exécution et résultats | États explicites, idempotence, contrôle de concurrence | Existant ; couverture à auditer |
| Fournisseurs & modèles | Connexions, sélection fournisseur/modèle et appels | Secrets côté serveur, permission distincte du choix technique | Existant partiel |
| MCP & outils | Connecteurs utilisables par la plateforme et ses agents | Scopes, consentement, journalisation et révocation | Prévu / brouillon |
| Usage & comptabilité IA | Mesurer tokens, appels, prix et coûts réels | Aucune donnée de coût inventée ; réconciliation des ambiguïtés | Existant partiel ; audit 037 |
| Assistant de gestion de consommation | Détecter le gaspillage et expliquer les anomalies | Pas de plafond d'inférence ; preuve avant intervention | Brouillon — Spec Kit 037 |
| Pause & reprise contrôlée | Suspendre le plus petit périmètre sûr et reprendre sur ordre | État préservé ; aucune reprise automatique | Brouillon — à concevoir |
| Notifications & activité | Informer sur les décisions, anomalies et interventions | Persistance et traçabilité ; pas seulement des toasts éphémères | Existant partiel / audit requis |
| Audit & historique | Conserver décisions, changements et événements | Écriture append-only lorsque pertinent, accès contrôlé | Existant partiel |
| Interface de pilotage | Rendre visibles les capacités réellement actives | Séparer actif, brouillon, désactivé et indisponible | Existant partiel |
| Résultats & performance | Relier missions, livrables, coûts et valeur produite | Métriques traçables et définitions stables | Prévu / à consolider |

Chaque domaine doit, avant implémentation, posséder une fiche de conception précisant : objectif, non-objectifs, propriétaire, données, API/événements, états, autorisations, dépendances, erreurs, observabilité, tests et stratégie de migration.

## 6. Cycle de vie commun d'un composant

```text
PROPOSÉ
  -> BROUILLON DOCUMENTÉ
  -> ARCHITECTURE VALIDÉE
  -> PRÊT À IMPLÉMENTER
  -> IMPLÉMENTÉ
  -> TESTÉ
  -> APPROUVÉ / ACTIVÉ
  -> EN EXPLOITATION
  -> À AMÉLIORER ou RETIRÉ (avec migration)
```

- Les transitions doivent être enregistrées dans ce document ou dans le registre de décisions.
- « Brouillon documenté » n'autorise ni déploiement ni activation.
- « Implémenté » n'implique pas « activé ».
- Une fonctionnalité qui échoue aux tests reste non prête.
- Une suppression doit documenter les dépendances, la migration, la conservation des données et le retour arrière.

## 7. Architecture de la consommation IA — conception cible

### 7.1 Mesure et comptabilité

Enregistrer, lorsque les fournisseurs le permettent : fournisseur, modèle, agent, mission, exécution, clé d'idempotence, tokens entrants/sortants, coût estimé, coût réel, devise, horodatage, statut de règlement et état de rapprochement. Distinguer clairement estimations et valeurs confirmées. Garder les prix nécessaires au calcul.

Les plafonds globaux, par agent et par mission ne sont pas le mécanisme de protection retenu dans la mission 037. Les politiques d'autorisation d'accès à un fournisseur ou à un modèle restent une question distincte et doivent être auditées séparément.

### 7.2 Détection

Le futur assistant observe les traces d'usage et l'avancement réel : répétitions, boucles, appels équivalents, hausse de consommation sans progression, erreurs répétées, coût inhabituel et adéquation modèle/tâche. Les règles doivent être explicables, versionnées et testées sur des cas normaux et pathologiques. Un coût élevé seul ne prouve pas un gaspillage.

### 7.3 Intervention

L'assistant peut, dans le périmètre explicitement délégué, suspendre l'activité fautive au niveau le plus précis qui soit sûr. Il conserve le contexte, les résultats, les checkpoints et les références de facturation. Il explique le motif et les éléments qui l'étayent.

### 7.4 Reprise

Aucune reprise automatique. Une reprise exige une commande explicite, authentifiée et ciblée du Président/utilisateur autorisé. La reprise ne doit jamais contourner un blocage manuel, une configuration invalide, une réponse fournisseur ambiguë ou une réconciliation de facturation en attente.

### 7.5 Frontières de permission

Le pouvoir de suspendre/reprendre une exécution IA ne confère aucun droit d'achat, recharge de crédits, paiement, publication, envoi de message ou autre action externe. Ces pouvoirs restent séparés.

## 8. Feuille de route maîtresse

Les phases ci-dessous sont des prévisions de conception. Leur présence ici ne vaut pas autorisation de les implémenter toutes.

### Phase A — Forme complète et inventaire (en cours)
- Consolider la carte des domaines et leurs responsabilités.
- Cartographier les composants réellement présents dans le dépôt.
- Identifier doublons, dépendances, lacunes, contradictions et risques.
- Définir les contrats, états et frontières de permission.
- Réconcilier les documents historiques avec cette architecture maîtresse.

### Phase B — Fondations transverses
- Stabiliser identité, permissions, audit, configuration, persistance et observabilité.
- Définir les contrats d'événements et d'erreurs.
- Vérifier les migrations, sauvegardes, compatibilité et retour arrière.

### Phase C — Cycle mission complet
- Spécifier création, planification, affectation, exécution, progression, résultat, échec, suspension et reprise.
- Définir les dépendances et le traitement des appels fournisseurs ambigus.
- Relier missions, livrables, agents, modèles et consommation.

### Phase D — Fournisseurs, modèles et outils
- Définir les connexions multi-fournisseurs et la sélection explicite du modèle.
- Définir le catalogue MCP, les scopes, la révocation et les secrets.
- Tester les adaptateurs sans donner de permissions externes implicites.

### Phase E — Consommation intelligente
- Distinguer prix, estimation, coût réel, réservations et rapprochement.
- Supprimer les plafonds de dépenses comme bloqueurs d'inférence, sans perdre les données.
- Concevoir puis tester détection, pause ciblée, notifications et reprise explicite.
- Ne pas activer d'intervention automatique avant validation des faux positifs et des garde-fous.

### Phase F — Console et expérience opérateur
- Présenter clairement l'état réel de chaque module.
- Centraliser missions, résultats, consommation, alertes et historique.
- Permettre l'activation/désactivation uniquement selon les permissions établies.

### Phase G — Activités et entreprises
- Relier opportunités, missions, équipes, opérations, revenus et coûts.
- Définir les indicateurs de performance et les rapports.
- Étendre seulement lorsque les besoins et la charge le justifient.

### Phase H — Fiabilité et amélioration continue
- Tests de charge, sécurité, reprise, migrations et résilience.
- Analyse des incidents et des écarts entre résultats attendus et réels.
- Propositions d'amélioration documentées et arbitrées.

## 9. Registre des avancées

### 2027-01-02 — Initialisation du registre maître
- Création prévue de ce document dans la branche de travail liée à la PR #96.
- Formalisation de la méthode « architecture complète d'abord, installation ensuite ».
- Définition des états brouillon/validé/implémenté/testé/activé.
- Ajout de la carte logique cible, du catalogue de domaines et de la feuille de route.
- La mission 037 est maintenue en brouillon ; aucune fonctionnalité runtime n'est déclarée installée par ce document.

### 2027-01-02 — Audit initial de la consommation IA
- Constat : la migration 021 a supprimé le plafond global, mais laisse des contrôles par agent et par mission dans le chemin de réservation.
- Constat : le runtime OpenAI utilise la réservation SQL couplée aux plafonds ; l'idempotence, le règlement réel et la réconciliation doivent être préservés.
- Constat : le réglage Tarification API commande aussi l'enregistrement des coûts des fournisseurs connectés ; son remplacement doit être conçu avant suppression.
- Constat : le worker de mission est le propriétaire naturel de l'exécution, mais ne possède pas encore de statut spécifique de suspension par l'assistant.
- Détails techniques : [audit Spec Kit 037](../specs/037-ai-consumption-manager/audit.md).

## 10. Prévisions et risques ouverts

- Déterminer si le suivi des coûts devient toujours actif ou si une préférence de mesure distincte subsiste ; le suivi doit rester fiable et visible.
- Séparer les plafonds de dépense des autorisations d'utilisation des fournisseurs/modèles.
- Identifier le mécanisme durable de notification avant d'en créer un nouveau.
- Concevoir une pause qui ne confonde pas suspension volontaire, blocage manuel, expiration de lease et résultat fournisseur ambigu.
- Vérifier la cohérence des documents historiques : certaines feuilles de route mentionnent encore des budgets plafonnés ; ces textes ne doivent pas être modifiés silencieusement sans audit.
- Établir un inventaire exhaustif des routes, migrations, consommateurs et tests avant toute suppression.

## 11. Protocole d'amélioration récursive et de changement d'objectif

À chaque cycle de travail :

1. Lire ce document et le registre de décisions avant de modifier l'architecture.
2. Comparer l'état réel du dépôt à la cible documentée.
3. Noter les avancées vérifiées, les tests réellement exécutés et les éléments encore incertains.
4. Identifier les écarts, dettes, contradictions et opportunités d'amélioration.
5. Proposer les changements avec leurs bénéfices, coûts, risques et conséquences sur les modules existants.
6. Appliquer les corrections internes conformes à l'objectif adopté dans le périmètre autorisé.
7. **Pour toute modification de l'objectif final, de la vision, des responsabilités institutionnelles ou des permissions fondamentales : demander l'autorisation explicite du Président avant de modifier ce document ou les spécifications correspondantes.**
8. Ajouter une entrée datée au registre des avancées et, pour toute décision structurante, au [registre des décisions](decision-log.md).
9. Ne jamais présenter un élément planifié comme implémenté, testé ou activé.

### Format obligatoire d'une entrée d'avancement

- Date et branche/commit/PR concernés.
- Objectif du cycle.
- Fichiers et composants inspectés ou modifiés.
- Changements réalisés (avec liens/commits).
- Tests exécutés et résultats exacts.
- Éléments non terminés et incertitudes.
- Risques et dépendances.
- Prochaine étape proposée.
- Décision présidentielle requise, le cas échéant.

## 12. Historique des révisions de ce document

| Version | Date | Changement | Autorisation |
|---|---|---|---|
| 0.1 | 2027-01-02 | Création de l'architecture maîtresse et du registre évolutif ; objectif initial documenté sans le modifier | Demande explicite du Président dans la conversation |
