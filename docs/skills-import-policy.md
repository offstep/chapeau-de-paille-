# Politique d'import des compétences externes

## Objectif

Chapeau de Paille consomme une sélection versionnée de compétences depuis `offstep/open-assistant-skills`. La bibliothèque centrale est la source de référence ; Chapeau conserve un instantané local et explicite des compétences qu'il choisit d'utiliser.

## Règle de blocage

Aucune compétence ne peut être importée comme compétence utilisable si son statut source n'est pas `accepted`. Les statuts `proposed`, `reviewed` et `tested` ne suffisent pas. Une compétence rejetée ou dépréciée est refusée.

Au 19 décembre 2026, les six compétences Commerce de la bibliothèque centrale sont au statut `reviewed`. Elles ne sont donc pas importées ni activées par ce changement.

## Contrat d'import

Chaque import futur doit enregistrer et vérifier :

- identifiant et version sémantique ;
- dépôt source, chemin et commit SHA exact ;
- statut source `accepted` au commit vérifié ;
- empreinte SHA-256 du fichier `SKILL.md` ;
- licence et attribution applicables, avec copie des notices requises ;
- date d'import et identité du mainteneur qui a déclenché l'import ;
- résultat des contrôles structurels et scénarios acceptés.

L'import doit refuser les chemins absolus, traversées `..`, liens symboliques non maîtrisés, identifiants dupliqués, versions incohérentes, fichiers manquants et remplacements implicites. Toute mise à jour est une opération versionnée et auditable.

## Séparation des responsabilités

1. **Bibliothèque centrale** : rédige, versionne, documente la provenance et teste les compétences.
2. **Mainteneur Chapeau** : sélectionne explicitement une version acceptée et déclenche l'import.
3. **Registre Chapeau** : conserve l'instantané local et son état de validation propre.
4. **Adaptateur d'exécution** : transforme une procédure en fonctions applicatives déterministes et testées, si une automatisation est réellement nécessaire.
5. **Présidence** : valide toute activation selon la politique d'activation existante.

Une compétence importée n'est pas un agent, un outil, une permission ou une délégation. Le contenu Markdown est une donnée/instruction documentaire : il ne doit jamais être exécuté comme code ni pouvoir modifier la matrice d'autorisation.

## Intégration dans un agent

Un agent peut référencer plusieurs identifiants de compétences, mais cela ne lui donne que des procédures de travail. Les outils disponibles restent ceux explicitement exposés par le runtime. Les opérations d'achat, paiement, publication, envoi, modification de stock, suppression, engagement contractuel ou déploiement restent bloquées sans autorisation séparée.

Le premier agent Commerce devra rester un seul rôle opérationnel léger, sans créer un agent distinct pour chaque compétence. Il préparera analyses, comparatifs, propositions et brouillons ; il ne passera pas de commandes et ne publiera pas de campagnes.

## Conditions avant implémentation de l'import automatisé

- Les six compétences Commerce passent les contrôles structurels et les scénarios comportementaux.
- Leur statut est explicitement promu à `accepted` dans la bibliothèque centrale par une décision humaine.
- Un importeur local, sans téléchargement réseau implicite, est couvert par des tests de sécurité et d'intégrité.
- Le registre Chapeau et les adaptateurs sont testés ; aucune activation automatique n'est ajoutée.


## Implémentation initiale

`src/skills/importer.mjs` expose `prepareExternalSkillImport`. Cette fonction valide un instantané fourni par l'appelant (dépôt, commit SHA, chemin, statut, identifiant, version, Markdown et licence), calcule son empreinte SHA-256 et prépare un plan local. Elle n'effectue aucun accès réseau, aucune écriture, aucune activation et aucune exécution du Markdown.

Le validateur n'affirme pas avoir vérifié lui-même le registre distant : l'appelant doit d'abord récupérer et contrôler le statut `accepted` au commit épinglé. La sortie est toujours `pending_presidential_approval`, avec `activation: NOT_ACTIVATED`. Les tests sont dans `test/skills-importer.test.mjs`.


## Vérification locale initiale

Les sept tests unitaires de `test/skills-importer.test.mjs` ont été exécutés dans un environnement Node.js isolé et passent (7/7). Ils couvrent l'import accepté, les statuts non acceptés, les chemins traversants, les doublons, les licences absentes/non prises en charge, les métadonnées divergentes et les commits non épinglés.

Le workflow GitHub Actions complet du dépôt reste en échec sur la branche avant et après l'ajout de l'importeur. Les logs de job n'ont pas été récupérables pendant cette session ; le résultat ne permet donc pas d'attribuer cet échec au nouvel importeur. Le contrôle complet du dépôt doit être réparé et relancé avant de considérer l'intégration validée.
