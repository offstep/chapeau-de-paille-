# Feature Specification: YouTube Google OAuth Error Diagnostics

**Branch**: `021-youtube-google-oauth-diagnostics`  
**Date**: 2026-12-27  
**Status**: Implemented; validation passed — 2026-12-27  
**Task**: `CDP-2026-1227-001`  
**Owner / approving authority**: President

## Problem and desired outcome

YouTube OAuth reaches the `account_discovery` stage, where the backend calls YouTube Data API `channels.list?part=snippet&mine=true`. When Google responds with HTTP 403, the current shared OAuth diagnostics record the stage and HTTP status but omit Google's structured error reason. Operators therefore cannot distinguish API activation, permission, quota, or account-policy failures from the runtime logs.

The desired outcome is to expose a small, bounded, privacy-safe subset of Google's structured error metadata in the existing callback failure event, without changing OAuth behavior or exposing provider messages and credentials.

## Scope

### In scope

- Extend the existing shared OAuth provider-error metadata extraction to recognize Google's structured error response.
- Record allowlisted Google metadata when present: numeric provider error code, provider error status, first structured error's reason and domain, and provider HTTP status.
- Preserve existing Meta diagnostic fields and event shape.
- Add deterministic YouTube callback tests for Google HTTP 403 responses and safe metadata extraction.
- Prove raw provider messages, request URLs, OAuth state, authorization code, access/refresh tokens and client secrets are not included in the diagnostic event.
- Document the additional event fields and their interpretation in the Social Studio backend operations guide.

### Out of scope

- Changing YouTube OAuth scopes, Google consent-screen settings, redirect URIs, client credentials, API enablement, quota configuration or Google Cloud project settings.
- Changing token exchange, PKCE, channel discovery, account persistence, database schema, permissions or successful OAuth behavior.
- Returning Google diagnostics to the browser or changing the existing generic failure redirect.
- Logging provider messages, raw response bodies, request URLs, query parameters, authorization codes, OAuth state, access/refresh tokens, client secrets or database values.
- Live Google OAuth attempts, production secret changes, merging or deployment.

## User stories and acceptance scenarios

### US1 — Identify the cause of a YouTube 403 safely (Priority: P1)

As an operator, I want runtime logs to expose Google's structured error reason and domain for a failed YouTube account-discovery request, so that I can identify the relevant Google API configuration or permission issue without accessing or sharing credentials.

**Independent test:** Mock a Google YouTube Data API 403 response containing a numeric code, status, structured reason/domain and a deliberately sensitive message; assert the callback emits the existing failure event with the safe fields only.

- Given Google rejects `channels.list` with a structured 403 response, when the callback handles the failure, then one `social.oauth.callback.failed` event records provider `youtube`, stage `account_discovery`, HTTP status, numeric provider code, provider status, reason and domain when present.
- Given the Google response contains a raw message, when the event is emitted, then that message is absent.
- Given any callback failure, then the browser still receives only the existing generic OAuth error redirect.
- Given a non-Google provider fails, then its existing diagnostic fields and behavior remain unchanged.

## Functional requirements

- **FR-001**: Google API failures MUST continue to emit the existing `social.oauth.callback.failed` event.
- **FR-002**: The event MUST preserve provider, callback stage, error class, application status and provider HTTP status.
- **FR-003**: When supplied by Google, the event MAY include a numeric provider error code, bounded provider status string, bounded first structured error reason and bounded first structured error domain.
- **FR-004**: Extracted strings MUST be type-checked and length-bounded; only explicitly allowlisted properties may be serialized.
- **FR-005**: The event MUST NOT include raw provider messages, response bodies, URLs, query parameters, authorization codes, OAuth state values, access/refresh tokens, client secrets or database values.
- **FR-006**: The browser redirect MUST remain generic and MUST NOT expose Google diagnostics.
- **FR-007**: Existing Meta error metadata and successful OAuth behavior MUST remain unchanged.

## Security, permissions and governance

- Roles and permissions: no route, role or permission changes.
- Sensitive data: provider error fields are untrusted input; only the explicitly named, bounded scalar fields may be logged.
- Audit evidence: Vercel backend runtime logs retain the existing `social.oauth.callback.failed` event.
- Approval boundary: code-only diagnostic change. No live provider authorization, production configuration, secret, database, merge or deployment action is included.
- Stop / rollback: revert the isolated PR; no migration or production state mutation is required.

## Success criteria

- **SC-001**: A mocked YouTube Data API 403 at `account_discovery` produces the expected safe Google error metadata.
- **SC-002**: Tests prove the provider message and all supplied secret-like values are absent from the event and browser redirect.
- **SC-003**: Existing OAuth regression tests continue to pass, including Meta diagnostics.
- **SC-004**: No OAuth scopes, token handling, persistence behavior or production settings change.
