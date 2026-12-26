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

## Existing integration bridge

The MCP client is now wired into the existing integration system:

- `mcp` is a provider in the integration catalog (migration `017_mcp_tool_bindings.sql`).
- Connection endpoint and exact host allowlist are stored in `integration_connections.metadata`; optional bearer credentials are encrypted in the existing `integration_secret_vault`.
- Discovery persists each remote tool in `integration_tools` and binds it to the exact connection in `integration_mcp_tool_bindings`.
- Discovered tools are disabled and untrusted. Discovery does not create agent grants.
- The President approves an individual tool through `POST /api/tools/:toolId/mcp/approve`. Approval enables it, but an agent still needs the existing `integration_permissions` provider permission and `integration_grants` tool grant.
- Direct agent tool execution uses the existing route and `createIntegrationToolExecutor`; the MCP adapter rechecks the grant and connection before dispatch.
- The ECC reasoning context now receives only MCP tools that are simultaneously enabled, President-reviewed, connected, provider-authorized and individually granted to that agent. The model may propose one using its exact namespaced tool key and JSON arguments.
- ECC proposals are persisted as pending decisions. The tool is not invoked until the President approves that proposal; approval then routes through the same shared executor and repeats the database authorization checks.
- MCP tool proposals are size-bounded and classified high-risk by default; the per-action President approval remains mandatory.
- A changed remote input schema resets approval and disables the tool until it is reviewed again.

### API flow

1. Create a connection: `POST /api/integrations/mcp/mcp` with `displayName`, `endpoint`, `allowedHosts`, and optional `bearerToken`.
2. Test it using the existing `POST /api/connections/:connectionId/test` route.
3. Discover and persist tools: `POST /api/connections/:connectionId/mcp/discover` (President only).
4. Approve an individual tool: `POST /api/tools/:toolId/mcp/approve` (President only).
5. Grant provider permission and tool grant through the existing integration administration routes.
6. Execute using the existing agent tool execution route with `input: { arguments: {...} }`.

## Deliberate exclusions

- No arbitrary stdio/process spawning.
- No arbitrary HTTP URL access: each endpoint hostname must be explicitly allowlisted.
- No OAuth registration/callback flow; bearer token or unauthenticated servers only.
- No unattended MCP execution loop is added: ECC can reason about and propose a granted MCP tool, but each action requires a separate President approval. It does not autonomously chain tool calls.
- No tool is enabled for an agent merely because the remote server advertises it.
- DNS egress controls and a dedicated isolated MCP end-to-end test are still required before production use.

## Remaining work before production

1. Apply migration 017 to a disposable non-production database after confirming migrations 001–016 are applied.
2. Run the real SDK-to-SDK Streamable HTTP protocol test in `test/mcp-protocol-e2e.test.mjs`. A disposable database-backed lifecycle test now exists in `test/mcp-database-e2e.test.mjs`; run it with `MCP_E2E_DATABASE_URL` pointing only to a disposable database with migrations 001–017 applied.
3. The MCP client now resolves DNS once per connection, rejects any non-public/reserved answer, and pins the resolved address set in a dedicated Undici dispatcher while preserving hostname TLS verification. Deployment-level outbound firewall/egress restrictions are still required as defense in depth.
4. Add OAuth/PKCE and richer connection lifecycle only in a separate reviewed slice if required.
5. Add a UI for connection setup, discovery, review and per-agent grants.

## Status

The HTTP/API, vault, catalog, approval and shared agent-execution bridge are implemented on the feature branch. ECC receives only MCP tools granted to its agent and can submit bounded proposals for Presidential approval; approved actions dispatch through the shared executor. DNS answers are checked and pinned to mitigate rebinding and private-network SSRF. The real SDK client/server protocol test exercises Streamable HTTP in-process. An opt-in database-backed lifecycle test covers discovery persistence, approval, provider permission, tool grant, execution, revocation and schema-change invalidation; it requires a disposable database URL and has not yet been run in CI. Migration 017 has been applied and schema-checked on a disposable Neon branch; the main database remains untouched. Deployment-level egress restrictions and a security review remain required before production.
