# Implementation Plan: Instagram OAuth Callback Diagnostics

## Summary

Add allowlisted structured logging at the existing OAuth callback catch boundary. Enrich provider HTTP failures inside the shared JSON fetch helper with a small safe metadata object, and track the current callback stage explicitly. No new dependency, route, database table, or environment variable is required.

## Research and decisions

- The current callback catch block redirects errors without logging them.
- The shared provider fetch helper already parses JSON but discards Meta's structured Graph error fields.
- Only provider error code, subcode, type, HTTP status, and `fbtrace_id` are useful for this diagnosis; provider messages and request URLs are excluded.
- A mutable stage variable is scoped to one callback request. The discovery function reports identity and account-discovery transitions through a narrow callback.
- Log a stable event schema with an allowlist; do not serialize `Error`, request, response, URL, or provider payload objects.

## Architecture

- `src/application/social-oauth-service.mjs`
  - Attach safe provider metadata to errors thrown by `jsonFetch`.
  - Track state validation, configuration, provider callback, token exchange, token validation, identity, account discovery, and persistence stages.
  - Emit one JSON event in the callback catch block, preserving the existing generic redirect.
- `test/social-oauth.test.mjs`
  - Mock Graph API token-exchange and account-discovery errors.
  - Mock vault failure after successful discovery.
  - Assert stage attribution and absence of sensitive strings.
- `docs/social-studio-backend.md`
  - Document the event schema and safe Vercel log inspection guidance.

## Security decisions

- Log only fixed event name, provider, stage, error class, numeric status, and explicitly selected provider error fields.
- Never log `error.message`, stack traces, request URLs, query strings, authorization codes, state, tokens, client credentials, or database content.
- Provider error metadata is normalized to primitive strings/numbers and truncated to bounded lengths.
- Keep dashboard redirects and OAuth response contracts unchanged.

## Test strategy

1. RED: add deterministic tests for token exchange, account discovery, and persistence diagnostics plus redaction.
2. GREEN: implement the smallest safe stage tracking and allowlisted metadata logging.
3. Run `node --test test/social-oauth.test.mjs`, `npm run check`, and `npm test`.
4. Review the complete diff for secret leakage and behavior changes.
5. Open a draft PR against `main`; do not merge or deploy.

## Risks and rollback

- Runtime logging may be unavailable if the platform suppresses application output; the code still fails safely with the existing redirect.
- Provider metadata is untrusted; only bounded primitive fields are accepted.
- Rollback is a revert of this isolated PR. No production state changes are involved.
