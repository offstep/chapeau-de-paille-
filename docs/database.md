# Base de données — Neon PostgreSQL

## Projet
- Fournisseur : Neon
- Projet : `chapeau-de-paille`
- Région : `aws-eu-west-2` (Londres)
- PostgreSQL : 17
- Base : `chapeau_de_paille`
- Branche principale : `main`
- Project ID : `solitary-frog-50800582`

## Rôle
Neon conserve l'état opérationnel durable : unités, agents, opportunités, décisions, missions, demandes de renfort, mouvements budgétaires, rapports et journal d'audit. GitHub conserve le code et les migrations.

## Tables initiales
| Table | Usage |
|---|---|
| `organizational_units` | Hiérarchie institutionnelle |
| `agents` | Inventaire et capacités des agents |
| `opportunities` | Opportunités et évaluations |
| `decisions` | File de décisions et validations |
| `missions` | Missions et exécution |
| `staffing_requests` | Demandes de renfort via l'État-major |
| `budget_ledger` | Allocations, dépenses et revenus |
| `reports` | Bilans quotidiens, hebdomadaires et stratégiques |
| `audit_events` | Traçabilité des actions |
| `system_settings` | Paramètres de gouvernance |
| `agent_work_notes` | Carnet de travail append-only des agents, par mission |
| `integration_connections` | Métadonnées de connexions MCP, sans secrets |
| `tool_invocations` | Journal des appels outils, autorisations et résultats |
| `ai_usage_events` | Journal des tokens et coûts facturés par fournisseur/modèle/agent |
| `ai_usage_global_budget` | Plafond et consommation mensuels globaux OpenAI |
| `ai_usage_agent_budgets` | Quotas et modèles autorisés par agent |
| `ai_usage_reservations` | Réservations avant appel, règlement ou libération après appel |

## Configuration applicative
Créer une variable d'environnement `DATABASE_URL` avec la chaîne de connexion Neon (mode pooled recommandé pour l'application). Ne jamais committer cette valeur, ni la placer dans le frontend ou dans un fichier versionné.

Fichier d'exemple : `.env.example`.

## Migration
Les migrations sont `migrations/001_initial_schema.sql`, `migrations/002_agent_journal_and_integrations.sql`, puis `migrations/003_ai_usage_accounting.sql`. La migration 003 réutilise ou crée le journal `ai_usage_events`, ajoute les budgets globaux et par agent, ainsi que les réservations atomiques avant appel OpenAI. Elle ne stocke aucune clé API. La migration 003 a été testée sur une branche Neon isolée `ai-usage-governor-validation`; elle n'a pas été appliquée à la branche principale.

## Sécurité et règles de gouvernance
- Le backend seul accède à Neon ; aucune connexion directe depuis le navigateur.
- Les permissions applicatives restent contrôlées par le moteur de politiques déterministe.
- Une proposition IA n'est jamais une décision approuvée.
- Les décisions réservées au Président doivent être validées explicitement avant exécution.
- Chaque changement d'état important doit produire un événement d'audit.
- Les identifiants et secrets de connexion sont fournis par variables d'environnement et gérés dans les secrets du fournisseur d'hébergement.
