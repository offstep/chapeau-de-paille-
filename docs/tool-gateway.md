# Tool Gateway — contrat de sécurité initial

La passerelle contrôle les demandes ; elle n'est pas un moteur d'exécution autonome.

## Contrôles
1. Identité d'acteur obligatoire.
2. Connecteur connu et opération inscrite dans sa liste blanche.
3. Connecteur en statut `available` ou `configured` ; `planned` et `disabled` sont bloqués.
4. Arguments JSON simples, profondeur limitée, taille maximale de 32 Kio ; secrets refusés.
5. Délégation explicite liée à l'acteur, au connecteur et à l'opération.
6. Pour une action sensible, décision présidentielle approuvée et liée à la demande.

## Séparation autorisation / exécution
`evaluateToolRequest` ne contacte aucun fournisseur et retourne `NOT_EXECUTED`. `createToolGateway` n'appelle un adaptateur que si l'évaluation est positive. Aucun adaptateur fournisseur n'est branché actuellement.

Tous les connecteurs étant encore `planned`, aucune demande ne peut être dispatchée. Le statut, les grants et les décisions devront être chargés par le runtime de gouvernance, jamais déclarés par l'agent demandeur.

## Limites de cette tranche
- Pas encore de route HTTP.
- Chargement et vérification des grants/décisions depuis Neon à intégrer.
- Journal d'audit persistant et adaptateurs MCP fournisseurs à construire.
- Aucune connexion externe activée.
