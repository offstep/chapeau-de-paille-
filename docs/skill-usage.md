# Suivi de consommation des skills

La bibliothèque de skills doit rester consultée à la demande. Les opérations de recherche locale (Neon) et de lecture d'un fichier `SKILL.md` ne consomment pas, à elles seules, de tokens LLM.

## Phases suivies

- `discovery` : recherche et sélection d'un skill.
- `loading` : récupération du contenu du skill.
- `execution` : appel du modèle avec les instructions du skill dans son contexte.

Chaque événement est associé à un agent, et facultativement à une mission, un identifiant/version de skill, un fournisseur et un modèle. Les tokens sont conservés séparément en entrée et sortie.

## Source des compteurs

- `provider` : nombre de tokens rapporté par le fournisseur.
- `estimated` : estimation fournie par un tokenizer ou un composant amont.
- `not_applicable` : opération locale sans appel LLM ; les tokens doivent rester nuls.
- `unknown` : le fournisseur n'a pas retourné de compteur exploitable.

Aucun token manquant n'est inventé. Le coût monétaire reste nul/non renseigné tant qu'un tarif fiable n'est pas fourni ; les coûts connus sont stockés séparément.

## API

### Enregistrer une opération locale (recherche ou chargement)

`POST /api/skill-usage` — rôle Président, Premier ministre ou État-major.

```json
{
  "agentId": "UUID_AGENT",
  "phase": "loading",
  "skillId": "security/api-hardening",
  "skillVersion": "1.2.0",
  "tokenCountSource": "not_applicable",
  "requestReference": "mission-123-skill-load-01"
}
```

Pour un événement local, ne pas transmettre `inputTokens` ni `outputTokens`.

### Associer automatiquement un appel LLM à un skill

Sur `POST /api/agents/:agentId/tools/:toolId/execute`, joindre au corps un contexte optionnel :

```json
{
  "input": { "model": "MODEL_ID", "prompt": "..." },
  "skillContext": {
    "phase": "execution",
    "skillId": "security/api-hardening",
    "skillVersion": "1.2.0",
    "missionId": "UUID_MISSION"
  }
}
```

Le backend récupère les compteurs du fournisseur (OpenAI, Anthropic, Gemini ou Mistral) et les associe à l'agent du chemin. Si le fournisseur ne rapporte pas de compteurs, l'événement est marqué `unknown`.

### Consulter les statistiques

`GET /api/skill-usage/overview` — Président, Premier ministre ou État-major.

Retourne le cumul depuis le début du mois, les totaux par agent, par skill et par phase, ainsi que les événements récents.

## Limites actuelles

Cette tranche fournit le schéma, la collecte et l'API de reporting. Elle ne connecte pas encore le dépôt externe Open Agent Skills au moteur de missions et ne crée pas encore de page visuelle dans le dashboard. Le futur moteur de recherche/chargement devra appeler `POST /api/skill-usage` pour tracer ses opérations locales ; les appels IA doivent transmettre `skillContext` pour une attribution automatique.
