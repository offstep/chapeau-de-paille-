# Bug Assessment: Mission restore loses the previous state

- **Slug**: mission-restore-state
- **Created**: 2027-01-01
- **Source**: Focused Spec Kit follow-up review of PR #84
- **Verdict**: valid
- **Severity**: medium

## Report

Reviewing the lifecycle patch showed that restore currently reconstructs state from whether `result.text` exists. That changes archived or soft-deleted missions to `completed` or `proposed`, even when their previous status was `blocked`, `failed`, `cancelled`, `draft`, or another valid state.

## Symptom

Archiving or soft-deleting a mission and restoring it does not faithfully restore its prior lifecycle state. In-progress work must not be marked in progress after its run/work items have been cancelled, but other prior states should be preserved.

## Reproduction

1. Create a mission with status `blocked` (or `failed`).
2. Archive or soft-delete it.
3. Restore it.
4. Observe the current implementation chooses `proposed` unless a result text exists, losing the prior state.

This is established by the restore code path; no production row was modified.

## Suspected Code Paths

- `src/application/command-center-service.mjs` — restore currently derives status only from `result.text`.
- `audit_events` — archive/delete audit records already capture `previousStatus`.
- `test/mission-worker-service.test.mjs` and lifecycle tests — add focused restoration-state coverage.

## Root Cause Hypothesis

**Confidence: high.** The lifecycle audit records the previous status, but the restore handler does not read that record. It uses a binary completed/proposed fallback, so the reversible action is not state-preserving.

## Proposed Remediation

**Preferred**:
- During restore, retrieve the most recent `mission.archived` or `mission.deleted` audit event and read `after_state.previousStatus`.
- Restore that status when it remains valid.
- If the prior status was `in_progress`, restore to `proposed` because the archive/delete path cancels the associated work and must not resurrect a stale running state.
- Keep the current completed/proposed fallback only when no lifecycle audit record exists.
- Add pure unit tests for restoration of blocked/failed/draft/completed states and safe normalization of in-progress.

**Files likely to change**:
- `src/application/command-center-service.mjs`
- `test/mission-lifecycle-state.test.mjs`

**Tests to add or update**:
- Prior `blocked`, `failed`, `draft`, and `completed` states are restored.
- Prior `in_progress` normalizes to `proposed`.
- Invalid/missing previous state falls back deterministically.

## Risks & Considerations

- Audit history is the source of truth; do not delete or rewrite audit events.
- The query must select only lifecycle events for the same mission.
- Do not reactivate cancelled orchestration runs or work items implicitly.

## Open Questions

- None for the safe implementation described above.
