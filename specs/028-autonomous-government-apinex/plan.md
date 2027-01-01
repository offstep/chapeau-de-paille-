# Implementation Plan: Gouvernement autonome par projets avec APInex exclusif

**Branch**: `028-autonomous-government-apinex`  
**Spec**: [spec.md](./spec.md)  
**Status**: Approved by the President on 2027-01-01; implementation authorized subject to dependency reconciliation and the explicit safety gates below

## Summary

Faire évoluer Chapeau de Paille d'une orchestration centrée sur les missions vers un gouvernement piloté par projets durables. Le Président donne un mandat versionné ; le Premier ministre planifie et coordonne les programmes, missions et tâches ; les ministères exécutent leurs portefeuilles ; l'État-major met à disposition les profils d'agents approuvés. Toute inférence autonome passe exclusivement par APInex. Le contrôle d'utilisation des modèles payants est un réglage présidentiel persistant de l'onglet « Tarifs », désactivé par défaut et imposé côté serveur.

L'implémentation sera incrémentale. Elle réutilisera le domaine, les repositories, le coffre-fort, le runtime, les contrôles budgétaires et le système d'audit déjà présents. Aucun nouveau service distribué ou framework d'agents ne sera introduit sans preuve de nécessité.

## Technical context

- Runtime : Node.js 20+, JavaScript ES modules.
- Persistance : Neon PostgreSQL ; migrations SQL versionnées dans `migrations/`.
- Serveur HTTP : `src/server.mjs`.
- Tests : Node.js built-in test runner (`node --test`) et scripts npm existants.
- Architecture : couches `src/domain`, `src/application`, `src/http`, `src/infrastructure`, `src/repositories`, `src/ai`, `src/integrations`.
- Runtime fournisseur existant : `src/ai/connected-provider-runtime.mjs`, `src/ai/openai-runtime.mjs`, `src/integrations/adapter-registry.mjs`, `src/integrations/provider-adapters.mjs`, coffre-fort `src/integrations/secret-vault.mjs`.
- Exécution actuelle : `src/application/mission-worker-service.mjs` ; orchestration initiale : `src/application/orchestration-service.mjs`.
- Gouvernance budgétaire existante à examiner/réutiliser : `src/ai/usage-governor.mjs`, `src/ai/budget-admin.mjs`, `api_pricing_settings` et les repositories finance/audit.
- Fournisseur imposé : API root fixe `https://api.apinex.bond/v1`. Aucun fallback direct vers un autre fournisseur.

## Constitution and governance gate

- [x] Alignement initial avec `docs/constitution.md` et `.specify/memory/constitution.md`.
- [x] L'autorité présidentielle, les pouvoirs réservés et l'approbation des déploiements de capacités restent inchangés.
- [x] Les permissions et l'autorisation des modèles payants sont vérifiées côté serveur.
- [x] Secrets conservés dans le coffre-fort serveur ; aucun secret dans Git ou dans le navigateur.
- [x] Les actions financières, externes, irréversibles et les déploiements gardent leurs approbations explicites.
- [x] Approbation présidentielle reçue (« Vas-y ») le 2027-01-01 ; l'implémentation est autorisée dans le respect des dépendances et contrôles ci-dessous.
- [ ] Les seuils financiers exacts et délégations non encore définis doivent être inscrits dans le mandat ou la politique avant toute autonomie réelle.

**Implementation gate — PR #68 :** La PR #68 contient un travail actif et non fusionnable sur plusieurs fichiers qui seront nécessaires à l'intégration APInex. Une demande de coordination a été postée sur la PR ; aucune modification des fichiers partagés ne sera faite avant clarification. Les modules isolés et tests sans dépendance au serveur peuvent avancer.

