---
name: speckit-converge
description: Audit the implementation against the feature specification, plan, tasks and constitution; append traceable remaining work.
---

# Spec Kit — Converge

Assess the current code against `spec.md`, `plan.md`, `tasks.md` and both constitutions.

1. Verify actual code and test behavior; task checkboxes are not evidence.
2. Classify gaps as missing, partial, contradictory or unrequested; assign severity and cite file-level evidence.
3. Do not rewrite or delete existing tasks. Append a numbered convergence phase containing only remaining work.
4. If no gaps remain, leave `tasks.md` unchanged and report convergence.
5. Never change the specification or plan to conceal implementation gaps.
6. Report test results and residual risks.
