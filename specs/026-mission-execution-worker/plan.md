# Implementation Plan: Controlled Mission Execution Worker

## Architecture

- A dedicated cron-style HTTP route authenticates with `ORCHESTRATION_WORKER_TOKEN` before normal user authentication.
- The application service claims one queued run/work item in a database transaction with `FOR UPDATE ... SKIP LOCKED`.
- Eligibility checks require an active agent, a live runtime identity or service credential, enabled global usage, an enabled per-agent budget, and the configured model in the allow-list.
- Paid inference is delegated to `runOpenAiForAgent` only when `ORCHESTRATION_PROVIDER=openai` is explicitly configured, preserving reservation, idempotency, pricing, and settlement.
- The database reservation function revalidates the active agent and its runtime identity/credential under row locks, then checks the mission's optional positive USD budget under a mission row lock, counting both outstanding reservations and settled usage across all agents.
- An advisory transaction lock serializes claims; the first release permits only one active paid mission at a time.
- A successful single-step text result completes the work item, run, and mission in one transaction and emits an audit event.
- Orchestration run cost storage is widened to six decimal places so micro-USD charges are not rounded to zero.
- Ambiguous provider outcomes are quarantined as blocked; no retry is attempted.

## Configuration

- `ORCHESTRATION_WORKER_TOKEN`: dedicated random secret, minimum 32 characters.
- `ORCHESTRATION_PROVIDER`: required explicit provider identifier; there is no fallback provider.
- `ORCHESTRATION_DEFAULT_MODEL`: model identifier for the explicitly selected provider.
- `OPENAI_API_KEY` and `OPENAI_MODEL_PRICING_JSON` are required only when `ORCHESTRATION_PROVIDER=openai`.
- Existing global AI enablement and per-agent model/budget settings remain authoritative.

## Safety

- No production secret is created or configured by this change.
- No worker is scheduled automatically.
- No provider request occurs until the authenticated worker endpoint is invoked and a fully eligible work item is claimed.
- The initial implementation is text-only and does not execute tools or external actions.
