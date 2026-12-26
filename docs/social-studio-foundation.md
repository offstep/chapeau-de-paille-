# Social Studio — foundation

## Scope
Initial supported networks: Instagram, Facebook, TikTok, YouTube, LinkedIn.

This PR adds the Social Studio navigation entry and a clearly-labelled frontend foundation. It does not claim that OAuth, publishing, analytics, or agent permissions are live yet. Connect actions remain disabled until provider apps, callback URLs, scopes, and backend endpoints exist.

## Architecture
- OAuth authorization-code flow must be initiated and completed server-side.
- Store access/refresh tokens encrypted server-side; never expose tokens to the browser or logs.
- Store provider account identity, granted scopes, expiry, connection health, and revocation state.
- Enforce tenant/user ownership and per-agent permissions on every API request.
- Keep read-analytics permission separate from publish permission.
- Default to human approval for all posts. Direct autonomous publishing is opt-in and must be separately granted.
- Use idempotency keys for publish requests; persist provider post IDs, status, retries, and errors.
- Persist raw provider metric snapshots with retrieval timestamps and normalized metrics. Never invent unavailable metrics.

## Suggested API contract
- GET /api/social/platforms
- GET /api/social/accounts
- POST /api/social/oauth/:provider/start
- GET /api/social/oauth/:provider/callback
- DELETE /api/social/accounts/:id
- GET /api/social/content
- POST /api/social/content
- POST /api/social/content/:id/approve
- POST /api/social/content/:id/publish
- GET /api/social/publications
- GET /api/social/analytics/overview?from=&to=&accountId=
- GET /api/social/analytics/posts/:publicationId
- GET /api/social/agents/permissions
- PUT /api/social/agents/permissions

## Provider constraints to respect
- Meta: Instagram/Facebook publishing and insights require the relevant Graph API products, account/page eligibility, permissions, and app review/access level.
- TikTok: Content Posting API requires app product setup, user consent and scopes; direct public posting is subject to TikTok audit. Until audit approval, direct posts may be private-only.
- YouTube: uploads use YouTube Data API with OAuth; channel analytics use YouTube Analytics API and read-only analytics scope.
- LinkedIn: organization publishing/analytics access depends on approved Community Management API access and organization roles.

## Credentials / deployment
Provider client IDs and secrets must be configured as server-side environment variables (names to be finalized with backend implementation). Never put them in public frontend variables. No credentials are added by this PR.

## Next implementation stages
1. Configure provider developer apps and production callback URLs.
2. Add database migrations for social accounts, encrypted token material, content items, publication attempts, metric snapshots, and agent grants.
3. Implement OAuth, token refresh, disconnect/revoke, and account discovery.
4. Implement publication adapters and media storage/delivery.
5. Implement analytics adapters and metric normalization.
6. Wire agent permissions and audit logs into Chapeau's authorization layer.
7. Add provider-specific tests and end-to-end tests using accounts owned by the project owner.
