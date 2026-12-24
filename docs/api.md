# API serveur — v0.3

## Démarrage
Node.js 20+ :
```bash
npm install
npm start
``

Variables requises :
- `DATABASE_URL` : chaîne Neon pooled, conservée uniquement dans les secrets du backend.
- `AUTH_TOKENS_JSON` : registre JSON des jetons Bearer et des rôles.
- `PORT` (défaut 3000) et `HOST` (défaut 0.0.0.0).

Exemple de structure du registre (ne jamais utiliser ce jeton d'exemple en production) :
```json
[
  { "token": "un-secret-aleatoire-de-plus-de-32-caracteres", "role": "president", "actorId": "identifiant-president" },
  { "token": "un-autre-secret-aleatoire-de-plus-de-32-caracteres", "role": "premier_ministre", "actorId": "uuid-agent-pm" }
]
```

## Routes

| Méthode | Route | Autorisation | Effet |
|---|---|---|---|
| GET | `/health` | Publique | Santé du processus uniquement |
| GET | `/api/decisions` | Jeton valide | Liste des décisions en attente |
| POST | `/api/opportunities` | Président, Premier ministre, ministre | Évalue et soumet une proposition |
| POST | `/api/briefings/daily` | Président, Premier ministre | Génère et archive un briefing |
| POST | `/api/decisions/:id/approve` | Président uniquement | Approuve une décision avec justification |
| POST | `/api/decisions/:id/reject` | Président uniquement | Rejette une décision avec justification |

Les routes protégées exigent `Authorization: Bearer <token>`. Les rôles proviennent exclusivement du registre serveur ; les clients ne peuvent pas s'attribuer un rôle en envoyant un champ JSON.

## Exemple — soumettre une opportunité
```json
{
  "title": "Service B2B récurrent",
  "description": "Offre ciblant des entreprises avec facturation mensuelle.",
  "riskLevel": "medium",
  "ratings": {
    "marketDemand": 4,
    "monetization": 4,
    "recurringRevenue": 5,
    "marginPotential": 4,
    "acquisitionEase": 3,
    "capitalEfficiency": 4,
    "riskControl": 4,
    "strategicFit": 5
  }
}
```

## Limites et durcissement requis avant production
- Les jetons statiques sont une première authentification de service, pas un système complet de comptes et de sessions.
- Générer des secrets aléatoires longs, ne jamais les committer, et prévoir leur rotation.
- Déployer derrière HTTPS et configurer les secrets dans le fournisseur d'hébergement.
- Ajouter un rate limiter distribué, une journalisation structurée et des tests d'intégration.
- Associer les rôles opérationnels à des identifiants d'agents existants dans Neon ; l'identité du Président est distincte de la table des agents.
- La route `/health` confirme seulement que le processus répond ; elle ne garantit pas la disponibilité de Neon.


## Portefeuille central — routes v1

Toutes les routes financières exigent un jeton Bearer configuré côté serveur.

| Méthode | Route | Autorisation | Résultat |
|---|---|---|---|
| GET | `/api/wallet` | Président, Premier ministre, État-major | Soldes, demandes, transactions et moyens de paiement |
| POST | `/api/wallet/requests` | Tout rôle authentifié | Dépose une demande en attente |
| POST | `/api/wallet/requests/:id/approve` | Président | Approuve avec justification |
| POST | `/api/wallet/requests/:id/reject` | Président | Rejette avec justification |
| POST | `/api/wallet/requests/:id/execute` | Président | Comptabilise après confirmation réelle et référence externe |

Exemple de demande :

```json
{ "requestType": "expense", "amount": "5.00", "currency": "USD", "reason": "Achat de crédits API pour une mission" }
```

Types acceptés : `deposit`, `expense`, `payment`, `refund`. Devises initiales : `EUR`, `USD`, `XOF`. Les montants sont transmis sous forme de chaînes décimales afin d'éviter les imprécisions flottantes.

Une demande approuvée n'est pas encore une dépense comptabilisée. L'exécution exige une référence d'opération réelle et une confirmation présidentielle. Les mouvements débiteurs sont refusés si le solde comptabilisé est insuffisant. Le Président ne peut pas approuver sa propre demande. Les transitions sont journalisées dans `audit_events`.

Les erreurs de validation utilisent un statut HTTP 400, les refus d'autorisation 403 et les conflits d'état ou de solde 409. Les erreurs internes restent génériques côté client.

## Validation de l'étape

La suite `npm test` couvre les règles du portefeuille, les permissions, l'authentification Bearer, les réponses HTTP et le refus des payloads invalides. `npm run check` vérifie la syntaxe des modules applicatifs.

Le portefeuille reste un registre interne : aucune carte n'est émise, aucun paiement externe n'est lancé et aucun solde n'est crédité sans comptabilisation explicite. L'interface graphique, l'authentification individuelle complète et l'intégration d'un prestataire financier sont hors du périmètre de cette première tranche.


## Tableau de bord financier et analytique

| Méthode | Route | Autorisation | Résultat |
|---|---|---|---|
| GET | `/api/finance/overview` | Président, Premier ministre, État-major | Soldes, coûts IA, revenus confirmés et dépenses opérationnelles |
| POST | `/api/ai-usage` | Président, Premier ministre, État-major | Enregistre une consommation IA réelle, avec référence unique |
| POST | `/api/revenues` | Président, Premier ministre, ministre | Enregistre un revenu en attente de confirmation |
| POST | `/api/revenues/:id/confirm` | Président | Confirme un encaissement avec référence externe |

Exemple de consommation IA :

```json
{ "provider": "openai", "model": "modèle-utilisé", "inputTokens": 1200, "outputTokens": 350, "costAmount": "0.004200", "currency": "USD", "requestReference": "appel-unique-001", "agentId": "agent-01", "missionId": "mission-01" }
```

Les coûts IA doivent être transmis par l'orchestrateur à partir des données de facturation/usage du fournisseur. Aucun coût n'est inventé. Les références sont uniques afin d'éviter le double comptage. Les revenus ne sont intégrés au total encaissé qu'après confirmation présidentielle avec une référence de paiement. Le bénéfice net est présenté par devise : revenus confirmés moins dépenses opérationnelles comptabilisées et coûts IA enregistrés. Les transactions explicitement catégorisées `ai_usage` sont exclues des dépenses opérationnelles pour éviter le double comptage.


## Suivi des skills et tokens

| Méthode | Route | Autorisation | Résultat |
|---|---|---|---|
| POST | `/api/skill-usage` | Président, Premier ministre, État-major | Enregistre recherche, chargement ou usage d'un skill |
| GET | `/api/skill-usage/overview` | Président, Premier ministre, État-major | Totaux mensuels par agent, skill et phase |

Les appels `generate_text` peuvent joindre un objet `skillContext` au corps de `/api/agents/:agentId/tools/:toolId/execute` (`phase`, `skillId`, `skillVersion`, `missionId`). Les tokens retournés par le fournisseur sont alors automatiquement associés à l'agent du chemin. Les opérations locales de recherche et de lecture ne doivent pas déclarer de tokens : elles utilisent `tokenCountSource: "not_applicable"` et des compteurs nuls. Voir [docs/skill-usage.md](./skill-usage.md) pour les formats détaillés.
