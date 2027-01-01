# Bug Fix: Mission execution and lifecycle regressions

- **Slug**: mission-runtime-lifecycle
- **Fixed**: 2027-01-01
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

The patch now allows custom-provider mission inference to pass the application's own rate limiter, aligns the production database status constraint with the archive/soft-delete API, and preserves a reversible restore path. The mission composer displays exact model IDs; no provider model is hardcoded or substituted.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/security/integration-rate-limit.mjs` | modified | Allows `direct` as a separate action bucket; existing 8-per-minute limit is unchanged. |
| `test/integration-rate-limit.test.mjs` | modified | Tests direct bucket isolation and rejects unknown actions/invalid contexts. |
| `test/mission-provider-runtime.test.mjs` | modified | Adds custom-provider runtime tests for direct rate-limit invocation, successful dispatch, and rejection of a model ID absent from the live catalog. Uses production-shaped custom connection IDs and mock credentials. |
| `migrations/028_mission_lifecycle_statuses.sql` | added | Expands the status constraint to include `archived` and `deleted`; does not delete or rewrite mission rows. |
| `test/mission-lifecycle-migration.test.mjs` | added | Guards the migration against omitting lifecycle states or introducing destructive row/table operations. |
| `src/application/command-center-service.mjs` | modified | Allows restoring a soft-deleted mission and records that fact in the audit event. |
| `src/server.mjs` | modified | Adds explicit `include_deleted=true` retrieval; default API listing continues to hide deleted rows. |
| `dashboard-integration/overrides/src/services/http.ts` | modified | Supports explicitly requesting deleted missions. |
| `dashboard-integration/overrides/src/pages/Missions.tsx` | modified | Adds deleted status/filter and restore action; displays exact model ID with the friendly label. |
| `dashboard-integration/overrides/src/pages/Missions.test.tsx` | modified | Tests exact model identifier display. |
| `.specify/bugs/mission-runtime-lifecycle/assessment.md` | added | Spec Kit bug assessment and evidence record. |

## Tests Added or Updated

- `test/integration-rate-limit.test.mjs` — direct mission action is accepted in its own bucket; unknown actions and invalid contexts remain rejected.
- `test/mission-provider-runtime.test.mjs` — custom provider reaches adapter execution after the direct limiter, and an unavailable model ID is rejected before dispatch.
- `test/mission-lifecycle-migration.test.mjs` — lifecycle states are included and the migration contains no destructive row/table operation.
- `dashboard-integration/overrides/src/pages/Missions.test.tsx` — friendly model name retains the exact provider ID.

## Local Verification

- GitHub Actions on the earlier implementation commit: test suite passed (193 tests, 0 failures), dashboard build passed, and combined build passed.
- A new CI run was triggered after adding the custom-provider runtime regression tests. Its final result is recorded in `test.md` after completion.
- Production database was inspected read-only: `missions_status_check` still contains only the pre-lifecycle states. The migration has not been applied.
- No live APInex request was sent and no existing mission was modified.

## Deviations from Assessment

- The model-ID mismatch was not established as a backend persistence defect. Source inspection shows the composer submits `selectedModel` as `ai_model`, and the runtime checks that exact ID against the provider's live model list. The change therefore improves label transparency and adds a guard test rather than forcing a guessed model.
- Added a focused custom-provider runtime test after assessment to exercise the complete path through the limiter and adapter, rather than testing the limiter function alone.

## Follow-ups

- Apply migration 028 before enabling archive/soft-delete lifecycle actions in production.
- Re-run the original APInex mission with the model ID selected from the live APInex catalog.
- Verify archive, soft-delete, and restore against staging or production after migration.
