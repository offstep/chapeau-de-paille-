# Implementation Plan: Low-budget digital product launch playbook

**Branch**: `docs/product-launch-low-budget-playbook`  
**Spec**: [spec.md](./spec.md)

## Summary
Add a French operational playbook as a documentation-only change. Preserve human approval over money and publication, require evidence for market claims and include bounded experiment/measurement rules.

## Technical context
Markdown documentation in `docs/playbooks/`; no runtime code, database migration or external integration.

## Governance gate
- [x] Explicit no-guaranteed-income rule.
- [x] User approval required for expenses.
- [x] Agents cannot transact or publish paid campaigns.
- [ ] Editorial consistency and numeric heuristic review.

## Architecture and data model
No code architecture or schema changes. The playbook defines a manual operating process and expected evidence/metrics.

## Files affected
- `docs/playbooks/lancement-produit-digital-petit-budget.md`

## Testing and verification
- [ ] Check Markdown headings, tables and links.
- [ ] Review numeric thresholds for consistency across sections.
- [ ] Verify all financial steps require explicit human approval.
- [ ] Check that revenue, collected payments, gross costs and net profit are not conflated.

## Rollout and rollback
Documentation-only. Merge after review; revert the single Markdown file if the process is superseded.

## Risks and mitigations
| Risk | Mitigation |
|---|---|
| Heuristics read as universal rules | Label as test thresholds and adapt to context |
| Outdated platform/payment information | Require current verification at execution time |
| Confusion between revenue and profit | Explicitly track collected cash, costs, fees and net profit |
| Agents overstep financial authority | Repeated explicit human approval and execution boundary |
