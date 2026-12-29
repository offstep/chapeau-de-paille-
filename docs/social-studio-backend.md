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
- SOCIAL_PINTEREST_CLIENT_ID et SOCIAL_PINTEREST_CLIENT_SECRET.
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
- Pinterest : `https://chapeau-de-paille.vercel.app/api/social/oauth/pinterest/callback`

L'URL de succès est fixe, HTTPS et renvoie vers la route hash `#/social` du dashboard. Les callbacks doivent correspondre caractère pour caractère à ceux enregistrés chez chaque fournisseur.

## Préparation des applications développeur

### Meta — Instagram + Facebook
1. Créer une application sur https://developers.facebook.com/apps/.
2. Ajouter le produit Facebook Login (flux OAuth web) et les produits/API nécessaires pour gérer les Pages et Instagram professionnel.
3. Dans les paramètres OAuth, activer le client OAuth Web et enregistrer les deux callbacks Instagram et Facebook listés plus haut.
4. Pour Instagram sur une nouvelle application, utiliser **API setup with Unified login** (Facebook Login for Business), créer une configuration avec un jeton d'accès système, une expiration réglée sur Never, et sélectionner uniquement les comptes Instagram nécessaires. Les permissions sont définies dans la configuration Meta et ne sont pas envoyées comme paramètre `scope` par Chapeau de Paille.
5. Enregistrer le callback Instagram exact dans les paramètres de la configuration Unified Login. Aucun rattachement à une Page Facebook n'est requis par ce parcours.
6. Pour Facebook, conserver le flux OAuth classique et ses permissions `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `read_insights`.
7. Les permissions avancées et les connexions de comptes tiers restent soumises à App Review et aux exigences de Meta.

Variables backend Meta :
- `SOCIAL_META_CLIENT_ID` : Meta App ID.
- `SOCIAL_META_CLIENT_SECRET` : Meta App Secret (secret Vercel).
- `SOCIAL_META_INSTAGRAM_CONFIG_ID` : ID de configuration Facebook Login for Business / Unified Login pour Instagram.
- `SOCIAL_META_GRAPH_VERSION` : version Graph active.

Le mode Unified Login est sélectionné automatiquement lorsque `SOCIAL_META_INSTAGRAM_CONFIG_ID` est présent. L'URL de connexion est construite par le backend avec un nouvel état aléatoire à usage unique ; ne pas réutiliser l'URL d'exemple Meta contenant le placeholder `<STATE>`. Le code n'envoie aucun paramètre `scope` et n'effectue pas l'échange legacy `fb_exchange_token` pour ce mode. Il découvre les comptes via `/me/assigned_instagram_accounts`.

Pour une ancienne application Meta qui utilise encore le flux Instagram legacy, le mode doit être activé explicitement avec `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true`. Ne pas définir cette variable pour la nouvelle application Chapeau de Paille.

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

### Pinterest
1. Créer une application dans le portail développeur Pinterest.
2. Enregistrer le callback exact ci-dessus comme Redirect URI.
3. Demander les scopes `user_accounts:read`, `boards:read`, `boards:write`, `pins:read` et `pins:write`.
4. L’échange du code OAuth utilise l’authentification HTTP Basic côté serveur ; le compte est découvert via `GET /v5/user_account`.
5. Les jetons d'accès sont renouvelés côté serveur avant expiration à l'aide du refresh token Pinterest, puis rechiffrés dans le coffre.

### Programmation des Pins Pinterest

La programmation repose sur une file PostgreSQL persistante et un worker déclenché toutes les cinq minutes par GitHub Actions. L'envoi peut donc avoir quelques minutes de décalage ; ce n'est pas une garantie à la seconde.

- `GET /api/social/pinterest/accounts/:accountId/scheduled-pins` : liste les publications programmées du compte.
- `POST /api/social/pinterest/accounts/:accountId/scheduled-pins` : programme une image Pin avec `board_id`, `title`, `description`, `image_url`, `link`, `alt_text` et `scheduled_for` (ISO 8601).
- `DELETE /api/social/pinterest/accounts/:accountId/scheduled-pins/:scheduleId` : annule une publication encore en attente.
- `POST /api/cron/pinterest-scheduled-pins` : worker interne protégé par `PINTEREST_SCHEDULER_TOKEN`, appelé par GitHub Actions.

La fenêtre de programmation est limitée à 5 minutes–90 jours. Les tâches sont revendiquées transactionnellement pour éviter les doubles prises en charge. Un échec de publication est marqué `failed` et n'est pas relancé automatiquement, afin d'éviter de créer un Pin en double lorsqu'une réponse Pinterest est perdue.

#### Configuration du planificateur

1. Ajouter `PINTEREST_SCHEDULER_TOKEN` dans les variables d'environnement du backend Vercel.
2. Ajouter `PINTEREST_SCHEDULER_TOKEN` comme secret GitHub Actions du dépôt. Le workflow accepte aussi `CHAPEAU_API_URL` comme variable facultative ; à défaut, il utilise `https://chapeau-de-paille.vercel.app`.
3. Appliquer `migrations/019_pinterest_social_platform.sql` puis `migrations/020_pinterest_scheduled_pins.sql` à la base utilisée par le backend.
4. Activer le workflow GitHub Actions **Pinterest scheduled Pins**. Il tourne toutes les cinq minutes et peut aussi être déclenché manuellement.

Générer un token aléatoire long et unique. Ne jamais mettre sa valeur dans le dépôt ou dans le frontend.

### Routes de gestion Pinterest (phase 2)
Toutes les routes ci-dessous exigent un JWT valide et un acteur Président actif. Le backend vérifie que le compte Pinterest appartient à l'acteur et conserve les jetons uniquement dans le coffre chiffré.

