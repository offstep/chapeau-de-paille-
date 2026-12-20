---
name: speckit-tasks
description: Convert an approved Chapeau de Paille specification and plan into ordered, verifiable implementation tasks.
---

# Spec Kit — Tasks

Create `tasks.md` from the approved `spec.md` and `plan.md`.

1. Group tasks by user story and priority; make P1 deliverable independently where possible.
2. Give each task a stable sequential ID, exact file path, dependency and verification command/evidence.
3. Include tests before implementation, plus security, authorization, audit, migration, documentation and rollback tasks when relevant.
4. Mark `[P]` only when tasks touch independent files and have no unresolved dependency.
5. Separate actions requiring human or presidential approval from ordinary engineering tasks.
6. Do not start implementation.
