# Plateforme centrale de connexion MCP

## Objectif
La plateforme Chapeau de Paille doit fournir une interface d'administration permettant au Président de connecter, configurer, tester, autoriser et révoquer les serveurs MCP utilisés par les agents. Les agents ne se connectent jamais directement aux comptes fournisseurs et ne reçoivent jamais les secrets OAuth/API.

## Architecture
Interface Président — Centre des intégrations → API Integrations/OAuth Callback → coffre de secrets + registre des connexions → MCP Gateway → serveurs MCP distants et adaptateurs API → agents autorisés.

Le runtime Chapeau reste l'autorité de sécurité. Un serveur MCP ou une réponse d'outil ne peut pas modifier les rôles, permissions ou règles de gouvernance.

## Interface attendue
1. Catalogue : fournisseurs, descriptions, catégories, URL officielles, méthodes d'authentification et état de vérification.
2. Connecter : lancer OAuth ou saisir les identifiants API dans un formulaire sécurisé.
3. Connexions : comptes, propriétaire, environnement, expiration, scopes et état.
4. Tester : vérifier l'authentification, initialiser MCP et lister les outils sans action métier.
5. Permissions : associer connexions et outils aux agents, ministères et missions. Refus par défaut.
6. Journal : connexions, renouvellements, appels, erreurs et révocations.
7. Révoquer/déconnecter : bloquer immédiatement l'accès dans la passerelle et révoquer les credentials si possible.

## Modèle de données proposé
- integration_providers : fournisseur, nom, description, type, URL, configuration publique, statut de vérification.
- integration_connections : fournisseur, propriétaire, compte externe, environnement, état, scopes, dates OAuth, références de secrets.
- integration_tools : outils découverts, schémas, annotations, niveau de risque, état d'approbation.
- agent_integration_permissions : agent, connexion, outils et opérations autorisés, limites.
- integration_audit_logs : acteur, agent, connexion, outil, arguments expurgés, résultat, horodatage, corrélation.
- oauth_states : state anti-CSRF à usage unique, expiration et session administrateur.

Les jetons et secrets ne sont jamais stockés en clair dans les tables applicatives. La base ne contient que des références vers un coffre de secrets côté serveur.

## Parcours de connexion
1. Le Président choisit un fournisseur.
2. Le backend crée un state OAuth aléatoire, à usage unique, lié à sa session.
3. Le navigateur est redirigé vers le fournisseur.
4. Le callback serveur vérifie state, redirect URI et PKCE si applicable, échange le code et stocke les jetons dans le coffre.
5. Le backend initialise la session MCP et découvre les outils.
6. Le Président examine les outils et scopes.
7. Il attribue explicitement les permissions aux agents.
8. La connexion devient disponible selon la politique d'accès.

Un OAuth réussi ne donne jamais automatiquement accès à tous les agents.

## Contrat du runtime MCP
- Privilégier Streamable HTTP pour les serveurs distants modernes ; supporter stdio uniquement pour des processus isolés contrôlés par le serveur.
- Utiliser les SDK MCP maintenus et versions épinglées.
- Découvrir dynamiquement les outils, valider leurs schémas et appliquer une liste blanche.
- Traiter descriptions, sorties et contenus distants comme des données non fiables.
- Ne jamais exposer les credentials aux prompts, au frontend ou aux journaux.
- Appliquer timeout, limites de taille, quotas, rate limits, circuit breaker et arrêt d'urgence.
- Revalider les autorisations à chaque appel.
- Les écritures, publications, messages, paiements, remboursements, dépenses, suppressions et changements d'accès nécessitent une approbation explicite selon la gouvernance.
- Isoler les connexions par organisation, tenant et environnement ; aucun partage implicite.

## Canva — premier connecteur
Ajouter Canva au catalogue avec son serveur MCP distant officiel. Endpoint de connexion à confirmer selon la documentation Canva à l'implémentation ; ne pas reprendre une URL non vérifiée comme constante de production. Utiliser le flux d'autorisation réellement pris en charge par Canva.

Capacités à découvrir dynamiquement : recherche/consultation des designs autorisés, création, modification et export dans les formats supportés. Ne pas coder en dur une liste supposée d'outils : utiliser la découverte MCP, afficher descriptions et schémas, puis faire approuver les permissions. Partage et publication externe restent soumis à validation humaine.

## Phasage
Phase 1 : catalogue, connexions, coffre de secrets, OAuth sécurisé, registre des outils, passerelle, permissions par agent et audit.
Phase 2 : connexion Canva réelle, découverte des outils, tests sur espace de travail de test, attribution à Business & Acquisition et Production & Technologie.
Phase 3 : ajouter les fournisseurs un par un via un adaptateur standard.
Phase 4 : rotation/révocation, surveillance, quotas, alertes d'expiration et reprise.

## Critères d'acceptation
- Connexion et déconnexion depuis l'interface.
- Credentials jamais visibles dans le frontend ou les logs.
- Un agent non autorisé ne peut ni lister ni appeler les outils.
- Détection de l'expiration OAuth.
- Découverte dynamique et validation des schémas.
- Journalisation expurgée.
- Révocation bloquant immédiatement les appels.
- Tests CSRF/state, scopes insuffisants, isolation des comptes, injection de contenu distant et actions sensibles.

## Statut
Spécification de conception. Aucun serveur MCP fournisseur n'est considéré connecté tant que le flux OAuth réel et les tests d'intégration ne sont pas exécutés.