- `GET /api/social/pinterest/accounts/:accountId/boards` : liste les tableaux.
- `POST /api/social/pinterest/accounts/:accountId/boards` : crée un tableau public ou secret (`name`, `description`, `privacy`).
- `GET /api/social/pinterest/accounts/:accountId/boards/:boardId/pins` : liste les Pins d'un tableau.
- `POST /api/social/pinterest/accounts/:accountId/pins` : publie un Pin image à partir d'une URL HTTPS publique (`board_id`, `title`, `description`, `image_url`, `link`, `alt_text`).
- `DELETE /api/social/pinterest/accounts/:accountId/pins/:pinId` : supprime un Pin.

Les URLs d'images et de destination sont validées en HTTPS côté serveur. Les appels Pinterest sont effectués exclusivement côté backend. L'upload vidéo et les analytics détaillés restent hors de cette phase.

### Variables secrètes à ajouter dans Vercel
Ne pas les coller dans GitHub, dans le frontend ou dans un message. Les saisir uniquement dans Settings → Environment Variables du projet backend `chapeau-de-paille` :
- Meta : `SOCIAL_META_CLIENT_ID`, `SOCIAL_META_CLIENT_SECRET`, `SOCIAL_META_INSTAGRAM_CONFIG_ID` (Instagram Unified Login)
- TikTok : `SOCIAL_TIKTOK_CLIENT_KEY`, `SOCIAL_TIKTOK_CLIENT_SECRET`
- Google : `SOCIAL_GOOGLE_CLIENT_ID`, `SOCIAL_GOOGLE_CLIENT_SECRET`
- LinkedIn : `SOCIAL_LINKEDIN_CLIENT_ID`, `SOCIAL_LINKEDIN_CLIENT_SECRET`
- Pinterest : `SOCIAL_PINTEREST_CLIENT_ID`, `SOCIAL_PINTEREST_CLIENT_SECRET`

Ne pas modifier `INTEGRATION_VAULT_KEY` : les comptes connectés sont chiffrés avec la clé existante. Ne jamais partager les valeurs des secrets.

## API
- GET /api/social/platforms
- GET /api/social/accounts
- POST /api/social/oauth/:provider/start → retourne une URL d'autorisation à ouvrir dans le navigateur.
- GET /api/social/oauth/:provider/callback → callback fournisseur public, state vérifié côté serveur.
- DELETE /api/social/accounts/:id → déconnexion locale et révocation de la référence au jeton.

Les routes de démarrage, de lecture et de déconnexion sont réservées au Président actif. Les callbacks ne font confiance qu'à un state non expiré, non consommé et associé au fournisseur attendu.

## Migration
Appliquer migrations/017_social_oauth_accounts.sql, puis migrations/019_pinterest_social_platform.sql et migrations/020_pinterest_scheduled_pins.sql après les migrations précédentes. Cette PR ne lance aucune migration de production et ne déploie rien.

## Limites connues — pas encore activé
- Les applications développeur, permissions de configuration Meta, validations et accès avancés doivent être configurés et approuvés chez chaque fournisseur.
- Meta utilise la version Graph configurée par SOCIAL_META_GRAPH_VERSION; Unified Login exige que le compte Instagram professionnel soit partagé dans la configuration business. Le flux Facebook classique peut toujours dépendre d'une Page.
- TikTok peut limiter les publications publiques tant que l'application n'a pas passé son audit.
- YouTube peut exiger la vérification du projet Google avant de lever les restrictions d'upload.
- LinkedIn peut exiger l'approbation de l'accès Community Management pour les Pages et statistiques.
- Les jetons Pinterest sont stockés chiffrés et renouvelés automatiquement ; les Pins image peuvent être publiés immédiatement ou programmés. Les Pins vidéo, les analytics détaillés et les permissions d'agents restent hors de cette phase.
- La déconnexion actuelle coupe l'accès dans Chapeau de Paille; elle ne prétend pas révoquer la session OAuth dans le compte du fournisseur.

## Vérifications
Tests unitaires sur les six plateformes, les frontières Président, l'absence de credentials et le refus fermé lorsque les applications OAuth ne sont pas configurées. Les tests n'effectuent aucun appel vers les fournisseurs.


## Diagnostic des échecs OAuth

Le callback écrit un événement JSON `social.oauth.callback.failed` dans les logs runtime du backend Vercel. Les champs sont limités à :
- `provider` et `stage` (`state_validation`, `configuration`, `provider_callback`, `token_exchange`, `token_validation`, `identity`, `account_discovery`, `persistence`).
- `error_name`, `status_code` et `http_status`.
- Lorsque Meta les fournit : `provider_error_code`, `provider_error_subcode`, `provider_error_type` et `provider_trace_id` (`fbtrace_id`).
- Lorsque Google les fournit : `provider_error_code` (code HTTP Google), `provider_error_status` (statut structuré, par exemple `PERMISSION_DENIED`), `provider_error_reason` et `provider_error_domain` (premier élément de `error.errors`).

Les champs Google `status`, `reason` et `domain` sont des chaînes bornées à 120 caractères et ajoutées uniquement après validation de leur type. Les messages bruts du fournisseur, corps de réponse, URL, paramètres de requête, codes d'autorisation, états OAuth, jetons, secrets client et données SQL ne sont jamais sérialisés dans cet événement. Le redirect navigateur reste générique.

Pour diagnostiquer une tentative, filtrer les logs runtime du projet backend sur `social.oauth.callback.failed`, puis relever le `stage` et les métadonnées structurées du fournisseur. Pour YouTube, `provider_error_reason=accessNotConfigured` indique notamment de vérifier l'activation de l'API sur le projet Google concerné ; ne pas conclure à une cause sans examiner le motif effectivement journalisé. Ne pas demander à l'utilisateur de copier ou partager un secret Vercel.
