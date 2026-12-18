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

## Configuration applicative
Créer une variable d'environnement `DATABASE_URL` avec la chaîne de connexion Neon (mode pooled recommandé pour l'application). Ne jamais committer cette valeur, ni la placer dans le frontend ou dans un fichier versionné.

Fichier d'exemple : `.env.example`.

## Migration
La migration initiale est `migrations/001_initial_schema.sql`. Elle a été exécutée sur la base Neon lors de la création du projet. Elle est réexécutable grâce à `IF NOT EXISTS` et `ON CONFLICT DO NOTHING`.

## Sécurité et règles de gouvernance
- Le backend seul accède à Neon ; aucune connexion directe depuis le navigateur.
- Les permissions applicatives restent contrôlées par le moteur de politiques déterministe.
- Une proposition IA n'est jamais une décision approuvée.
- Les décisions réservées au Président doivent être validées explicitement avant exécution.
- Chaque changement d'état important doit produire un événement d'audit.
- Les identifiants et secrets de connexion sont fournis par variables d'environnement et gérés dans les secrets du fournisseur d'hébergement.
