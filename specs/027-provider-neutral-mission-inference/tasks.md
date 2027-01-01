# Tasks: Provider-Neutral Mission Inference

- [ ] Inspect and document the current mission, integration connection, secret vault and AI reservation schemas.
- [ ] Add explicit per-mission provider connection/model selection with President/manager authorization.
- [ ] Add migration for provider-aware reservation metadata and immutable pricing snapshots.
- [ ] Update reservation SQL to enforce active agent identity, global enablement, agent allow-list, agent budget and positive mission budget for every provider.
- [ ] Add provider/model-scoped server-side pricing validation and canonical allow-list keys.
- [ ] Implement provider-neutral idempotent inference gateway using the existing adapter registry.
- [ ] Normalize provider usage variants and settle actual costs from the reservation pricing snapshot.
- [ ] Quarantine missing-usage, ambiguous transport and settlement failures without automatic retry.
- [ ] Update mission worker to use persisted mission selection; remove environment-level provider defaults.
- [ ] Add explicit provider/model selection to mission UI; no preselected provider.
- [ ] Add migration, adapter, gateway, API, worker and UI tests.
- [ ] Run full CI and independent security review.
- [ ] Exercise one deliberately low-budget mission in non-production.
- [ ] Obtain explicit approval before production migration, secret provisioning, merge or deployment.