**Constitution gate — point de blocage à respecter :** `docs/constitution.md` prévoit que les déploiements de nouveaux profils opérationnels passent par validation présidentielle. La cible de 40 profils ne permet donc pas à l'État-major de les activer librement. Le système peut enregistrer/préparer des profils, mais leur activation doit suivre le processus constitutionnel existant. Toute évolution de cette règle nécessite une modification constitutionnelle séparée.

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| Comment faire respecter APInex-only ? | Runtime actuel multi-fournisseurs et connexions historiques | Politique serveur centralisée au niveau du routeur et du worker ; aucun fallback | Le choix UI seul ne constitue pas une frontière de sécurité |
| Comment gérer les modèles payants ? | Usage governor et paramètres de tarification existent ; APInex distingue quota free et wallet prépayé | Paramètre serveur singleton, false par défaut ; contrôle avant chaque nouvel appel payant | Le toggle ne doit jamais être la seule protection financière |
| Que fait le toggle dans Tarifs ? | Activation/désactivation présidentielle demandée | Afficher état, impact, sauvegarde confirmée et dernière modification ; refuser les modifications non autorisées | Contrôle compréhensible et auditable |
| Désactivation pendant un appel payant | Un appel déjà envoyé ne peut pas être annulé rétroactivement de manière fiable | Bloquer immédiatement les nouveaux appels payants ; rapprocher et journaliser les appels déjà en vol | Éviter une promesse d'annulation fausse |
| Quota et débit | Quotas/RPM APInex partagés au niveau du compte | Un ordonnanceur global et une file durable, alimentés par les états APInex | 40 profils ne signifient pas 40 RPM indépendants |
| Architecture de projet | Modèle mission existant et orchestration heuristique | Ajouter projet/mandat/programme/work items en réutilisant les entités existantes lorsqu'elles suffisent | Éviter une seconde implémentation du même concept |
| PR concurrente | PR #68 est ouverte, draft, non mergeable et touche déjà des composants d'exécution IA | Réconcilier son diff complet avant de modifier tout fichier partagé | Éviter d'écraser ou dupliquer le travail existant |

## Architecture and data model

### Flux logique cible

`Président → Mandat de projet → Premier ministre / Planner → Programmes et DAG de tâches → Ministères → État-major / profils approuvés → Scheduler global → Adaptateur APInex → Ledger, audit et rapports`

### Responsabilités

- **Domaine** : invariants du mandat, transitions de projet, règles d'admissibilité des modèles, enveloppes et autorisations.
- **Application** : création/planification de projet, orchestration de tâches, contrôle du toggle, consultation des statuts APInex et reporting.
- **Repositories** : persistance des projets, mandats versionnés, work items, paramètres de tarification, snapshots fournisseur, ledger et audit.
- **Intégrations** : adaptateur APInex à endpoint fixe ; le secret est déchiffré uniquement côté serveur.
- **Scheduler/worker** : file persistante, dépendances, leases, idempotence, retries bornés, pacing RPM partagé, reprise et arrêt.
- **Interface** : onglets Projets, Missions et Tarifs ; le navigateur ne décide jamais de l'accès au wallet.

### Paramètre d'autorisation payante

Ajouter un paramètre persistant dédié, par exemple `paid_models_enabled`, séparé de `api_pricing_settings.enabled` (qui concerne la configuration de calcul des coûts et ne doit pas être réinterprété comme une autorisation de dépense). Valeur initiale : `false`.

Chaque appel doit vérifier côté serveur :
1. fournisseur = APInex ;
2. modèle réellement présent dans le catalogue synchronisé ;
3. modèle free éligible OU autorisation payante active ;
4. budget global et budget du projet disponibles ;
5. solde APInex suffisant et snapshot de statut suffisamment récent ;
6. mandat actif, agent autorisé, projet non suspendu et arrêt global inactif.

Le toggle n'augmente aucun plafond et ne contourne jamais les budgets. Si désactivé, un appel payant n'est pas envoyé ; le routeur cherche un modèle gratuit admissible ou bloque/met en attente la tâche.

### Cohérence des appels

- Un seul ordonnanceur applique le RPM partagé du compte APInex à tous les agents.
- Les appels facturables ont une clé idempotente et un état de rapprochement.
- Après un timeout ambigu, aucun nouvel appel facturable n'est tenté avant rapprochement.
- Désactiver l'autorisation bloque les appels payants nouvellement autorisés ; les appels déjà envoyés restent enregistrés jusqu'à leur résultat/rapprochement.

## API / contracts

Les chemins exacts seront alignés sur le routage HTTP et les conventions déjà présentes après lecture complète du serveur et des pages dashboard.

- `GET` état de tarification et d'autorisation payante : renvoie uniquement les paramètres publics, l'état d'autorisation, la date de modification et l'acteur de modification ; jamais de clé API.
- `PUT/PATCH` autorisation payante : booléen strict ; Président seulement ; écrit le paramètre et un événement d'audit dans une transaction.
- API de catalogue/statut APInex : catalogue, quota, RPM, solde, horodatages et erreurs normalisées.
- API projets : créer, lire, modifier le mandat via une nouvelle version, suspendre, reprendre, clôturer.
- API planification : générer un plan en mode simulation, valider et mettre en file selon le mandat.
- Toutes les routes exigent authentification, permission serveur, validation stricte, réponses sans secrets et cache-control no-store.

Les noms de routes, DTO et méthodes de repository seront fixés après inspection du dashboard et des handlers existants ; ne pas créer une API parallèle si un contrat existant peut être étendu sans rupture.

## Files affected

