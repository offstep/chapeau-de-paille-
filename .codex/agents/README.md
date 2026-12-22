# Codex project subagents — Chapeau de Paille

This directory contains **14 curated Codex subagents** selected from [VoltAgent/awesome-codex-subagents](https://github.com/VoltAgent/awesome-codex-subagents).

## Installed agents

| Agent | Intended use |
|---|---|
| `frontend-developer` | Scoped frontend implementation and UI bug fixes |
| `node-specialist` | Node.js runtime, async behavior, APIs and workers |
| `devops-engineer` | CI, deployment pipelines and environment configuration |
| `security-auditor` | Read-only security review |
| `reviewer` | Read-only PR review and regression analysis |
| `test-automator` | Automated tests and regression coverage |
| `debugger` | Read-only root-cause investigation |
| `postgres-pro` | Read-only PostgreSQL schema, query and operational review |
| `llm-architect` | Read-only LLM, tool-use and agent workflow architecture review |
| `mcp-developer` | MCP servers, clients and tool integrations |
| `agent-organizer` | Read-only delegation and subagent task decomposition |
| `codebase-orchestrator` | Read-only repository analysis and approval-gated refactor proposals |
| `ai-governance-auditor` | Read-only AI governance and control review |
| `eval-engineer` | Read-only evaluation design for prompts, tools and agent workflows |

## Why this is a curated installation

The upstream project currently contains 179 agent definitions across 13 categories. Chapeau de Paille intentionally activates only these 14 roles to avoid duplicate responsibilities and preserve the project's principle of a lean agent structure. Additional agents can be proposed when a demonstrated need exists.

## How to use

These are **Codex subagents**, not skills. Codex discovers project-specific definitions from `.codex/agents/*.toml`. Delegate explicitly in a task, for example:

```text
Ask the node-specialist subagent to inspect the Node.js request lifecycle and report the smallest safe fix.
```

Codex subagents do not automatically spawn merely because their files exist. Refresh the Codex session if it does not detect newly added definitions.

## Model and permission policy

- Upstream `model` and `model_reasoning_effort` fields were omitted so model selection inherits from the parent Codex session.
- Upstream `sandbox_mode` hints were omitted. The parent session is the authority for actual filesystem, network, tool and approval permissions.
- Read-only roles state their non-editing intent in their instructions, but enforceable restrictions must be set by the parent session.
- Every agent includes a Chapeau de Paille governance overlay. The project constitutions and the President's approval authority remain superior.
- No agent may merge, deploy, mutate production, spend funds, or perform irreversible/external actions without explicit authorization.

## Provenance and updates

- Upstream repository: https://github.com/VoltAgent/awesome-codex-subagents
- Source commit: `89cb1ca1e22d3576f0e995d223c18d40126e2dbc`
- Upstream license: MIT; retained in [LICENSE.txt](LICENSE.txt).
- Upstream agent paths are recorded in the feature specification: [spec.md](../../specs/003-install-codex-subagents/spec.md).

Review upstream changes and re-run the project's governance checks before updating these vendored definitions. Do not bulk-sync the full upstream collection.
