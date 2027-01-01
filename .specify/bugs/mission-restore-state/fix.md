# Bug Fix: Mission restore loses the previous state

- **Slug**: mission-restore-state
- **Fixed**: 2027-01-01
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

Restore now reads the most recent archive/delete audit event and restores the recorded previous status. A prior `in_progress` status is normalized to `proposed` because its execution run and work items were cancelled during archive/delete.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `src/application/command-center-service.mjs` | modified | Adds `restoredMissionStatus` and reads `audit_events.after_state.previousStatus` before restoring. |
| `test/mission-lifecycle-state.test.mjs` | added | Covers preservation of valid statuses, safe handling of in-progress, and fallback behavior. |

## Tests Added or Updated

- `test/mission-lifecycle-state.test.mjs` — previous `draft`, `blocked`, `failed`, `completed`, and other valid statuses are preserved; `in_progress` is safely normalized.

## Local Verification

- The new test is included in the pull request's GitHub Actions suite; final CI result is pending.
- No production records or audit events were modified.

## Deviations from Assessment

- None.

## Follow-ups

- Validate archive/delete/restore transitions against a migrated staging database. Do not reactivate cancelled orchestration runs as part of restore.
