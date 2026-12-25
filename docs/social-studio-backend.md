# Social Studio — backend OAuth V1

## Livré dans cette phase
- Routes Président-only pour lister les réseaux et les comptes autorisés.
- Démarrage OAuth Authorization Code avec state aléatoire à usage unique et expiration de 10 minutes.
- PKCE S256 pour TikTok, Google/YouTube et LinkedIn.
- Échange du code côté serveur, découverte du compte et stockage des jetons dans le coffre-fort AES-256-GCM existant.
- Callback public protégé par state stocké sous forme de hash; aucune session navigateur n'est requise au retour du fournisseur.
- Déconnexion locale, suppression de la référence au jeton et journal d'audit.
- Aucun jeton OAuth, code d'autorisation ou secret client n'est renvoyé au navigateur.

## Variables serveur requises
- SOCIAL_OAUTH_CALLBACK_BASE_URL: origine HTTPS de l'API, sans chemin.
- SOCIAL_OAUTH_SUCCESS_URL: URL HTTPS fixe du frontend après callback.
- SOCIAL_META_GRAPH_VERSION: version Graph Meta active, format vXX.0.
- SOCIAL_META_CLIENT_ID et SOCIAL_META_CLIENT_SECRET.
- SOCIAL_TIKTOK_CLIENT_KEY et SOCIAL_TIKTOK_CLIENT_SECRET.
- SOCIAL_GOOGLE_CLIENT_ID et SOCIAL_GOOGLE_CLIENT_SECRET.
- SOCIAL_LINKEDIN_CLIENT_ID et SOCIAL_LINKEDIN_CLIENT_SECRET.
- INTEGRATION_VAULT_KEY: clé AES-256-GCM déjà utilisée par le coffre-fort.

Ne jamais préfixer ces variables avec NEXT_PUBLIC_. Les valeurs ne doivent exister que dans les variables d'environnement du backend Vercel.

## Callback URLs à déclarer dans les consoles fournisseurs
- /api/social/oauth/instagram/callback
- /api/social/oauth/facebook/callback
- /api/social/oauth/tiktok/callback
- /api/social/oauth/youtube/callback
- /api/social/oauth/linkedin/callback

Chaque URL complète utilise SOCIAL_OAUTH_CALLBACK_BASE_URL comme origine. Les URL doivent correspondre exactement à celles déclarées dans les applications OAuth.

## API
- GET /api/social/platforms
- GET /api/social/accounts
- POST /api/social/oauth/:provider/start → retourne une URL d'autorisation à ouvrir dans le navigateur.
- GET /api/social/oauth/:provider/callback → callback fournisseur public, state vérifié côté serveur.
- DELETE /api/social/accounts/:id → déconnexion locale et révocation de la référence au jeton.

Les routes de démarrage, de lecture et de déconnexion sont réservées au Président actif. Les callbacks ne font confiance qu'à un state non expiré, non consommé et associé au fournisseur attendu.

## Migration
Appliquer migrations/017_social_oauth_accounts.sql après les migrations précédentes. Cette PR ne lance aucune migration de production et ne déploie rien.

## Limites connues — pas encore activé
- Les applications développeur, scopes, validations et accès avancés doivent être configurés et approuvés chez chaque fournisseur.
- Meta utilise la version Graph configurée par SOCIAL_META_GRAPH_VERSION; Instagram nécessite un compte professionnel éligible relié à une Page.
- TikTok peut limiter les publications publiques tant que l'application n'a pas passé son audit.
- YouTube peut exiger la vérification du projet Google avant de lever les restrictions d'upload.
- LinkedIn peut exiger l'approbation de l'accès Community Management pour les Pages et statistiques.
- Les jetons sont stockés chiffrés; le renouvellement automatique, la révocation auprès du fournisseur, la publication, les médias, les statistiques et les permissions d'agents restent hors de cette phase.
- La déconnexion actuelle coupe l'accès dans Chapeau de Paille; elle ne prétend pas révoquer la session OAuth dans le compte du fournisseur.

## Vérifications
Tests unitaires sur les cinq plateformes, les frontières Président, l'absence de credentials et le refus fermé lorsque les applications OAuth ne sont pas configurées. Les tests n'effectuent aucun appel vers les fournisseurs.
