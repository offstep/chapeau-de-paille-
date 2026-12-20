# AI Usage Governor

## Objectif
Les agents utilisent une connexion OpenAI centrale sans demander à l'état-major une validation IA à chaque appel. Les quotas sont vérifiés par du code déterministe ; cette vérification ne consomme aucun token OpenAI.

## Flux
1. Le runtime authentifie l'agent ; l'identité ne vient jamais du prompt.
2. Il charge depuis Neon les modèles autorisés, plafonds et compteurs.
3. Il estime les tokens d'entrée et réserve une marge pour la sortie maximale.
4. Le gouverneur vérifie les plafonds global et individuel sans appel modèle.
5. Si autorisé, le backend appelle OpenAI avec la clé conservée côté serveur.
6. Il récupère l'usage réel retourné par OpenAI.
7. Il enregistre l'événement et met à jour les compteurs Neon atomiquement.

## Tarification et unités
Les coûts sont représentés en micro-USD (1 USD = 1 000 000 micro-USD). Les tarifs sont injectés par configuration versionnée et doivent être vérifiés sur la grille officielle OpenAI avant activation. L'usage renvoyé par OpenAI est la source de vérité pour la facturation ; l'estimation ne sert qu'à autoriser l'appel.

## Sécurité et limites
- Aucun agent ne reçoit la clé API.
- Un agent ne peut pas modifier son quota, ses modèles autorisés ou ses compteurs.
- Contrôle avant chaque appel, plafonds globaux et individuels, coupe-circuit.
- Mise à jour atomique des compteurs pour éviter les dépassements simultanés.
- Ce module ne fait pas encore l'appel OpenAI et ne persiste pas les données lui-même ; le branchement Neon et la route HTTP restent à réaliser.
- Les tarifs et identifiants de modèles évoluent ; aucune valeur de test n'est une tarification permanente.
