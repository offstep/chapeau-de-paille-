---
name: speckit-implement
description: Implement an approved Spec Kit task list incrementally, with tests and governance checks.
---

# Spec Kit — Implement

Execute `tasks.md` in the feature directory.

1. Confirm spec and plan are approved and read the constitution and relevant source files.
2. Work in dependency order; do not skip tasks or claim unchecked tasks are complete.
3. Add or update regression tests before changing behavior where feasible.
4. Keep changes minimal and within scope. Never expose secrets, bypass authorization, or expand agent permissions without approval.
5. For financial, external, irreversible or production operations, stop at the approval boundary; do not execute them.
6. Run targeted tests after each coherent change, then `npm run check` and `npm test`.
7. Mark tasks complete only with actual verification evidence. Report failures and blockers honestly.
