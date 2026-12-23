# Intégration du tableau de bord

Le dépôt conserve l'archive du front d'origine. Les fichiers de ce dossier sont appliqués à l'archive par deploy-dashboard.sh avant installation et compilation.

Variables de build Vercel (configuration publique) :
- CDP_API_URL=https://chapeau-de-paille.vercel.app
- CDP_NEON_AUTH_URL=<URL publique Neon Auth de la branche principale>

Le front utilise @neon/auth et son BetterAuthReactAdapter. Le SDK fournit le JWT à l'API via Authorization: Bearer. Aucun secret de base de données ou clé JWKS n'est exposé au navigateur.

Le périmètre actif utilise uniquement les routes existantes : /api/me, /api/decisions et /api/finance/overview. Les sections sans route backend restent signalées comme non reliées ; elles ne doivent pas afficher de données de démonstration en production.
