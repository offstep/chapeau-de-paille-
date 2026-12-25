# Tâches

- [x] Rédiger les six procédures originales.
- [x] Enregistrer les six compétences dans registry.json.
- [x] Ajouter les scénarios déclaratifs.
- [x] Mettre à jour skills/README.md.
- [x] Effectuer une vérification structurelle distante : 16 skills, 44 scénarios, identifiants uniques, frontmatter, versions et sections obligatoires présents.
- [ ] Exécuter node skills/tests/validate-catalog.mjs dans un checkout réel.
- [ ] Revue manuelle approfondie des risques, permissions et cohérence avec la constitution.
- [ ] Exécuter les scénarios comportementaux contre un adaptateur de test.
- [ ] Obtenir l'approbation présidentielle avant toute activation.

## Résultat de vérification

La vérification structurelle distante a trouvé 16 skills, 44 scénarios, aucun identifiant de skill ou scénario dupliqué et aucune référence de scénario invalide. Les six nouveaux fichiers respectent les sections attendues par le validateur.

Cette vérification ne remplace pas l'exécution du script Node, ne prouve pas le comportement des procédures et ne constitue pas une intégration runtime.
