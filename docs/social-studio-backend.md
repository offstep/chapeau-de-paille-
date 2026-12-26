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
- SOCIAL_META_GRAPH_VERSION: version Graph Meta active, format vXX.0 (v27.0 est la version la plus récente consultée le 25 décembre 2026).
- SOCIAL_META_CLIENT_ID et SOCIAL_META_CLIENT_SECRET.
- SOCIAL_TIKTOK_CLIENT_KEY et SOCIAL_TIKTOK_CLIENT_SECRET.
- SOCIAL_GOOGLE_CLIENT_ID et SOCIAL_GOOGLE_CLIENT_SECRET.
- SOCIAL_LINKEDIN_CLIENT_ID et SOCIAL_LINKEDIN_CLIENT_SECRET.
- INTEGRATION_VAULT_KEY: clé AES-256-GCM déjà utilisée par le coffre-fort.

Ne jamais préfixer ces variables avec NEXT_PUBLIC_. Les valeurs ne doivent exister que dans les variables d'environnement du backend Vercel.

## URLs exactes pour la production Vercel
Les domaines ont été vérifiés dans le projet Vercel :
- API/backend : `https://chapeau-de-paille.vercel.app`
- Dashboard : `https://chapeau-de-paille-dashboard.vercel.app`

Valeurs non secrètes à configurer sur le backend Vercel (Production et Preview séparément si les deux environnements sont utilisés) :
```env
SOCIAL_OAUTH_CALLBACK_BASE_URL=https://chapeau-de-paille.vercel.app
SOCIAL_OAUTH_SUCCESS_URL=https://chapeau-de-paille-dashboard.vercel.app/?social_oauth=success#/social
SOCIAL_META_GRAPH_VERSION=v27.0
```

Callbacks exacts à copier dans les consoles :
- Instagram : `https://chapeau-de-paille.vercel.app/api/social/oauth/instagram/callback`
- Facebook : `https://chapeau-de-paille.vercel.app/api/social/oauth/facebook/callback`
- TikTok : `https://chapeau-de-paille.vercel.app/api/social/oauth/tiktok/callback`
- YouTube : `https://chapeau-de-paille.vercel.app/api/social/oauth/youtube/callback`
- LinkedIn : `https://chapeau-de-paille.vercel.app/api/social/oauth/linkedin/callback`

L'URL de succès est fixe, HTTPS et renvoie vers la route hash `#/social` du dashboard. Les callbacks doivent correspondre caractère pour caractère à ceux enregistrés chez chaque fournisseur.

## Préparation des applications développeur

### Meta — Instagram + Facebook
1. Créer une application sur https://developers.facebook.com/apps/.
2. Ajouter le produit Facebook Login (flux OAuth web) et les produits/API nécessaires pour gérer les Pages et Instagram professionnel.
3. Dans les paramètres OAuth, activer le client OAuth Web et enregistrer les deux callbacks Instagram et Facebook listés plus haut.
4. Demander les permissions : `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`.
5. Utiliser un compte Instagram professionnel lié à une Page Facebook. Les permissions avancées nécessitent App Review et accès avancé avant les connexions de comptes tiers.

### TikTok
1. Créer une application sur https://developers.tiktok.com/.
2. Ajouter Login Kit, activer Web et enregistrer le callback TikTok exact.
3. Ajouter Content Posting API si la publication vidéo est souhaitée.
4. Demander les scopes `user.info.basic`, `video.list`, `video.publish`.
5. Ajouter les comptes de test comme Target Users dans le sandbox. La publication publique peut rester limitée jusqu'à l'audit de l'application.

### Google / YouTube
1. Créer un projet sur https://console.cloud.google.com/.
2. Activer YouTube Data API v3 et YouTube Analytics API.
3. Configurer l'écran de consentement OAuth (audience, domaine, politique de confidentialité, utilisateurs de test si mode Testing).
4. Créer un identifiant OAuth de type Web application et enregistrer le callback YouTube exact dans Authorized redirect URIs.
5. Demander les scopes `openid`, `profile`, `email`, `https://www.googleapis.com/auth/youtube.readonly`, `https://www.googleapis.com/auth/yt-analytics.readonly`, `https://www.googleapis.com/auth/youtube.upload`.
6. Les scopes YouTube sont sensibles/restrictifs : prévoir la vérification Google avant une diffusion publique large.

### LinkedIn
1. Créer une application sur https://www.linkedin.com/developers/apps.
2. Associer une Page LinkedIn vérifiée à l'application et configurer le callback LinkedIn exact dans Auth.
3. Ajouter Sign In with LinkedIn using OpenID Connect.
4. Demander l'accès au produit Community Management API pour les fonctions Pages et statistiques.
5. Scopes prévus : `openid`, `profile`, `w_member_social`, `r_organization_social`, `w_organization_social`, `rw_organization_admin`. Les permissions de gestion de Page dépendent de l'approbation LinkedIn.

### Variables secrètes à ajouter dans Vercel
Ne pas les coller dans GitHub, dans le frontend ou dans un message. Les saisir uniquement dans Settings → Environment Variables du projet backend `chapeau-de-paille` :
- Meta : `SOCIAL_META_CLIENT_ID`, `SOCIAL_META_CLIENT_SECRET`
- TikTok : `SOCIAL_TIKTOK_CLIENT_KEY`, `SOCIAL_TIKTOK_CLIENT_SECRET`
- Google : `SOCIAL_GOOGLE_CLIENT_ID`, `SOCIAL_GOOGLE_CLIENT_SECRET`
- LinkedIn : `SOCIAL_LINKEDIN_CLIENT_ID`, `SOCIAL_LINKEDIN_CLIENT_SECRET`

Ne pas modifier `INTEGRATION_VAULT_KEY` : les comptes connectés sont chiffrés avec la clé existante. Ne jamais partager les valeurs des secrets.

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
