# Implementation Plan: UI/UX Pro Max skill

**Branch**: `install-ui-ux-pro-max-skill`  
**Spec**: [spec.md](./spec.md)

## Summary
Vendor the upstream UI/UX Pro Max skill into `.agents/skills/ui-ux-pro-max/` with local data, scripts, references, README and MIT license.

## Technical context
Codex-compatible skill folder; Python 3 local search script; bundled CSV/JSON datasets; no external runtime service.

## Governance gate
- [x] Upstream MIT license included.
- [x] Source repository and branch attributed.
- [ ] Verify exact upstream commit/version and integrity of copied files.
- [ ] Run documented commands in a Python 3 environment.
- [ ] Review bundled data licensing/provenance.

## Architecture and data model
Skill metadata is read from `SKILL.md`; the local Python search script reads bundled datasets in `data/` and provides design-system, domain and stack search modes. Guidance and detailed references live under `references/`.

## Files affected
- `.agents/skills/ui-ux-pro-max/**`

## Testing and verification
- [ ] Validate frontmatter and all relative links/paths.
- [ ] Run `python scripts/search.py "dashboard mobile responsive" --domain ux`.
- [ ] Run design-system and stack examples from repository root.
- [ ] Check script uses only bundled local data unless explicitly documented.
- [ ] Confirm license coverage and source attribution.

## Rollout and rollback
Skill is opt-in through agent skill discovery. Remove the vendored directory if licensing or integrity review fails; no application runtime migration is needed.

## Risks and mitigations
| Risk | Mitigation |
|---|---|
| Upstream provenance unclear | Record exact source commit and verify content |
| Bundled dataset licensing differs | Audit each dataset family and retain license metadata |
| Stale guidance | Record verification date and review upstream updates deliberately |
| Misapplied guidance | Require context fit and stack-specific validation |
