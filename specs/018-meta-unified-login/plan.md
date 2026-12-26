# Implementation Plan: Instagram Meta Unified Login

## Summary

Add a narrowly scoped Unified Login variant to the existing Instagram OAuth provider. The legacy Instagram and Facebook flows remain intact when no Unified Login configuration ID is set. No schema, migration, deployment, or production secret changes are needed.

## Research and decisions

- Meta's current Graph API reference exposes the `/{user-id}/assigned_instagram_accounts` edge for reading assigned Instagram assets. Use it for Unified Login account discovery. (Meta Graph API v27.0 reference: https://developers.facebook.com/docs/graph-api/reference/user/assigned_instagram_accounts)
- The authorization URL supplied by the user contains `config_id`, `display=popup`, `override_default_response_type=true`, and `prompt=login`. The generated placeholder state in Meta's sample URL is not used; the backend must continue generating the actual state for every start request.
- The Unified Login configuration owns its permissions, so the authorization request must omit `scope`.
- The authorization-code exchange is a GET to `https://graph.facebook.com/{version}/oauth/access_token`. The Unified Login result is a business integration token; do not run the legacy `fb_exchange_token` exchange.
- Keep the configuration ID as a backend environment value `SOCIAL_META_INSTAGRAM_CONFIG_ID`. Do not place the config ID or secrets in frontend code. Require explicit `SOCIAL_META_INSTAGRAM_LEGACY_ENABLED=true` to retain the old Instagram flow for older Meta apps.
- The Meta App ID and App Secret remain `SOCIAL_META_CLIENT_ID` and `SOCIAL_META_CLIENT_SECRET`.
- Token expiration is configuration-dependent. Persist an expiry only if Meta actually returns one; do not assume that every system-user token is non-expiring.

## Architecture

- `src/application/social-oauth-service.mjs`: config resolution, Instagram authorize URL, code exchange, account discovery, and platform configured status.
- `test/social-oauth.test.mjs`: mock `fetch` at the network boundary and use the existing response/database stubs to verify behavior.
- `docs/social-studio-backend.md`: document the new environment variable and the Unified Login setup; clarify that webhooks and App Review remain future work.
- `specs/018-meta-unified-login/*`: feature specification, this plan, and task traceability.

## API contract

### Start
`POST /api/social/oauth/instagram/start` remains President-only. When `SOCIAL_META_INSTAGRAM_CONFIG_ID` is present:
- build `https://www.facebook.com/dialog/oauth`;
- include `client_id`, `config_id`, exact callback URI, `response_type=code`, secure state, `display=popup`, `override_default_response_type=true`, and `prompt=login`;
- omit `scope`, PKCE, and any client secret.

### Callback
- Validate and consume the stored state using the existing DB transaction.
- Exchange code via GET against the versioned Graph endpoint with app ID, app secret, redirect URI, and code.
- Do not extend the returned token.
- Read `/me?fields=id,client_business_id` and `/{id}/assigned_instagram_accounts?fields=id,username`.
- Persist every assigned account using the existing encrypted vault and account upsert.
- Store `clientBusinessId` in account metadata when supplied; never store raw tokens in metadata.

## Security and governance

- No new public route; callback is already public and state-bound.
- No new role or permission.
- No client-side credentials or token exposure.
- Provider responses remain untrusted and are normalized to safe failure redirects.
- No migration; no production operations.
- Follow the repository's security review and test-driven-development skills.

## Test strategy

1. RED: add deterministic tests for Unified Login URL generation, no-scope behavior, GET code exchange, no legacy token exchange, assigned Instagram account discovery, multi-account persistence, and legacy Facebook behavior.
2. GREEN: implement the smallest branch-specific behavior in the existing OAuth service.
3. Run `node --test test/social-oauth.test.mjs`.
4. Run `npm run check` and `npm test`.
5. Review the final diff and open PR against `main`; do not merge or deploy.

## Risks and rollback

- If the configuration ID is absent, the old Instagram flow remains active. This preserves compatibility but does not make a newly created Unified Login-only Meta app work until the variable is configured.
- If Meta's assigned-account response differs from the documented edge, the callback fails closed and no account is saved; inspect the exact provider error in server-side logs without exposing tokens.
- Rollback is a revert of this isolated branch/PR. No production database or environment change is part of this implementation.
