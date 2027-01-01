# Implementation Plan: Custom OpenAI-Compatible API

## Architecture

- Reuse the existing AES-256-GCM integration secret vault.
- Store provider metadata (display name, base URL, chosen model) on the integration provider/connection; store only encrypted API credentials in the vault.
- Add a custom OpenAI-compatible adapter supporting `GET /models` and `POST /chat/completions`.
- Reuse existing authenticated integration management routes and existing agent/provider/tool permission checks.
- Ensure mission execution continues through existing budget, token usage and audit governance.

## Security

- Require HTTPS; reject URL credentials, query/hash, non-standard ports, localhost and private DNS answers.
- Disable redirects and bound timeouts and response size.
- Do not log provider response bodies or credentials.
- DNS pre-validation alone is not sufficient against rebinding; before production use, pin the resolved address or route custom-provider egress through a controlled proxy.

## Delivery

1. Adapter and unit tests (implemented in this branch).
2. Backend custom-provider create/test/model-list and governed execution routes.
3. UI form and safe connection status.
4. Backend/UI integration tests and CI.
5. Draft PR review; no merge or deployment without explicit approval.
