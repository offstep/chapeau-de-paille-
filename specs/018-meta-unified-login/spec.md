# Feature Specification: Instagram Meta Unified Login

**Branch**: `018-meta-unified-login`  
**Date**: 2026-12-26  
**Status**: Draft — implementation authorized for isolated PR  
**Owner / approving authority**: President

## Problem and desired outcome

The current Instagram OAuth implementation uses the legacy Facebook Login flow: it sends comma-separated scopes, exchanges the authorization code as a legacy flow, exchanges the short-lived token for a long-lived token, and discovers Instagram accounts through Facebook Pages. The Meta application created for Chapeau de Paille instead uses Instagram API with Unified Login (Facebook Login for Business) and a saved `config_id`. The existing implementation therefore cannot complete the new app's consent and account-discovery flow.

The desired outcome is that the President can connect an Instagram professional account through the exact Unified Login configuration created in Meta Developers, while the existing Facebook OAuth flow and the other providers remain unchanged.

## Scope

### In scope
- Support a dedicated Meta Instagram Login for Business configuration ID supplied only by backend environment.
- Build the authorization URL with `client_id`, `config_id`, `redirect_uri`, `response_type=code`, secure single-use `state`, `display=popup`, `override_default_response_type=true`, and `prompt=login`; do not send `scope`.
- Exchange the authorization code server-side using Meta's versioned Graph OAuth endpoint.
- Discover Instagram accounts assigned to the business integration through the Graph API's assigned Instagram accounts edge, not through Page linkage.
- Encrypt the returned access token in the existing secret vault and persist account metadata without returning credentials to the browser.
- Preserve the legacy Instagram flow only when explicitly enabled with `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true`, and preserve Facebook's separate legacy flow.
- Add deterministic tests for URL construction, exchange behavior, discovery, state validation, and token persistence boundaries.

### Out of scope
- Facebook Login migration.
- Instagram publishing, messaging, comments, insights, media upload, or webhook subscriptions.
- Meta App Review, Business Verification, or production environment-variable changes.
- Deployment, merge, or live Meta account authorization.
- Changes to TikTok, YouTube, or LinkedIn OAuth.

## User stories and acceptance scenarios

### US1 — Connect Instagram through the configured Meta business login (Priority: P1)

As the President, I want to authorize Chapeau de Paille through the Meta Unified Login configuration, so that the Instagram account(s) I share with the business integration can be connected.

**Independent test:** With Meta app credentials and a valid Unified Login configuration ID, a POST to the Instagram OAuth start route returns a URL that uses the saved configuration and a server-generated state.

- Given valid Meta credentials and a configuration ID, when Instagram OAuth starts, then the authorization URL contains the configuration ID and required Login for Business parameters and contains no `scope`.
- Given missing credentials or an invalid/missing configuration ID without explicit legacy opt-in, when Instagram OAuth starts, then the server fails closed with a configuration error and does not create an OAuth state.
- Given a Facebook OAuth start request, when it is processed, then its existing scopes and authorization behavior remain unchanged.

### US2 — Exchange and discover the authorized Instagram assets (Priority: P1)

As the President, I want the callback to exchange the authorization code and discover all Instagram accounts assigned in the consent flow, so that Chapeau de Paille stores the correct assets without requiring a Facebook Page.

**Independent test:** A mocked successful callback exchanges the code with the correct GET request, calls the assigned Instagram accounts edge, and persists the account identity with an encrypted token.

- Given a valid, unused state and authorization code, when Meta redirects to the callback, then the server exchanges the code server-side using the configured Meta app credentials and exact redirect URI.
- Given a Unified Login token, when account discovery runs, then the server reads the business identity and assigned Instagram accounts and does not call `/me/accounts` or attempt a Page-token exchange.
- Given no assigned Instagram accounts, when discovery completes, then the callback redirects with an error and no social account is marked connected.
- Given a successful connection, when account data is read, then access tokens and app secrets are never returned to the browser.

### US3 — Preserve existing integrations (Priority: P2)

As the operator, I want the existing Facebook and other OAuth providers to keep working, so that the Instagram migration does not regress unrelated integrations.

**Independent test:** Existing OAuth regression tests pass unchanged or with only necessary test-fixture updates.

- Given Facebook, TikTok, YouTube, or LinkedIn configuration, when their existing OAuth flow starts, then their current scopes, PKCE rules, and callback handling remain unchanged.
- Given an Instagram deployment without a Unified Login configuration ID, when it starts without explicit legacy opt-in, then the server rejects the request; older Meta apps may opt in with `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true`.

