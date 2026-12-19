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
Toutes les routes utilisent un jeton Bearer serveur :
- \`GET /api/wallet\` — vue d'ensemble réservée au Président, Premier ministre et État-major.
- \`POST /api/wallet/requests\` — soumettre une demande (tous les rôles authentifiés).
- \`POST /api/wallet/requests/:id/approve\` ou \`/reject\` — revue réservée au Président, justification obligatoire.
- \`POST /api/wallet/requests/:id/execute\` — comptabiliser un mouvement après confirmation réelle, réservé au Président et référence externe obligatoire.

Exemple de demande :
\`\`\`json
{ "requestType": "expense", "amount": "5.00", "currency": "USD", "reason": "Achat de crédits API pour une mission" }
\`\`\`

Une demande approuvée n'est pas encore une dépense comptabilisée. L'exécution exige une référence d'opération réelle et une confirmation présidentielle. Les mouvements débiteurs sont refusés si le solde comptabilisé est insuffisant. Le Président ne peut pas approuver sa propre demande. Toutes les transitions sont journalisées dans \`audit_events\`.
