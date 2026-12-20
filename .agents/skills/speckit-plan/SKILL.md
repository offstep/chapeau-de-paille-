---
name: speckit-plan
description: Produce an implementation plan grounded in the existing Chapeau de Paille architecture and project constitution.
---

# Spec Kit — Plan

Create `plan.md` and supporting research / data-model / contract documents in the feature directory.

1. Read the approved `spec.md`, `.specify/memory/constitution.md`, `docs/constitution.md`, and relevant source modules.
2. Preserve the current Node.js ES module architecture and existing domain/application/http/infrastructure/repository boundaries unless evidence justifies change.
3. Research unknowns and record decisions, alternatives and rationale.
4. Identify exact files, data changes, API contracts, permission checks, audit events, dependencies, operational risks and rollback.
5. Define a test strategy using the existing Node test runner.
6. Run a constitution gate. Flag conflicts; never resolve reserved governance conflicts by assumption.
7. Do not implement code during planning.