## Functional requirements

- **FR-001**: The system MUST read the Instagram Unified Login configuration ID from a backend-only environment variable named `SOCIAL_META_INSTAGRAM_CONFIG_ID`.
- **FR-001a**: The system MUST fail closed if Instagram Unified Login is not configured, unless the legacy Instagram flow is explicitly enabled with `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true`.
- **FR-002**: The system MUST use the Meta App ID and App Secret already used by the Meta integration; it MUST NOT expose either value to the frontend.
- **FR-003**: The Unified Login authorization request MUST omit the `scope` parameter because permissions are stored in the Meta configuration.
- **FR-004**: The system MUST generate and validate a cryptographically random, single-use, provider-bound OAuth state with the existing ten-minute expiry.
- **FR-005**: The Unified Login code exchange MUST be a server-side GET to the configured Graph API version's `/oauth/access_token` endpoint and MUST NOT run the legacy long-lived-token exchange afterward.
- **FR-006**: The system MUST discover assigned Instagram accounts through `/{system-user-id}/assigned_instagram_accounts` and MUST NOT require a linked Facebook Page.
- **FR-007**: The system MUST encrypt tokens using the existing secret vault and persist account IDs, usernames, business identity metadata, and configured permission evidence where available.
- **FR-008**: The system MUST treat Unified Login tokens as non-expiring only when the Meta configuration is explicitly set to Never; if Meta returns an expiry, persist it.
- **FR-009**: The system MUST keep the existing Facebook OAuth flow and all non-Meta providers behaviorally unchanged.
- **FR-010**: OAuth failures MUST redirect to the configured HTTPS dashboard URL with a safe, non-secret reason; raw provider errors, codes, and tokens MUST NOT be forwarded.
- **FR-011**: Only an active President may initiate OAuth or read/disconnect linked social accounts; callback authorization MUST rely on the stored, one-time state and its actor binding.

## Security, permissions and governance

- Roles and permissions: OAuth initiation, account listing, and disconnection remain President-only; callback remains public but requires a matching unexpired state and provider.
- Approval boundary: This change only implements the integration. Meta app publication, App Review, production secrets, deployment, and live account authorization remain separate explicit approval steps.
- Sensitive data and secrets: App ID, App Secret, config ID, access tokens, and state verifiers stay server-side. Tokens and PKCE verifiers use the existing AES-256-GCM vault. State values are stored as hashes.
- Audit evidence: Successful account persistence uses the existing `social.oauth.connected` audit event; failures must not create a connected account.
- Stop / rollback behavior: Disable Unified Login by removing the config ID; the legacy path remains unavailable unless `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true` is explicitly set. No production state or schema change is required.

## Data and integrations

- Entities and ownership: Existing `social_accounts`, `social_oauth_states`, and `integration_secret_vault` tables; ownership remains bound to the President actor ID stored in OAuth state.
- External systems: Meta Facebook Login for Business dialog and Meta Graph API.
- Migration / compatibility: No database migration expected. Existing account rows and other providers remain compatible.

## Edge cases and failure modes

- Missing configuration ID, missing Meta credentials, or invalid Graph API version.
- Invalid, expired, replayed, or provider-mismatched state.
- Meta denies authorization or returns an invalid code.
- Token exchange returns no access token or a provider error.
- Business identity cannot be read or no Instagram accounts are assigned.
- Multiple Instagram accounts are assigned in one authorization.
- Token response includes an expiry despite a configuration expected to be non-expiring.
- Duplicate callback or duplicate account authorization must not create duplicate account records.

## Success criteria

- **SC-001**: The Instagram authorization URL matches the Unified Login contract and never includes a `scope` parameter.
- **SC-002**: A mocked callback proves the Unified Login exchange and assigned-account discovery contract without network access.
- **SC-003**: Existing social OAuth tests, `npm run check`, and `npm test` pass.
- **SC-004**: No production deployment, production environment mutation, database migration, or real social account connection is performed by this change.

## Assumptions and unresolved questions

- The supplied Meta configuration ID is `3118080091865480`, and the Meta App ID is `1678537977083132`; these values are used only in the user's Meta dashboard and backend environment, never hard-coded in this repository.
- The Meta configuration is expected to use a System-user access token and token expiration set to Never. The callback will still honor an expiry returned by Meta.
- The configuration's asset selection must include the Instagram professional account(s) the President intends to connect.
