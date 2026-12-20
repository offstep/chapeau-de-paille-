# Implementation Plan: [FEATURE]

**Branch**: `[NNN-feature-name]`  
**Spec**: [spec.md](./spec.md)

## Summary

[Summarize the problem, intended behavior, and approach.]

## Technical context

- Runtime / language: Node.js 20+, JavaScript ES modules
- Existing persistence: Neon PostgreSQL
- HTTP layer: Node.js server in `src/server.mjs`
- Tests: Node.js built-in test runner (`node --test`)
- Existing architecture: `src/domain`, `src/application`, `src/http`, `src/infrastructure`, `src/repositories`
- External dependencies: [only justified additions]

## Constitution and governance gate

- [ ] Consistent with `docs/constitution.md` and `.specify/memory/constitution.md`
- [ ] Permissions and approval boundaries documented
- [ ] No secrets or privileged credentials added to source control
- [ ] Audit and emergency-stop implications addressed
- [ ] Financial / irreversible actions have explicit approval and idempotency controls

## Research and decisions

| Question | Evidence / options | Decision | Reason |
|---|---|---|---|
| [Question] | [Options] | [Decision] | [Reason] |

## Architecture and data model

[Describe modules, responsibilities, data entities, state transitions and trust boundaries.]

## API / contracts

[Document request/response shapes, errors, authentication, authorization and compatibility.]

## Files affected

- [path] — [change]

## Testing and verification

- [ ] `npm run check`
- [ ] `npm test`
- [ ] [Targeted tests]
- [ ] [Manual / integration checks]

## Rollout, migration and rollback

[Migration ordering, backwards compatibility, monitoring, rollback and recovery.]

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| [Risk] | [Impact] | [Mitigation] |
