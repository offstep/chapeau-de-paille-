# Architecture institutionnelle

## Vue d'ensemble

```text
                         PRÉSIDENT
                             |
             +---------------+----------------+
             |                                |
         ÉTAT-MAJOR                    PREMIER MINISTRE
   (capacités et effectifs)                    |
             |                       +---------+---------+
             |                       |         |         |
             +---- agents déployés --+      MINISTÈRES   |
                                     |         |         |
                                  Gouverneurs / directions
                                     |
                                   Maires
                                     |
                              Chefs de quartier
                                     |
                                  Agents IA
```

L'État-major est rattaché à la Présidence et se situe au-dessus du Premier ministre dans la hiérarchie institutionnelle. Sa relation avec les ministères est transversale : il constitue les capacités humaines artificielles nécessaires et les met à disposition après validation.

## Deux chaînes complémentaires

### Chaîne de gouvernement
Président → Premier ministre → Ministres → Gouverneurs → Maires → Chefs de quartier → Agents.

Elle organise les objectifs, les décisions opérationnelles, la coordination et le compte rendu.

### Chaîne de constitution des forces
Besoin exprimé → État-major → évaluation → proposition à la Présidence → validation → création/configuration → tests → déploiement → suivi.

Elle garantit que les équipes sont adaptées aux besoins réels et que les recrutements ne se font pas de manière anarchique.

## Démarrage minimal

Les niveaux territoriaux (gouverneurs, maires, chefs de quartier) sont d'abord des niveaux logiques de délégation et de regroupement. Ils ne nécessitent pas chacun un agent séparé. Le système peut représenter ces responsabilités dans un même agent ou service logiciel jusqu'à ce que le volume d'activité justifie une séparation.

Le démarrage repose sur :
- un Premier ministre IA ;
- un noyau d'État-major ;
- trois portefeuilles ministériels ;
- des agents spécialistes mutualisés, activés à la demande.

## Règle de conception

Ne jamais créer un agent simplement pour remplir un organigramme. Créer une nouvelle instance seulement si une charge de travail, une compétence, une isolation de permission ou un besoin de contrôle le justifie.
