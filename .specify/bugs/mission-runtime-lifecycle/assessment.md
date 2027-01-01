# Bug Assessment: Mission execution and lifecycle regressions

- **Slug**: mission-runtime-lifecycle
- **Created**: 2027-01-01
- **Source**: Pasted production incident details and read-only repository/database inspection
- **Verdict**: valid
- **Severity**: high

## Report

A mission launched with the APInex custom provider failed with `Contexte de limitation de fréquence invalide.` The recorded provider error was misleading: the custom provider request was rejected by the application's own rate limiter before adapter execution. Separately, archive and soft-delete operations use mission statuses that the production database constraint does not accept. A mission also recorded `gpt-6.3-astra` where the user expected another provider model; the available evidence does not yet establish whether this came from a UI selection error or the user's actual selection.

## Symptom

- A custom-provider mission cannot reach APInex because the runtime requests the `direct` rate-limit action, while the limiter only accepts `test` and `models`.
- Archiving or soft-deleting a mission can fail at the database boundary because `missions_status_check` currently allows only the pre-lifecycle states.
- The mission composer displays model names without always making the exact provider model ID obvious. The backend stores and validates the exact ID it receives, so the recorded `gpt-6.3-astra` value alone does not prove backend substitution.

## Reproduction

1. Launch a mission using an active custom-provider connection.
2. The worker calls `runConnectedProviderForAgent`, which invokes `enforceIntegrationRateLimit(... action: "direct")`.
3. The limiter rejects the context before `adapter.execute` is reached.
4. Attempt to archive or soft-delete a mission on the production database whose status check still excludes `archived` and `deleted`.

The first path is directly established by source control flow and the recorded failed mission. The database constraint was inspected read-only; no production write or destructive reproduction was performed.

## Suspected Code Paths

- `src/security/integration-rate-limit.mjs` — validates the action allowlist.
- `src/ai/connected-provider-runtime.mjs::runConnectedProviderForAgent` — sends `action: "direct"` for custom-provider mission inference.
- `test/integration-rate-limit.test.mjs` — unit coverage for limiter action handling.
- `migrations/028_mission_lifecycle_statuses.sql` — expands the mission status check.
- `src/application/command-center-service.mjs` — archive, restore, and soft-delete state transitions.
- `src/server.mjs` and `dashboard-integration/overrides/src/services/http.ts` — include-deleted listing path required for restore.
- `dashboard-integration/overrides/src/pages/Missions.tsx` — model selection and lifecycle controls.

## Root Cause Hypothesis

**Confidence: high** for the rate-limit and database-constraint failures. The runtime's `direct` action is absent from the limiter allowlist, and the live database's `missions_status_check` explicitly excludes `archived` and `deleted`. **Confidence: low** that the model ID discrepancy is a persistence defect: the composer sends `selectedModel` as `ai_model`, and the runtime rejects a model ID not present in the provider's live model list. The observed stored ID should therefore be treated as a selection/visibility question until the exact UI choice and provider catalog are captured.

## Proposed Remediation

**Preferred**:
- Permit `direct` as an explicit rate-limit action, retaining action-specific buckets and the existing per-minute ceiling.
- Add a migration that expands the status constraint to include `archived` and `deleted` without deleting or rewriting mission rows or audit history.
- Make deleted missions explicitly retrievable for restore while keeping them hidden from the default list.
- Ensure restore is permitted for soft-deleted rows and writes an audit event.
- Show exact provider model IDs alongside friendly labels; do not hardcode a model or silently substitute a provider default.

**Files likely to change**:
- `src/security/integration-rate-limit.mjs`
- `test/integration-rate-limit.test.mjs`
- `migrations/028_mission_lifecycle_statuses.sql`
- `test/mission-lifecycle-migration.test.mjs`
- `src/application/command-center-service.mjs`
- `src/server.mjs`
- `dashboard-integration/overrides/src/services/http.ts`
- `dashboard-integration/overrides/src/pages/Missions.tsx`
- `dashboard-integration/overrides/src/pages/Missions.test.tsx`

**Tests to add or update**:
- Direct mission execution is accepted and isolated from the `test`/`models` buckets.
- Unknown actions and invalid contexts remain rejected.
- Migration includes the two lifecycle statuses and does not delete mission/history data.
- Soft-deleted missions are retrievable only through the explicit include-deleted path and can be restored.
- Model labels preserve and expose the exact provider model identifier.

## Risks & Considerations

- The database migration must run before lifecycle API operations are enabled in production.
- The rate limiter must retain per-action isolation and existing request limits.
- Restoring a deleted mission must not erase its audit or orchestration history.
- The original APInex end-to-end reproduction has not yet been re-run after the fix; CI alone cannot establish provider connectivity.
- The actual APInex model catalog and user's intended selected model remain unverified. Never substitute a guessed model ID.

## Open Questions

- [NEEDS CLARIFICATION: Which exact model ID did the user select in the mission composer when the failed mission stored `gpt-6.3-astra`?]
- [NEEDS CLARIFICATION: After deployment and migration, does a live APInex mission complete successfully with the intended model?]
