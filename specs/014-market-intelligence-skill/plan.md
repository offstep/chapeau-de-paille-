# Implementation Plan: Market Intelligence Skill

## Summary

Add one original, read-only market research procedure to the Chapeau de Paille skill library. The procedure is informed by the problem-first and customer-first sequence observed in slavingia/skills, but is independently written and tailored to the existing Chapeau research-verification and opportunity-assessment workflows.

## Design

1. Add `skills/market-intelligence/SKILL.md` with required catalog sections and version metadata.
2. Add a registry entry with status `documented`, medium risk and read-only automation.
3. Add declarative behavioral scenarios covering geography, evidence quality, pricing gaps, market sizing, substitutes, conflicting sources and action boundaries.
4. Update the library README with the new skill and its relationship to existing procedures.
5. Keep runtime behavior unchanged. No adapter, network permission, external action or activation is introduced in this feature.

## Validation

- Run `node skills/tests/validate-catalog.mjs` to validate metadata, file paths, required sections and scenario references.
- Run `npm test` and `npm run check` if the repository's current branch environment is available.
- Behavioral scenarios remain declarative until executed against a supported skill adapter; do not mark the skill `scenario_tested` based on authoring alone.

## Risks

- The existing skills-foundation branch is substantially diverged from main. This work is isolated on a child branch targeting that foundation branch and must not be merged directly to main without reconciling the foundation branch first.
- The upstream slavingia/skills repository has no clearly declared repository license in GitHub metadata. Do not copy its wording or files; use only high-level ideas and write original procedures.
