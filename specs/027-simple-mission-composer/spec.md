# 027 — Compositeur de mission simplifié

## Objectif
Permettre au Président de lancer le routage d'une mission en décrivant simplement son objectif, sans devoir configurer manuellement les compétences, le pôle, le projet ou l'agent.

## Parcours
1. Le Président saisit un seul objectif.
2. Le titre est généré à partir de la première phrase.
3. La mission est enregistrée avec une priorité normale et sans liste de compétences imposée.
4. Le routage existant sélectionne un pôle et des agents actifs selon les règles du backend.
5. L'interface affiche le résultat réel du routage et distingue une mission routée, bloquée ou enregistrée sans routage.

## Contraintes
- Réutiliser les routes authentifiées existantes de création et de routage.
- Ne pas demander au Président de saisir des compétences déjà attachées aux agents.
- Ne pas simuler l'exécution IA ou annoncer un résultat avant le retour du worker.
- Proposer les connexions fournisseurs actives et testées, avec leurs modèles dont la tarification serveur est configurée.
- Enregistrer la connexion, le fournisseur et le modèle sélectionnés sur la mission; le worker réutilise ce choix.
- Les modèles autorisés doivent être qualifiés par fournisseur dans le budget agent (provider:model), sauf compatibilité historique OpenAI.
- Aucun secret, changement de configuration, appel fournisseur, migration, activation d'agent, merge ou déploiement.

## Acceptation
- AC-001 : un seul champ objectif et un bouton « Lancer la mission ».
- AC-002 : aucune compétence, aucun pôle, aucun projet ni modèle requis.
- AC-003 : création puis routage explicite via les routes backend existantes.
- AC-004 : les échecs de routage ne sont pas présentés comme des lancements réussis.
- AC-005 : historique et statuts reflètent les données backend.
