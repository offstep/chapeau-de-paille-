# MCP remote runtime

## Decision

The MCP client is an extension of the existing `src/integrations/` boundary. It is not a second tool broker, provider registry, permissions system, or secret vault.

- Existing integration authorization remains the authority.
- `resolveConnection` must retrieve connection metadata and credentials server-side from the existing connection/vault layer.
- `authorize` must re-check the actor, connection, operation, tool grant and any required approval on every discovery or invocation.
- `audit` records metadata only; never pass credentials, raw arguments or raw tool output to the audit callback.
- MCP servers provide capabilities, not Chapeau authority.

## Implemented in this slice

`createMcpConnector` in `src/integrations/mcp-client.mjs` provides:

1. Remote Streamable HTTP connections through the official `@modelcontextprotocol/client` SDK.
2. Explicit HTTPS hostname allowlisting.
3. Server-side bearer credentials supplied by an injected vault-backed resolver.
4. Dynamic tool discovery, with schema size and catalogue limits.
5. Per-call authorization before connecting and before listing/calling tools.
6. Local JSON Schema validation with Ajv before `tools/call`.
7. Bounded JSON arguments/results, secret-key rejection and output redaction.
8. Audit callbacks and deterministic connection cleanup.

Tools discovered from a server are returned as `requires_explicit_review`; discovery never activates or grants a tool.

## Deliberate exclusions

- No arbitrary stdio/process spawning.
- No arbitrary HTTP URL access: each endpoint hostname must be explicitly allowlisted.
- No OAuth registration/callback flow in this slice.
- No persistence schema or API routes are added here.
- No automatic agent/model tool loop is added.
- No tool is enabled for an agent merely because the remote server advertises it.

## Required next integration steps

1. Implement the vault-backed connection resolver using the existing `integration_connections` and secret vault.
2. Implement the authorization callback using existing agent permissions and grants, extended with connection + discovered-tool IDs.
3. Persist discovered schemas as untrusted metadata and require President review before activation.
4. Add connection lifecycle, OAuth state/PKCE, refresh/revocation and UI in a separate reviewed slice.
5. Add the connector to the existing shared integration executor only after those checks are backed by persistent data.
6. Add isolated end-to-end tests against a disposable MCP server before enabling production use.

## Status

This module is an injectable runtime foundation. It is not wired to the HTTP API or database and is not production-enabled.
