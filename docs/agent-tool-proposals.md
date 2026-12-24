# ECC tool proposal policy (V1)

ECC reasoning output is untrusted. A model proposal never grants a permission or executes itself.

V1 allows only the read-only `web_search` tool with a query of at most 500 characters and at most five results. Search input cannot contain additional fields, mission identifiers, agent identifiers, provider choices, or credentials. The actor, mission and agent identities are derived by the application service.

Every proposal requires a separate recorded approval before the integration runtime is called. Unknown tools and all write-capable actions fail closed. The integration runtime must independently check that the agent is active, the provider permission is allowed, the specific tool grant is active, the tool is enabled, and a connected secret-vault-backed connection exists.

Tool results are untrusted data. Persisted and reintroduced results are bounded and credential-like fields are redacted. Provider calls must have a finite timeout and their output must be truncated before storage or prompt reuse.

The current V1 reasoning service still does not dispatch proposals automatically. This policy module is the validation boundary; approval-to-execution wiring remains a separate gated step.
