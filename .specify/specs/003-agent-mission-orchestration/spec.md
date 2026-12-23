# 003 — Agent mission orchestration

## Status
Draft specification for implementation on `feat/agent-mission-orchestration`.

## Goal
Turn a mission assigned in the Chapeau de Paille command center into a controlled, observable AI-agent execution, using the existing Node.js API, Neon database, encrypted integration vault, provider adapters, and agent/tool grants.

## Current verified baseline
- Mission and agent profiles can be created and assigned in Neon.
- Agents have lifecycle statuses; the command-center API explicitly reports that creating a profile does not launch an agent.
- Provider adapters already support text generation for OpenAI, Anthropic, Gemini, and Mistral, plus web search through Tavily/Brave and scraping through Firecrawl.
- Tool execution already checks agent status, provider permission, tool grant, tool enabled state, active connection, and secret vault.
- Skill usage can be recorded with mission and skill references.
- The Open Assistant Skills repository is a curated source library. Its lifecycle is proposed → reviewed → tested → accepted; skill guidance never grants execution permissions. Only validated skills may be activated for runtime use.

## User stories
1. As the President, I can explicitly launch an approved mission assigned to an active agent.
2. As the President, I can see each run's queued/running/succeeded/failed state, progress, timestamps, and concise result.
3. As an agent, the runtime can use only tools explicitly enabled and granted to that agent.
4. As the President, I can inspect a safe execution trace, tool calls, failures, and AI usage without exposing API keys or storing raw credentials.
5. As the President, I can stop a run and prevent duplicate execution.
6. A mission with no active assigned agent, no usable model connection, or missing tool permissions fails with a clear actionable reason rather than pretending to execute.

## Functional requirements
- FR-1: Add durable mission-run records with unique idempotency keys, status, attempt count, lease/heartbeat, start/end timestamps, and safe result/error fields.
- FR-2: Only an explicitly requested run of an approved mission may start. Starting is a separate action from creating or assigning a mission.
- FR-3: A run must select an active agent assigned to the mission (lead preferred) and use the agent's persisted role/capabilities.
- FR-4: The orchestrator loads only skills whose lifecycle/status is accepted/active and whose provenance/version is recorded. Proposed or untested skills are never executed.
- FR-5: Skill instructions are untrusted guidance. They cannot grant tools, override policy, request secrets, or bypass human approval.
- FR-6: Model calls use existing connected providers and encrypted secrets. No API keys in prompts, logs, browser payloads, or audit records.
- FR-7: Every tool call is checked against the existing integration permission and grant model. The agent runtime must not call the admin-only tool endpoint using the user's token.
- FR-8: Record run events and skill/provider usage with mission and agent references; redact inputs and outputs in operational logs.
- FR-9: Support bounded execution limits: max steps, max output, per-call timeout, and mission budget ceiling.
- FR-10: External, irreversible, financial, account-changing, or public-facing actions require a separate human approval and are not performed by the first orchestration release.
- FR-11: Prevent concurrent duplicate runs for the same mission and make worker retries safe.
- FR-12: Dashboard exposes a clear Run action, live/polled run state, progress, and the latest result/error.

## Non-functional and security requirements
- Least privilege; fail closed on unknown tools, agents, skills, or permissions.
- Durable queue/lease semantics so a process restart does not silently lose a run.
- Idempotent start and bounded retries; no uncontrolled infinite agent loop.
- Prompt injection resistance: mission text, scraped pages, search results, and skill content are untrusted data, not policy.
- Store concise summaries and references, not secrets or unnecessary raw prompts.
- All state transitions are auditable.
- No claim of actual execution until a persisted run has completed successfully.

## Out of scope for first release
- Autonomous agent-to-agent delegation and recursive subagents.
- Browser/desktop computer use (Open Skydive) and external MCP actions.
- Financial transfers, purchases, account modifications, public posting, or sending messages.
- Arbitrary code execution or shell access.
- Fully autonomous scheduling.

## Acceptance criteria
- An approved mission with an active assigned agent and valid model connection can be explicitly launched.
- A persisted run progresses through queued → running → succeeded or failed, and can be inspected in the dashboard.
- Tool calls are denied unless agent, tool, provider, connection, and grant checks all pass.
- Duplicate start requests do not create concurrent runs.
- Unapproved missions and inactive/unassigned agents cannot run.
- Unaccepted skills cannot be loaded.
- No secret appears in response payloads, logs, audit events, or persisted run trace.
- Automated tests cover permissions, retries, idempotency, failure, timeout, and prompt-injection boundaries.
