# Tasks: Controlled Mission Execution Worker

- [x] Define the bounded, text-only worker acceptance criteria and threat boundaries.
- [x] Add a dedicated worker token validator using constant-time comparison.
- [x] Claim one eligible queued work item transactionally with row locking and serialize paid work to one active mission.
- [x] Reuse the existing AI gateway for per-agent budget reservation, model allow-list, idempotency and usage settlement.
- [x] Revalidate agent status and runtime identity at reservation time.
- [x] Enforce each mission's optional positive budget atomically across all assigned agents while keeping the global ceiling unlimited.
- [x] Record success, failure and blocked reconciliation states in mission/run/work-item records and audit events.
- [x] Preserve six-decimal USD precision for recorded run costs.
- [x] Add tests for token validation, prompt boundaries, idle queue behavior and absence of an implicit OpenAI provider.
- [x] Wire the dedicated worker route and pass the full CI suite on the PR head.
- [ ] Configure worker secret and model in the hosting environment (operator action).
- [ ] Add custom-provider mission execution only after provider-specific cost estimation and settlement are supported.
- [ ] Obtain independent security review of worker authentication and queue claiming.
- [ ] Exercise a real mission in a non-production environment with a deliberately low per-agent budget.
