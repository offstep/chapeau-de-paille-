# Spec Kit — analyse de cohérence

Date : 2026-12-21

## Résultat

La spécification, le plan, les tâches, les migrations et les points d'entrée du code décrivent la même brique : gateway multi-fournisseurs, budgets gouvernés, routage par mission, laboratoire d'évaluation, décisions et attribution financière.

## Matrice de couverture

| Domaine | Couverture prévue | État de l'implémentation |
|---|---|---|
| Fournisseurs | OpenAI, Anthropic, xAI; secrets serveur | Adaptateurs et registre serveur ajoutés; secrets réels absents |
| Usage | Réservation, tokens, coût réel, latence, erreurs | Runtime provider-aware et journal des tentatives ajoutés |
| Budgets | Global, agent, fournisseur, modèle, agent × modèle | Migrations et routes ajoutées; désactivés par défaut |
| Routage | Fixe, coût, qualité, valeur, équilibré | Politiques par catégorie et sélection selon données récentes |
| Failover | Facultatif, présidentiel, sans timeout ambigu | Garde-fous dans le runtime; désactivé par défaut |
| Évaluation | Qualité, achèvement, fiabilité, autonomie, interventions, preuve | Service de validation, stockage et segmentation |
| Décisions | Proposition, risque, approbation, exécution, résultat | Trace agent/Présidence et suivi présidentiel |
| Rentabilité | Revenus confirmés, dépenses liées à la mission, coût IA réel | Calcul USD, marge, ROI, part non attribuée |
| Devises | Pas de conversion inventée | EUR/XOF affichés séparément; bénéfice/ROI non calculables sans FX vérifié |
| Tableau de bord | Périodes, filtres, comparaison, tendances | Interface présidentielle intégrée à la Cité 3D |

## Risques et prérequis avant production

1. **Migrations SQL** : 008 à 011 ont été appliquées avec succès sur la branche Neon isolée `ai-usage-governor-validation` le 2026-12-22 (45 instructions SQL dans une transaction). Les tables, fonctions de réservation/règlement/libération et valeurs par défaut désactivées ont été vérifiées. Un test du trigger a accepté une attribution directe de 60 %, puis rejeté une seconde allocation dépassant 100 % ; les lignes de test ont été supprimées. Les scénarios de réservation multi-niveaux et de rollover restent à tester. Aucune migration n'a été appliquée à la branche Neon de production.
2. **Secrets absents** : aucun fournisseur ne peut être activé avant configuration sécurisée de ses secrets dans l'hébergement.
3. **Tarifs non préremplis** : la Présidence doit saisir les identifiants et tarifs exacts des modèles à partir des grilles fournisseurs à jour; aucun prix ou modèle n'est inventé.
4. **Données économiques** : les dépenses directes doivent être créées avec missionId pour être imputées à une mission. Les anciennes transactions sans mission restent non attribuées.
5. **Attribution** : le bénéfice est une allocation documentée du résultat d'une mission, pas une preuve que le modèle a généré seul le revenu.
6. **Budget agent×modèle ajouté pendant un appel** : migration 009 mémorise sur chaque réservation si ce ledger optionnel a effectivement été débité. Le règlement/libération ne touche ce ledger que si le flag de réservation le confirme. Le scénario concurrent et la version amendée de la migration 009 restent à vérifier sur Neon.
6. **Évaluations** : les scores restent inconnus tant qu'une évaluation et sa preuve ne sont pas saisies; aucun score automatique par défaut.
7. **Compatibilité** : un ancien appel qui envoie seulement model reste routé vers OpenAI; un appel sans modèle doit fournir une catégorie disposant d'une politique active.
8. **Déploiement** : la PR est empilée sur la branche d'identités techniques; elle ne doit être intégrée qu'après ses dépendances.

## Vérifications à terminer

- [x] CI backend et tests après le dernier commit : syntaxe, build dashboard et 80 tests réussis (GitHub Actions run 50923045704).
- [x] Build de la Cité 3D : build du dashboard réussi dans le CI backend et workflow de build 3D réussi.
- [x] Application et vérification de structure des migrations 008–011 sur une branche Neon isolée ; test du trigger d'attribution >100 % réussi.
- [ ] Tests complets des réservations multi-niveaux, du règlement, de la libération et du rollover mensuel sur données de test.
- [x] Tests des adaptateurs et du runtime avec HTTP mocké; aucun appel fournisseur facturable.
- [ ] Revue des transitions de décision, du plafond d'attribution et de la réconciliation des réservations.

## Vérification Neon (22 décembre 2026)

Sur `ai-usage-governor-validation` (`br-square-poetry-bjobw9vb`), contrôles en lecture seule :
- fournisseurs OpenAI, Anthropic et xAI désactivés ; aucun modèle catalogué ni politique de routage active ;
- fonctions de réservation, règlement, libération et trigger d'attribution présentes ;
- trois réservations de test existantes : deux réglées, une libérée, zéro ouverte ; deux événements d'usage conservés comme traces de test ;
- aucune évaluation, décision, attribution ou tentative fournisseur enregistrée.

Aucun fournisseur réel n'a été appelé et aucun secret n'a été configuré. Le jeu de données résiduel est du test et ne constitue pas une mesure de performance.

## Décision

La conception et les contrôles structurels sont suffisamment cohérents pour revue de code. Le déploiement reste bloqué jusqu'à la fin du test de réservation multi-niveaux, la configuration des secrets et l'activation explicite par la Présidence.
