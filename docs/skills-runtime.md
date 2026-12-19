# Runtime des skills

## État actuel

Les procédures Markdown sont chargées comme données et ne sont jamais exécutées comme du code.
Les adaptateurs déterministes se trouvent dans `src/skills/adapters.mjs`.

| Skill | Adaptateur | Comportement |
|---|---|---|
| `opportunity-assessment` | `runOpportunityAssessment` | Réutilise le barème du domaine et retourne une recommandation. |
| `risk-assessment` | `assessRisks` | Calcule la criticité et bloque la recommandation si un risque est critique. |
| `resource-allocation` | `proposeResourceAllocation` | Simule les capacités et le budget sans réserver de ressource. |
| `decision-governance` | `evaluateGovernanceRequest` | Réutilise la matrice de permissions sans créer de délégation. |

## Contrat de sécurité

- Les adaptateurs sont des fonctions pures : aucune écriture en base, aucun appel réseau et aucune action externe.
- Les résultats d'allocation portent le statut `proposed`, jamais `executed`.
- Un résultat favorable ne vaut pas autorisation présidentielle.
- Une mission sans mandat, une capacité insuffisante ou un plafond budgétaire dépassé est bloqué.
- Une analyse comportant un risque critique bloque la recommandation de lancement.
- L'exécution d'un skill reste désactivée tant que les scénarios ne sont pas passés, que le Président n'a pas approuvé son activation et qu'un adaptateur explicite n'a pas été raccordé au flux applicatif.

## Vérification

```bash
npm test
npm run check
node skills/tests/validate-catalog.mjs
```

Le statut `scenario_tested` ne doit être attribué qu'après exécution réussie des tests dans un environnement Node.js pris en charge.
