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
Les missions peuvent sélectionner une connexion fournisseur active et testée. Le worker revalide la connexion et le modèle avant chaque appel, chiffre les secrets dans le coffre-fort, réserve le budget global/per-agent et rapproche les coûts avec la tarification serveur. Les appels ambigus restent bloqués sans rediffusion automatique. Les modèles non autorisés dans le budget de l'agent sont refusés. Les connexions personnalisées conservent leur contrôle de débit et leur validation SSRF.

## Vérification
- Tests UI statiques et typecheck/build du dashboard via CI.
- Aucun appel IA réel ni test facturable.
- Aucun changement backend ou de production.
