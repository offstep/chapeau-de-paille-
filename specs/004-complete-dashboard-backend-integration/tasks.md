# Tasks: Complete Dashboard ↔ Backend Integration

**Prerequisites**: approved [spec.md](./spec.md) and reviewed [plan.md](./plan.md).

## Phase 0 — Baseline and complete archive inventory

- [ ] T001 Confirm branch head, inspect current workflows and rerun baseline backend/dashboard checks.
- [ ] T002 Extract `chapeau-command-center.zip`; inventory every screen, subview, form, action, type, status enum and service method.
- [ ] T003 Create and review a screen-to-endpoint matrix covering all navigation destinations and archive subviews.
- [x] T004 Inventory live Neon tables and compare them with the screen entities. Confirmed existing operational, governance, finance and wallet tables; confirmed no public `skills`, `companies` or integration-connection tables. Evidence: Neon `get_database_tables` and `describe_table_schema` read-only inspection on branch `br-frosty-firefly-bj29bohi`.

## Phase 1 — API and persistence foundation

- [ ] T005 Define shared request/response contracts, validation conventions and consistent API error format.
- [ ] T006 Add reusable server-side audit recording for covered mutations; test actor and metadata redaction.
- [ ] T007 Add repository and HTTP test helpers for Neon-backed CRUD and authorization.
- [ ] T008 Define role/action matrix for every screen operation; flag any new delegation requiring explicit presidential approval.
- [ ] T009 Add only the reviewed, additive Neon migrations required by confirmed schema gaps.

## Phase 2 — Core administration and organisation (US1, US2, US6)

- [ ] T010 Add regression tests for organizational unit listing, hierarchy and permitted mutations.
- [ ] T011 Implement organisation endpoints and bind the Organisation screen.
- [ ] T012 Test user listing, role assignment, suspension/status handling and self-elevation denial.
- [ ] T013 Bind user administration and settings screens to persisted backend data.

## Phase 3 — Operational resources (US1, US2)

- [ ] T014 Add tests and APIs for agents, including status, capabilities, unit assignment and permitted updates.
- [ ] T015 Add tests and APIs for skills and bind the Skills screen.
- [ ] T016 Add tests and APIs for missions, including status transitions, priorities, ownership and due dates.
- [ ] T017 Add tests and APIs for staffing requests and bind related mission/organisation workflows.
- [ ] T018 Add tests and APIs for opportunities, evaluation data and allowed state transitions.
- [ ] T019 Add tests and APIs for companies only if the inspected frontend requires a durable company entity.
- [ ] T020 Bind Agents, Missions and Companies screens; verify create/edit/list/detail workflows survive reload.

## Phase 4 — Governance, wallet and reporting (US1, US3, US5)

- [ ] T021 Complete decisions list/detail/approve/reject flows with presidential-only enforcement and required rationale.
- [ ] T022 Bind wallet overview and request/review/execution flows while preserving explicit financial approval and confirmation.
- [ ] T023 Bind opportunity submission and daily briefing generation to their existing backend use cases.
- [ ] T024 Bind finance and reports screens to persisted reports and finance analytics without cross-currency aggregation.
- [ ] T025 Add activity API backed by audit events with role-aware visibility and stable pagination/filtering.
- [ ] T026 Verify every covered mutation writes audit evidence and every displayed metric has a documented source.

## Phase 5 — Integrations (US4)

- [ ] T027 Inventory provider types, OAuth/API-key/MCP forms, tool permissions and grant actions from the archive.
- [ ] T028 Design server-only credential storage and provider configuration; confirm available secret-management capability.
- [ ] T029 Add tests for integration catalog, connection lifecycle, permission/grant enforcement and secret redaction.
- [ ] T030 Implement only provider flows with real configuration and verifiable handshakes; unavailable providers remain explicitly unconfigured.
- [ ] T031 Bind Integrations screen and test success, failure, revocation, timeout and retry behavior.

## Phase 6 — Frontend end-to-end binding (US1–US6)

- [ ] T032 Restore all actual page components and route destinations without redesigning the supplied frontend.
- [ ] T033 Connect every existing screen service method to a matching implemented backend route.
- [ ] T034 Connect forms, filters, pagination, details, status transitions and action confirmations.
- [ ] T035 Add loading, empty, validation, forbidden, unauthorized, offline and retry states to every screen.
- [ ] T036 Remove demo fallbacks, inert controls and placeholder success notifications from production flows.
- [ ] T037 Verify each screen's read/write state against persisted Neon data after reload.

## Phase 7 — Full verification and release readiness

- [ ] T038 Run all backend unit, repository, HTTP, authorization and migration tests.
- [ ] T039 Run frontend API contract tests, TypeScript typecheck and production build.
- [ ] T040 Scan built frontend assets and logs for database/provider secrets and sensitive payloads.
- [ ] T041 Perform end-to-end smoke tests for all navigation destinations and representative roles.
- [ ] T042 Update API, database, architecture and operational documentation; record evidence against every acceptance criterion.
- [ ] T043 Review complete diff, unresolved prerequisites, rollback plan and deployment quota; request explicit production release authorization.

## Dependencies and completion

- T002–T004 must finish before finalizing schema and route contracts.
- T005–T009 are prerequisites for module implementation.
- Module phases may proceed in parallel only after shared contracts, audit conventions and role matrix are agreed.
- Integrations (T027–T031) depend on identifying available provider credentials/secret storage; no mock connection is acceptable.
- T043 is a release gate, not an automatic deployment instruction.
- Completion requires all applicable tasks checked with test evidence. A blocked external provider must be named with its exact prerequisite; it must not be reported as a completed integration.
