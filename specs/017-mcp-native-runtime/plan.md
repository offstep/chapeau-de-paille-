# Implementation Plan: Governed MCP Native Runtime

## Architecture

Extend the existing `src/integrations/` subsystem with a small MCP protocol adapter. Inject authorization, connection resolution and audit dependencies so the adapter cannot become an authority source or bypass the existing vault and grants.

## Implementation

1. Add the official `@modelcontextprotocol/client` SDK and Ajv.
2. Implement remote Streamable HTTP connection lifecycle.
3. Validate HTTPS endpoint and exact allowed host before connecting.
4. Discover tools dynamically; reject malformed or oversized metadata.
5. Re-check policy before discovery and invocation.
6. Validate call arguments locally against the discovered JSON Schema.
7. Bound and redact results; emit metadata-only audit events.
8. Add deterministic unit tests with a fake MCP client.
9. Document all exclusions and production integration prerequisites.

## Safety

- No arbitrary stdio.
- No automatic grants from discovery.
- No secrets in tool arguments or audit payloads.
- No OAuth or production routes in this slice.
- No database migration or production activation.
