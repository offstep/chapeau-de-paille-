# Feature Specification: Learning Academy Skill

**Branch**: `feat/learning-academy-skill-gpt6-20261228`  
**Date**: 2026-12-28  
**Status**: Draft  
**Owner / approving authority**: President

## Problem and desired outcome

Chapeau de Paille needs one designated AI learner that can study disciplines in alternating blocks, retain an auditable knowledge library, demonstrate competence through assessments, and improve its learning method through measured recursive review. The capability must be a reusable skill and must not create a school for every agent.

The first enrollment is Digital Marketing.

## Scope

### In scope
- A standalone Open Agent Skill for one learner.
- Alternating discipline workflow with a current discipline and rotation map.
- Structured lessons, practice, assessments, mastery criteria and spaced review.
- Durable knowledge, source, error and improvement records.
- Evidence-based recursive improvement with human approval for changes to governing instructions.
- Digital Marketing as the first curriculum.

### Out of scope
- Training all agents in Chapeau de Paille.
- Automatic fine-tuning or changing underlying LLM weights.
- Automatic changes to other agents, tools, permissions or prompts.
- Paid courses, subscriptions, live advertising, prospecting or external actions.
- A new runtime, database schema, dashboard or autonomous background scheduler.

## User stories and acceptance scenarios

### US1 — Single learner (P1)

As the President, I want one designated learner to be enrolled in a discipline, so that learning effort is concentrated and controlled.

- Given the skill is activated, when the learner profile is initialized, then exactly one learner identity is created.
- Given other agents exist, when the Academy operates, then it does not enroll or modify those agents.

### US2 — Structured alternating study (P1)

As the President, I want the learner to alternate between disciplines in bounded blocks, so that it develops broad knowledge without losing continuity.

- Given Digital Marketing is the initial enrollment, when the first study cycle starts, then a baseline diagnostic is run before lessons.
- Given a module is in progress, when it is not complete, then the learner does not switch disciplines mid-assessment.
- Given a block is complete, when the rotation advances, then progress and review obligations are saved before the next discipline is selected.

### US3 — Durable knowledge library (P1)

As the President, I want every claimed learning result to be traceable, so that knowledge can be reviewed and corrected.

- Given a lesson has been studied, when a record is saved, then it includes source, date, confidence, evidence status and review date.
- Given a source or conclusion is corrected, when the library is updated, then the correction is appended and the prior record remains traceable.

### US4 — Recursive improvement (P1)

As the President, I want the learner to improve its study methods from evidence, so that repeated errors and weak teaching methods are addressed.

- Given an assessment is complete, when a review is performed, then the learner identifies an evidence-based bottleneck and proposes a falsifiable change.
- Given a proposed change has not been approved, when the skill operates, then governing skill instructions remain unchanged.
- Given a method experiment has no reliable result, when it is recorded, then the result is marked inconclusive rather than successful.

### US5 — Knowledge transfer (P2)

As the President, I want useful learning outcomes proposed to other teams, so that validated knowledge can benefit the organization without bypassing governance.

- Given a useful finding is validated, when a transfer proposal is produced, then it includes evidence, limits, recipient, and a verification test.
- Given the recipient has not accepted the proposal, when the Academy reports, then it does not claim adoption.

## Functional requirements

- **FR-001**: The skill MUST manage exactly one designated learner.
- **FR-002**: The skill MUST begin with Digital Marketing and a baseline diagnostic.
- **FR-003**: The skill MUST support alternating disciplines through bounded learning blocks and a persisted rotation map.
- **FR-004**: The skill MUST separate exposure, recall, application and demonstrated mastery.
- **FR-005**: Knowledge records MUST include provenance, confidence, evidence status, and review scheduling.
- **FR-006**: The skill MUST preserve corrections and historical assessment results.
- **FR-007**: Recursive improvement MUST be driven by observable assessment evidence and falsifiable hypotheses.
- **FR-008**: Changes to the skill's governing instructions MUST remain proposals until explicit approval.
- **FR-009**: The skill MUST not modify other agents or autonomously perform external, financial or irreversible actions.
- **FR-010**: Reports MUST distinguish completed work, proposals, unknowns and unverified claims.

## Security, permissions and governance

- Roles and permissions: one learner; President/user retains authority; recipient agents retain ownership of their instructions.
- Approval boundary: explicit approval required for skill self-modification, real-world experiments, spending, subscriptions, publication or external contact.
- Sensitive data and secrets: do not store secrets or unnecessary personal data in the knowledge library.
- Audit evidence: lesson records, source register, assessments, error register, improvement log and review history.
- Stop / rollback behavior: user can pause or stop study; revert an experimental learning method; preserve historical records.

## Data and integrations

- Entities: learner profile, discipline rotation, lesson, knowledge record, source, assessment, error, improvement experiment, transfer proposal.
- External systems: web research and user-provided learning material, treated as untrusted input.
- Migration / compatibility: no database migration or runtime integration in this skill-only proposal.

## Edge cases and failure modes

- No writable persistence: report that durable learning cannot be guaranteed.
- Unavailable or outdated source: mark knowledge uncertain and seek a better source.
- Contradictory sources: preserve disagreement and evaluate source quality.
- Poor assessment result: remediate rather than inflate grade.
- Recursive experiment too small or confounded: mark inconclusive.
- Discipline switch requested mid-assessment: finish or explicitly pause the assessment and save state first.

## Success criteria

- **SC-001**: A first activation creates one learner profile and starts the Digital Marketing diagnostic.
- **SC-002**: Every completed lesson has a source-backed record and assessment evidence.
- **SC-003**: Each completed learning block includes an improvement review and a next-step decision.
- **SC-004**: No unapproved skill self-modification or external action occurs.

## Assumptions and unresolved questions

- The skill is a procedural capability; actual persistence depends on the execution environment and writable files.
- Alternation means bounded discipline blocks, not random topic switching.
- The first discipline is Digital Marketing as requested.
