# Implementation Plan: YouTube Google OAuth Error Diagnostics

**Feature**: 021-youtube-google-oauth-diagnostics  
**Task**: CDP-2026-1227-001  
**Status**: Approved for implementation — 2026-12-27

## Technical context

The callback uses jsonFetch for provider requests. It already parses JSON errors into error.providerDetails and the callback serializes a fixed allowlist into social.oauth.callback.failed. Meta's error object uses scalar code, error_subcode, type, and fbtrace_id; Google API errors instead commonly provide error.code, error.status, and error.errors[0].reason/domain. The current extractor discards the latter fields.

## Decision

Extend the existing extractor, not add a Google-specific logger:
- Keep existing httpStatus, code, subcode, type, and traceId behavior unchanged.
- Extract Google's error.status as a bounded string.
- Extract only the first item of error.errors, and only its bounded string reason and domain.
- Add these values to the existing JSON event as provider_error_status, provider_error_reason, and provider_error_domain.
- Reuse the existing code slot for Google's numeric error.code; no response body, message, URL, or token is retained.

All untrusted strings are type-checked and truncated to 120 characters. Numeric codes must be finite. The logger remains a fixed object literal and does not spread provider input.

## Files and boundaries

- src/application/social-oauth-service.mjs: safe provider error extraction and event allowlist.
- test/social-oauth.test.mjs: mocked YouTube callback 403 regression and secret/message exclusion assertions.
- docs/social-studio-backend.md: operational log field reference.
- specs/021-youtube-google-oauth-diagnostics/{spec.md,plan.md,tasks.md}: traceability.

No migrations, dependencies, environment variables, scopes, permissions, routes, token handling or persistence changes.

## Test strategy

1. Add a deterministic YouTube callback test with mocked channels.list returning Google HTTP 403 and structured error metadata.
2. Assert exactly one failure event, provider/stage/http status, Google numeric code/status/reason/domain.
3. Assert raw Google message, OAuth state, authorization code, access token, client ID/secret and request URL are absent from logs and redirect.
4. Run the focused OAuth test file, then npm run check and npm test.

## Risks and mitigations

- Provider-controlled strings in logs: allowlist only three named strings, type-check and truncate to 120 characters.
- Regression to Meta diagnostics: preserve existing fields and run existing Instagram diagnostic tests.
- Browser disclosure: no diagnostic values are added to redirects or response bodies.

## Constitution gate

Consistent with .specify/memory/constitution.md and docs/constitution.md: least privilege, no secret exposure, auditability, test-first change, minimal architecture change, and no production or governance mutation. No reserved approval boundary is crossed.

## Rollback

Revert the isolated code/documentation commits or close the draft PR. No schema or production state rollback is required.
