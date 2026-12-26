# Feature Specification: Instagram OAuth Callback Diagnostics

**Branch**: `020-instagram-oauth-observability`  
**Date**: 2026-12-26  
**Status**: Draft — isolated diagnostic PR  
**Owner / approving authority**: President

## Problem and desired outcome

Instagram Unified Login callback failures are redirected to a generic dashboard reason. The callback catches provider, database, and vault exceptions without recording their stage or safe provider error metadata. This prevents operators from distinguishing token exchange, identity lookup, account discovery, and persistence failures.

The desired outcome is structured, privacy-safe server diagnostics that identify the failing callback stage without exposing OAuth credentials or user secrets.

## Scope

### In scope
- Emit one structured server-side failure event for OAuth callback failures.
- Identify callback stages: state validation, configuration, provider callback, token exchange, token validation, identity lookup, account discovery, and persistence.
- Preserve safe HTTP status and Meta Graph error metadata: error code, subcode, type, and trace ID.
- Add deterministic tests for stage attribution and secret redaction.
- Keep the browser redirect generic and unchanged.

### Out of scope
- Changing OAuth permissions, Meta Login configuration, callback URLs, token exchange behavior, or account discovery behavior.
- Changing database schema, production secrets, deployment, or provider configuration.
- Logging raw provider messages, request URLs, query strings, authorization codes, OAuth state, access/refresh tokens, client secrets, or database values.
- Automatically retrying OAuth callbacks or changing one-time state semantics.

## User stories and acceptance scenarios

### US1 — Diagnose callback failures safely (Priority: P1)

As an operator, I want to identify which OAuth callback stage failed and receive safe provider error metadata, so that I can resolve configuration or permission issues without exposing credentials.

**Independent test:** Mock a Meta Graph error at token exchange and account discovery; assert the structured event identifies the correct stage and safe error fields while containing none of the supplied secrets.

- Given Meta rejects the token exchange, when the callback handles the error, then one structured event records `token_exchange`, HTTP status, and available Graph error metadata.
- Given Meta rejects assigned-account discovery, when the callback handles the error, then one structured event records `account_discovery`.
- Given vault persistence fails, when the callback handles the error, then one structured event records `persistence`.
- Given any callback failure, then the browser receives only the existing generic error redirect and no provider details.

## Functional requirements

- **FR-001**: Every caught OAuth callback failure MUST emit a structured event named `social.oauth.callback.failed`.
- **FR-002**: The event MUST include provider, stage, error class, and numeric application status when available.
- **FR-003**: The event MAY include provider HTTP status, provider error code/subcode/type, and provider trace ID when present.
- **FR-004**: The event MUST NOT include error messages, URLs, query parameters, authorization codes, state values, access/refresh tokens, app secrets, or database values.
- **FR-005**: Callback failure redirects MUST remain generic and MUST NOT include raw provider diagnostics.
- **FR-006**: Successful OAuth behavior and all other provider contracts MUST remain unchanged.

## Security, permissions and governance

- Roles and permissions: no route, role, or permission changes.
- Approval boundary: code-only diagnostic PR; no merge, deployment, production secret change, or live OAuth test.
- Sensitive data and secrets: structured allowlist only; never serialize arbitrary error objects.
- Audit evidence: Vercel runtime logs provide the diagnostic event; existing successful OAuth audit events remain unchanged.
- Stop / rollback behavior: revert the isolated PR; no data migration or production state mutation is required.

## Success criteria

- **SC-001**: Tests prove token exchange, account discovery, and persistence failures are attributed to their exact stage.
- **SC-002**: Tests prove authorization code, state, client secret, access token, and raw provider message are absent from diagnostic output.
- **SC-003**: Existing OAuth regression tests pass without changes to successful provider behavior.