Fichiers probables à étendre (liste non exhaustive avant réconciliation PR #68) :

- `src/server.mjs` — routes et contrôles d'accès.
- `src/ai/connected-provider-runtime.mjs`, `src/ai/openai-runtime.mjs`, `src/ai/inference-gateway.mjs` si présent après intégration — point de contrôle APInex-only et admissibilité payante.
- `src/integrations/provider-adapters.mjs`, `src/integrations/adapter-registry.mjs`, nouvel adaptateur APInex — contrat fournisseur fixe.
- `src/application/mission-worker-service.mjs`, `src/application/orchestration-service.mjs` — exécution et orchestration.
- nouveaux modules `src/domain/project*.mjs`, `src/application/project*.mjs`, `src/repositories/project*.mjs` seulement si aucun contrat existant ne couvre les besoins.
- repository/handler existant de tarification et paramètres globaux — toggle persistant.
- dashboard existant — onglet Tarifs, état et feedback de sauvegarde.
- `migrations/` — tables/colonnes/index/contraintes versionnés.
- tests unitaires, d'intégration HTTP, migrations et documentation opérationnelle.

**Interdiction de modifier ces fichiers avant réconciliation du diff complet de PR #68** : runtime d'inférence, adaptateurs fournisseur, worker, serveur, registre d'agents et migrations concernées. PR #68 annonce 54 fichiers modifiés ; la première lecture de son endpoint de fichiers n'a retourné qu'une page. Il faut récupérer toutes les pages et les commits avant de réserver les fichiers.

## Testing and verification

- Tests unitaires de domaine : toggle false par défaut, refus d'un modèle payant si false, admission conditionnelle si true, budgets jamais contournés.
- Tests d'autorisation HTTP : Président autorisé ; agents/ministres et requêtes non authentifiées refusés.
- Tests de persistance : transaction, audit, valeur par défaut après migration, mise à jour concurrente.
- Tests runtime : APInex seul ; fournisseur direct refusé ; aucun fallback ; modèle retiré refusé.
- Tests scheduler : RPM partagé entre agents, quota épuisé, 429, snapshot périmé, solde insuffisant, reprise après reset.
- Tests d'idempotence : timeout ambigu ne déclenche pas un second appel facturable.
- Tests d'arrêt : désactivation du toggle et arrêt projet/global empêchent les nouveaux appels ; état des appels en vol conservé.
- Tests dashboard : état initial, activation/désactivation, erreurs API, confirmation de sauvegarde, actualisation après rechargement.
- Tests de projet : mandat versionné, graphe de dépendances, simulation sans appel APInex, suspension/reprise.
- Commandes de base : `npm run check`, `npm test`, migrations sur base CI isolée ; compléter par scripts réellement présents après inspection de `package.json`.
- Aucun test d'intégration ne doit consommer le wallet réel par défaut ; mocks/fakes et environnement de test isolé.

## Rollout, migration and rollback

1. Réconcilier PR #68 et les autres branches actives ; choisir un point de base propre.
2. Ajouter la migration additive avec autorisation payante désactivée par défaut.
3. Déployer d'abord les routes de lecture et l'UI ; vérifier que l'état affiché vient du serveur.
4. Déployer le contrôle serveur avant d'activer le moindre modèle payant.
5. Synchroniser le catalogue et les snapshots APInex sans lancer de missions autonomes.
6. Tester en simulation, puis en environnement contrôlé avec modèle gratuit.
7. Tester le toggle payant avec un mock et un budget minime dédié seulement après autorisation financière explicite.
8. Activer progressivement l'orchestration de projets et le scheduler.
9. En cas de régression : désactiver l'autorisation payante, suspendre les projets, bloquer les nouveaux appels, conserver le ledger/audit et revenir à la version précédente de l'application. Ne pas supprimer les données de suivi.

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| PR #68 et nouvelles modifications concurrentes | Conflits ou régression runtime | Paginer le diff et coordonner les fichiers avant tout changement |
| Toggle seulement côté UI | Dépenses non autorisées | Vérification serveur à chaque appel |
| Toggle confondu avec la tarification | Autorisation involontaire | Paramètre dédié distinct de `api_pricing_settings.enabled` |
| Quota/RPM partagés | 429 et blocages | Scheduler global avec pacing et marge |
| Coût estimé incorrect ou usage absent | Dépenses non rapprochées | Réserver avant appel, rapprocher après réponse, bloquer sur ambiguïté |
| Activation de 40 agents non conforme | Violation constitutionnelle et surcharge | 40 profils au registre ; activation soumise à approbation présidentielle et quotas |
| Déploiement trop tôt | Actions externes non contrôlées | Simulation, CI, approbation explicite et rollout progressif |
