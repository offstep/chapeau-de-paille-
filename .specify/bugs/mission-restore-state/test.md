# Bug Verification: Mission restore loses the previous state

- **Slug**: mission-restore-state
- **Tested**: 2027-01-01
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

The pure restoration-state tests pass and confirm that valid previous states are preserved, while a cancelled in-progress mission returns to proposed rather than becoming stuck. The full archive/delete/restore transaction has not yet been exercised against a migrated database.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Previous status preservation | GitHub Actions: `test` job | pass | Covers draft, proposed, approved, blocked, completed, failed, cancelled, and archived. |
| In-progress safety | GitHub Actions: `test` job | pass | A previous in-progress state maps to proposed because work items/runs are cancelled. |
| Fallback behavior | GitHub Actions: `test` job | pass | Missing or invalid audit state falls back to completed/proposed based on result text. |
| Regression suite | GitHub Actions: `test` job | pass | 198 tests, 198 passed, 0 failed. |
| Database transition integration | Not run | not-run | Requires migration and transactional DB integration; no production writes were made. |

## Output Excerpts

```text
# tests 198
# pass 198
# fail 0
```

## Residual Risks

- The audit lookup and restore update need an integration test against a migrated database.
- Restoring a previously in-progress mission intentionally does not revive cancelled orchestration runs or work items.

## Recommendation

Hold final verification until a staging database with migration 028 applied confirms archive, soft-delete, and restore end-to-end. No production data should be changed during this validation.
