# Bug Verification: Mission execution and lifecycle regressions

- **Slug**: mission-runtime-lifecycle
- **Tested**: 2027-01-01
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: partial

## Summary

The automated regression suite confirms that custom-provider mission execution passes the direct rate-limit path, exact model IDs are validated, and the lifecycle migration includes the required statuses without destructive row/table operations. The dashboard and combined frontend build pass. The original live APInex mission has not been re-run and migration 028 has not been applied to production, so end-to-end production verification remains outstanding.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Custom-provider execution path | GitHub Actions: `test` job | pass | Mock custom provider confirms direct rate-limit query is reached and adapter dispatch succeeds. |
| Unknown model ID | GitHub Actions: `test` job | pass | Runtime returns 409 before provider dispatch when ID is absent from live model catalog. |
| Rate-limit behavior | GitHub Actions: `test` job | pass | `direct` uses its own bucket; unknown actions and invalid contexts remain rejected. |
| Lifecycle migration | GitHub Actions: `test` job | pass | All existing statuses plus `archived` and `deleted` are asserted; destructive SQL patterns are rejected. |
| Regression suite | GitHub Actions: `test` job | pass | 198 tests, 198 passed, 0 failed. |
| Dashboard integration | GitHub Actions: `dashboard` job | pass | Typecheck, dashboard tests/build, and static output/secret-boundary checks passed. |
| Combined frontend build | GitHub Actions: `build` job | pass | City and command-center builds and homepage verification passed. |
| Live APInex reproduction | Not run | not-run | No live provider request was sent; the mock verifies application dispatch only. |
| Production migration and archive/restore | Read-only Neon schema inspection | skipped | Production constraint still excludes the lifecycle states; migration must be applied after approved merge/deploy. |

## Output Excerpts

```text
# tests 198
# pass 198
# fail 0
```

GitHub checks for the tested commit:
- `test`: success
- `dashboard`: success
- `build`: success

## Residual Risks

- APInex may still reject a real request for provider-side reasons after the local rate-limit defect is fixed.
- The production database still has the old mission status constraint until migration 028 is applied.
- The intended APInex model ID has not been confirmed from the user's live provider catalog.
- Lifecycle API transitions and state restoration have not yet been exercised against a migrated database.

## Recommendation

Hold production release until the PR is approved and merged, migration 028 is applied, and a real APInex mission is launched using a model ID selected from the live catalog. After that, verify archive, soft-delete, and restore against the migrated database. Do not mark this bug fully verified based on mock tests alone.
