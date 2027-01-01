# Plan — Compositeur de mission simplifié

## Périmètre
Dashboard uniquement : remplacer la vue informative actuelle par un formulaire de lancement minimal et l'historique des missions.

## Fichiers
- `dashboard-integration/overrides/src/pages/Missions.tsx`
- `dashboard-integration/overrides/src/pages/Missions.test.tsx`
- `specs/027-simple-mission-composer/*`
- `agents/WORK_REGISTRY.md`

## Implémentation
- Réutiliser `api.missions.list()`, `api.workspace.createMission()` et `api.workspace.routeMission()`.
- Générer le titre depuis la première phrase de l'objectif.
- Ne pas envoyer de compétences requises arbitraires.
- Conserver un message distinct si la mission a été créée mais que le routage a échoué ou n'a trouvé aucun agent actif.

## Risques et limites
Le worker existant ne permet pas encore un choix fournisseur/modèle par mission : il lit une configuration globale, prend en charge OpenAI uniquement et exige une identité runtime et un budget agent actifs. Le nouvel écran ne doit donc pas présenter un choix de modèle fictif ni promettre l'exécution IA. Le routage peut légitimement retourner une mission bloquée si aucun agent actif n'est éligible.

## Vérification
- Tests UI statiques et typecheck/build du dashboard via CI.
- Aucun appel IA réel ni test facturable.
- Aucun changement backend ou de production.
