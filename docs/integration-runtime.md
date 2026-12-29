# Runtime des outils d’intégration

Les fournisseurs API-key intégrés exposent actuellement les outils suivants :

| Fournisseur | Clé d’outil | Fonction |
| --- | --- | --- |
| OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, Grok (xAI) | `generate_text` | Génération de texte avec un identifiant de modèle fourni par l’appelant |
| Tavily, Brave Search | `web_search` | Recherche web limitée à cinq résultats |
| Firecrawl | `scrape_url` | Extraction Markdown d’une URL HTTPS publique |

## Conditions d’exécution

L’endpoint authentifié `POST /api/agents/:agentId/tools/:toolId/execute` exige cumulativement :

1. Un utilisateur Président ou administrateur technique actif.
2. Un agent dont le statut est `active`.
3. Un outil activé dans `integration_tools`.
4. Une autorisation fournisseur active dans `integration_permissions`.
5. Une délégation explicite de l’outil dans `integration_grants`.
6. Une connexion fournisseur au statut `connected`, avec un secret chiffré disponible.

Si la portée de l’autorisation fournisseur n’est pas vide, elle doit contenir la clé de l’outil ou `*`.

## Exemple de requête

```http
POST /api/agents/AGENT_UUID/tools/TOOL_UUID/execute
Authorization: Bearer <session-token>
Content-Type: application/json

{
  "input": {
    "model": "model-id-configured-for-the-account",
    "prompt": "Résume les tendances du marché."
  }
}
```

La réponse renvoie le fournisseur, la clé de l’outil, l’agent, le résultat normalisé et les données d’usage retournées par le fournisseur lorsqu’elles existent.

## Sécurité et limites

- Les clés API restent dans le coffre-fort AES-256-GCM et ne sont jamais renvoyées à l’agent.
- Les URL de fournisseurs sont fixes ; aucun endpoint fournisseur arbitraire n’est accepté.
- Les appels sont limités dans le temps et les réponses JSON à 1 Mo.
- Les prompts sont limités à 16 000 caractères et la sortie demandée à 2 048 tokens.
- Les recherches sont limitées à cinq résultats.
- Firecrawl refuse HTTP, les hôtes locaux et les adresses IPv4 privées/lien-local.
- L’audit enregistre l’identité de l’agent, le fournisseur, l’outil et le résultat, sans enregistrer le prompt, la réponse ni la clé.
- Les tests de connexion Tavily effectuent une recherche minimale et peuvent consommer un crédit.

## Activation de la base

Le fichier `migrations/008_builtin_integration_tools.sql` ajoute les fournisseurs et outils initiaux. La migration `020_deepseek_grok_providers.sql` ajoute DeepSeek et Grok (xAI) au catalogue. Elle doit être appliquée à la base cible avant utilisation. Les outils restent inutilisables tant que les autorisations et délégations n’ont pas été explicitement accordées.
