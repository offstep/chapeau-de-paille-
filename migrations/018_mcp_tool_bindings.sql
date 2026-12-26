BEGIN;

INSERT INTO integration_providers (id,name,category,auth_type,status,description,metadata)
VALUES ('mcp','Model Context Protocol','developer_tools','mcp','beta',
  'Serveurs MCP distants gouvernés par connexion, outil, agent et approbation.',
  '{"transport":"streamable_http","discovery":"dynamic"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS integration_mcp_tool_bindings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
  tool_id uuid NOT NULL UNIQUE REFERENCES integration_tools(id) ON DELETE CASCADE,
  remote_tool_name text NOT NULL CHECK (length(remote_tool_name) BETWEEN 1 AND 128),
  server_name text,
  server_version text,
  input_schema jsonb NOT NULL CHECK (jsonb_typeof(input_schema) = 'object'),
  schema_sha256 text NOT NULL CHECK (schema_sha256 ~ '^[0-9a-f]{64}$'),
  trust_status text NOT NULL DEFAULT 'untrusted'
    CHECK (trust_status IN ('untrusted','reviewed','rejected')),
  approved_by text,
  approved_at timestamptz,
  discovered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (connection_id, remote_tool_name),
  CHECK ((approved_by IS NULL) = (approved_at IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_integration_mcp_bindings_connection
  ON integration_mcp_tool_bindings(connection_id, discovered_at DESC);
CREATE INDEX IF NOT EXISTS idx_integration_mcp_bindings_review
  ON integration_mcp_tool_bindings(trust_status, approved_at);

COMMENT ON TABLE integration_mcp_tool_bindings IS
  'Untrusted remote MCP tool metadata bound to one connection. Execution requires President review, integration_permissions and integration_grants.';

COMMIT;
