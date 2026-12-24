# Implementation Plan — Mission launch workflow

## Current-state findings
- The existing workspace API supports mission create/update and a separate Prime Minister route action.
- The current dedicated Missions form persists status `proposed`; it does not start an execution.
- The existing ECC reasoning-engine work is an unmerged draft PR and is OpenAI-only in its first implementation. It cannot be assumed to be deployed or available on `main`.
- The integration center stores provider connections and encrypted secrets, but a successful connection test and model catalog/allowlist must be verified server-side before launch.

## Architecture
1. **Mission UI**: one creation/edit modal with pole, provider and model selectors; live status/history view; launch and stop controls.
2. **Provider/model catalog API**: return only connected, successfully tested providers and server-allowlisted models. Never expose credentials.
3. **Mission launch API**: validate mission, pole, provider, model, budgets and authorization; create an idempotent durable execution record.
4. **Provider-neutral inference gateway**: dispatch only through the selected connected provider's adapter and encrypted vault secret. Explicitly reject unsupported provider/model combinations; no hidden fallback.
5. **Orchestration**: Prime Minister confirms/uses selected pole; pole director selects agents/specialists by capability, workload and permissions. Under the President's existing delegation, the director can activate required standby ECC profiles without a separate approval for every profile; this never grants new tools or permissions.
6. **Durable execution**: worker/queue semantics, persisted events/steps, leases/heartbeats, bounded retries, stop requests and terminal result.
7. **Progress API**: status + event history + output + usage/cost, polled by the UI or streamed only where supported.
8. **Governance**: preserve provider/tool grants, approval gates, idempotency, audit and budget limits.

## Delivery sequence
- Phase A: inspect main, existing migrations, provider adapters, vault, usage accounting, mission/pole schemas and the open ECC runtime PR. Reconcile the draft engine with the approved orchestration spec before reusing it, including removing per-profile Presidential approval where the director's existing delegation already authorizes staffing.
- Phase B: approve the detailed API/data contract and migration plan; add provider/model catalog and durable mission-run records.
- Phase C: implement provider-neutral gateway and bounded execution with tests for Anthropic and OpenAI adapter selection; do not make real calls in CI.
- Phase D: implement mission form, launch/stop actions, live status and results.
- Phase E: CI, preview end-to-end tests with mocked providers and no production data mutation.
- Phase F: ask separately before production migration, feature-flag activation or any real billable Claude/OpenAI call.

## Security and correctness constraints
- Never send provider keys to the browser.
- Never accept provider/model values without server-side allowlist checks.
- Never silently switch provider/model.
- Never call a provider before launch authorization, budget reservation and idempotency checks.
- A launch response is “accepted/queued”, not “completed”.
- Do not deploy or run real billable missions during implementation.
