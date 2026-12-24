# 013 — Première mission : conversation directe avec un modèle IA

## Statut
Direction produit approuvée. Première livraison limitée au mode conversation directe.

## Objectif
Depuis Missions, le Président écrit une question, choisit un fournisseur connecté et un modèle réellement disponible, puis échange directement avec ce modèle. La conversation est persistante et peut être rouverte.

## Périmètre V1
- Aucun pôle, agent, profil ECC, Premier ministre ou directeur n'est mobilisé.
- Aucun outil externe n'est exécuté et aucun grant d'agent n'est requis.
- Le Président choisit explicitement le fournisseur et le modèle pour chaque nouvelle conversation.
- L'appel passe par l'adaptateur du fournisseur et le secret chiffré côté serveur.
- Aucun basculement silencieux vers un autre fournisseur ou modèle.
- L'interface affiche fournisseur, modèle, état réel et réponse.
- Les conversations et messages sont conservés côté serveur.
- Les erreurs et limites sont affichées sans faux succès.

## Exigences
- FR-001 : action « Nouvelle conversation », sélection fournisseur/modèle et champ de message.
- FR-002 : seuls les fournisseurs dont la connexion est connected et le test réussi sont proposés.
- FR-003 : les modèles viennent du catalogue API du fournisseur ou d'une allowlist serveur vérifiée.
- FR-004 : l'identifiant API exact est utilisé; le libellé visible peut être distinct.
- FR-005 : le serveur vérifie Président actif, connexion, secret, fournisseur, modèle, taille, tokens, durée et budget avant l'appel.
- FR-006 : aucun secret ou secret_ref n'est transmis au navigateur.
- FR-007 : clé d'idempotence pour éviter les doubles envois.
- FR-008 : messages, réponses, fournisseur, modèle, statut, horodatage et usage sont persistés.
- FR-009 : aucun progrès simulé et aucune réponse fictive.
- FR-010 : plafond de durée, tokens de sortie et taille de réponse.
- FR-011 : coût enregistré uniquement si usage et tarification sont vérifiables.
- FR-012 : pas d'outils, recherche web, agents ou actions autonomes dans cette V1.
- FR-013 : l'orchestration pôles/Premier ministre/agents/ECC sera un mode distinct ultérieur.
- FR-014 : aucun appel réel facturable, migration de production, activation ou déploiement sans autorisation explicite distincte.

## Acceptation
- AC-001 : conversation possible sans pôle ni agent.
- AC-002 : aucun sélecteur de pôle, agent ou ECC dans ce mode.
- AC-003 : fournisseurs non connectés/non testés exclus.
- AC-004 : modèles vérifiés côté serveur.
- AC-005 : fournisseur et modèle choisis utilisés sans fallback.
- AC-006 : secrets exclusivement côté serveur.
- AC-007 : conversations persistantes et rouvrables.
- AC-008 : tests mockés pour erreurs, limites, budget et idempotence.
- AC-009 : aucun appel réel facturable en CI.

## Hors périmètre
Orchestration, pôles, Premier ministre, agents, profils ECC, outils externes et actions autonomes.