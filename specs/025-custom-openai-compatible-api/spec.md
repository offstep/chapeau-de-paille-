# Feature Specification: Custom OpenAI-Compatible API

**Feature Branch**: `feat/custom-openai-compatible-api-gpt6-20270101`
**Date**: 2027-01-01
**Status**: Draft

## User scenarios

1. As an administrator, I can register a custom provider with a display name, HTTPS base URL, API key and model.
2. The API key is encrypted server-side with the existing AES-256-GCM vault and is never returned to the browser.
3. I can test connectivity from the integrations screen without triggering a paid completion.
4. I can list available models and select one for a mission.
5. A selected provider can execute a mission only through the existing identity, permission, budget and usage-governance controls.

## Requirements

- Support OpenAI-compatible `GET /models` and `POST /chat/completions`.
- Reject non-HTTPS URLs, credentials in URLs, localhost, private/link-local DNS answers, and redirects.
- Never log or return API keys or raw provider error bodies.
- Keep the existing $3 global budget policy authoritative; this feature must not increase it.
- Never make real provider calls in tests.
- Preserve built-in providers and existing integration permissions.

## Security and operational constraints

DNS validation is performed before requests, but a production implementation must also address DNS rebinding by pinning the validated address or using an egress proxy. Custom credentials must be scoped to the authenticated owner. Connection checks must be rate-limited and must not perform inference.

## Acceptance

- Unit tests cover URL validation, model listing, completion normalization, redirect behavior and credential redaction.
- Authenticated backend routes persist only ciphertext and metadata.
- UI supports create, test, model selection and safe status display.
- Mission execution routes through budget and permission enforcement.
