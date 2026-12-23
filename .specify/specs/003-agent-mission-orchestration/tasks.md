# Tasks — Agent mission orchestration

- [ ] T001 Audit current mission, agent, integration, skills, and usage schemas and document exact constraints.
- [ ] T002 Define run state machine, idempotency, retry, lease, and cancellation rules.
- [ ] T003 Add migration for durable mission runs and execution events.
- [ ] T004 Add unit tests for state transitions, eligibility, budget and concurrency rules.
- [ ] T005 Implement accepted-skill resolver with provenance/hash checks.
- [ ] T006 Implement secure provider/tool invocation as agent identity, reusing adapters and grants.
- [ ] T007 Implement bounded model/tool orchestration loop and structured result contract.
- [ ] T008 Add API endpoints for run start, status, cancellation, and worker processing.
- [ ] T009 Add durable worker trigger and secret-protected internal route.
- [ ] T010 Add dashboard Run action, status polling, trace and result display.
- [ ] T011 Add integration tests for unauthorized tools, unaccepted skills, duplicate runs, timeout and retry.
- [ ] T012 Deploy preview and run non-destructive end-to-end verification.
- [ ] T013 Apply production migration and deploy worker only after explicit production confirmation.
- [ ] T014 Run a harmless production mission and verify persisted output and usage.
