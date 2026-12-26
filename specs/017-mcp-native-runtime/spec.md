# Feature Specification: Governed MCP Native Runtime

**Feature Branch**: `feat/mcp-native-runtime`
**Created**: 2026-12-26
**Status**: Draft

## User Scenarios & Testing

### User Story 1 - Discover remote MCP tools (Priority: P1)

As the President, I want Chapeau to connect to an approved remote MCP endpoint and discover its tools so I can review capabilities before delegating them.

**Acceptance Scenarios**
1. Given a connected endpoint with an explicitly allowlisted HTTPS hostname, when an authorized actor requests discovery, then Chapeau returns bounded tool names, descriptions and JSON schemas.
2. Given a remote server advertises a tool with an invalid or oversized schema, when discovery runs, then that tool is excluded and counted as rejected.
3. Given a hostname that is not allowlisted or an endpoint that is not HTTPS, when discovery runs, then the request is rejected before any network connection.
4. Given a denied actor, when discovery runs, then connection resolution and network access do not occur.

### User Story 2 - Invoke a delegated MCP tool (Priority: P1)

As an authorized agent, I want to call a specific discovered tool without receiving the connection credential.

**Acceptance Scenarios**
1. Given a valid connection and grant, when the agent invokes an exact discovered tool name with schema-valid JSON, then Chapeau calls that tool through Streamable HTTP.
2. Given missing authorization, unknown tool name, invalid arguments or secret-bearing arguments, when invocation is attempted, then no tool call is dispatched.
3. Given a remote result containing credential-like fields, when the result is returned, then sensitive values are redacted and result size is bounded.
4. Given any successful or failed call, when the operation completes, then an audit callback receives metadata without secrets or raw payloads.

### User Story 3 - Preserve governance boundaries (Priority: P1)

As the platform owner, I want MCP servers to provide capabilities without granting authority.

**Acceptance Scenarios**
1. Discovery never activates tools or creates grants.
2. Every discovery and call re-checks authorization.
3. Sensitive operations remain subject to the existing explicit approval policy.
4. No stdio command or arbitrary process can be launched by this remote connector.

## Requirements

- **FR-001**: The implementation MUST extend the existing integrations layer; it MUST NOT create a parallel provider registry, permission engine or vault.
- **FR-002**: Remote MCP endpoints MUST use HTTPS and an exact hostname allowlist.
- **FR-003**: Credentials MUST be supplied server-side and MUST NOT appear in prompts, frontend responses or audit metadata.
- **FR-004**: Tool discovery MUST be dynamic and bounded.
- **FR-005**: Tool invocation MUST re-check authorization and validate JSON arguments against the discovered schema.
- **FR-006**: Tool results MUST be size-limited and redacted.
- **FR-007**: Discovery MUST NOT activate tools or grant agent permissions.
- **FR-008**: The connector MUST use the official MCP TypeScript client and Streamable HTTP transport.
- **FR-009**: The connector MUST NOT spawn arbitrary stdio processes.
- **FR-010**: OAuth lifecycle, database persistence, API routes and UI MUST remain disabled until separately implemented and reviewed.

## Out of Scope

OAuth provider onboarding, persistent MCP tool catalogue, user interface, agent/model tool loop, stdio, production activation, and provider-specific MCP catalogues.
