# Plan — Conversation directe avec un modèle IA

## Décision de périmètre
Première livraison : Président → fournisseur/modèle, en direct. Le flux orchestré (pôles, Premier ministre, agents, ECC) reste séparé et reporté.

## État technique
- Adaptateurs OpenAI, Anthropic, Gemini et Mistral : découverte des modèles via les API officielles, sans exposer de secret.
- Adaptateur Anthropic : appels `/v1/messages`; modèle choisi par son identifiant API exact.
- Coffre-fort AES-256-GCM existant : déchiffrement uniquement côté serveur.
- Migration 016 : conversations et messages persistants, clés d'idempotence et suivi des coûts.
- Routes ajoutées : `GET /api/direct-ai/catalog`, `GET /api/direct-conversations`, `POST /api/direct-conversations`, `GET /api/direct-conversations/:id/messages`, `POST /api/direct-conversations/:id/messages`.
- Accès réservé au Président actif; aucune route d'agent, permission ou grant n'est réutilisé.
- Envoi plafonné à 16 000 caractères d'entrée et 2 048 tokens de sortie.
- Plafond mensuel et prix par modèle obligatoirement configurés côté serveur. Si les tarifs exacts manquent, l'appel est bloqué avant le fournisseur.
- Idempotence persistante; les appels dont l'issue réseau est incertaine conservent leur estimation dans le plafond pour éviter une double dépense.
- Coûts réels ou estimés enregistrés dans les messages et dans `ai_usage_events`, visibles dans l'analytique financière.

## Interface
- Page Missions remplacée par une conversation directe.
- Choix explicite de connexion et modèle provenant du catalogue fournisseur.
- Historique persistant, réouverture, envoi et états d'erreur.
- Aucun sélecteur de pôle, agent ou profil ECC.
- Aucun appel réel effectué par la CI.

## Vérifications restantes
- Terminer la CI backend et dashboard sur le dernier commit.
- Compléter les tests d'intégration mockés sur idempotence, refus de modèle, budget, timeout et erreurs fournisseur.
- Compléter les tests UI responsive/accessibilité.
- Faire une revue finale de sécurité.
- Demander une autorisation distincte avant migration de production, déploiement/activation et premier appel réel facturable.

## Configuration serveur nécessaire avant usage
- `DIRECT_AI_MONTHLY_BUDGET_MICRO_USD` : plafond mensuel en micro-USD.
- `DIRECT_AI_MODEL_PRICING_JSON` : tarifs vérifiés par identifiant exact `provider:model`, en micro-USD par million de tokens.
- Ces paramètres ne sont jamais envoyés au navigateur. Les valeurs doivent être vérifiées auprès du fournisseur et ne sont pas inventées dans le dépôt.
