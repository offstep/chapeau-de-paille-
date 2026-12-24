# Plan — Conversation directe avec un modèle IA

## Décision de périmètre
Première livraison : Président → fournisseur/modèle, en direct. Le flux orchestré est reporté.

## État technique vérifié
- Les adaptateurs savent exécuter generate_text pour OpenAI, Anthropic, Google Gemini et Mistral.
- L'adaptateur Anthropic appelle /v1/messages avec x-api-key et anthropic-version.
- Le coffre-fort chiffre/déchiffre les clés côté serveur via INTEGRATION_VAULT_KEY.
- La route de test d'intégration confirme une connexion et enregistre son statut connected.
- La route d'exécution d'outil existante est conçue pour les agents et exige permissions/grants; elle ne sera pas réutilisée.
- Il n'existe pas encore de route conversation directe, de catalogue de modèles vérifié ni de stockage dédié des conversations dans le périmètre audité.
- Le moteur ECC de PR #34 n'est pas nécessaire à cette V1.

## Architecture
1. Catalogue serveur des connexions connected et des modèles disponibles, sans secret.
2. Page Missions dédiée aux conversations, création, historique et composer.
3. Endpoint d'envoi réservé au Président actif : connection ID, modèle API exact, message et idempotency key.
4. Contrôles serveur : connexion testée, secret en mémoire serveur, modèle allowlisté, plafonds, budget.
5. Appel à l'adaptateur du fournisseur choisi, sans substitution automatique.
6. Persistance des conversations/messages, statuts, modèle, usage, erreurs et horodatages.
7. Coût enregistré uniquement si usage et tarification sont fiables; sinon affiché comme indisponible.
8. Interface avec états réels, réponse, erreurs et réouverture de conversation.

## Séquence
- Phase A : valider le contrat direct-only.
- Phase B : définir migration et contrats API.
- Phase C : découverte vérifiée des modèles et exécution directe sécurisée.
- Phase D : tests backend avec fournisseurs simulés, idempotence, secrets, budget et erreurs.
- Phase E : interface conversation et tests.
- Phase F : CI complète et revue sécurité.
- Phase G : demander une autorisation distincte avant migration, déploiement, activation ou premier appel réel facturable.

## Contraintes
Ne pas réutiliser l'endpoint agent. Ne jamais transmettre de clé au navigateur. Ne jamais inventer l'identifiant d'un modèle Opus : interroger le catalogue Anthropic lié à la connexion. Aucun fallback silencieux. Aucun appel réel en CI. Pas de déploiement ni d'appel facturable sans consentement explicite.