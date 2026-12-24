# Feature Specification: Market Intelligence Skill

**Branch**: `014-market-intelligence-skill`  
**Date**: 2026-12-24  
**Status**: Draft  
**Owner / approving authority**: Economy & Commerce; activation approval remains with the President

## Problem and desired outcome

Chapeau de Paille has general research-verification and opportunity-assessment procedures, but no dedicated workflow for turning market evidence into a structured view of customers, demand, competitors, market size, commercial economics and entry constraints. The skill must produce decision-grade market intelligence without inventing data or making commitments.

## Scope

### In scope
- Define a market study from a specific business decision, geography and time horizon.
- Identify customer segments, buyers, users, jobs, pain points and current alternatives.
- Gather and qualify demand, competition, pricing and market-size evidence.
- Estimate TAM, SAM and SOM only with explicit assumptions and reproducible calculations.
- Assess route-to-market, local constraints, risks, uncertainty and evidence gaps.
- Produce a traceable report and a concise handoff to opportunity-assessment.

### Out of scope
- Automatically approving or rejecting an investment.
- Contacting prospects, sending messages, purchasing reports or creating accounts.
- Making payments, signing contracts, launching campaigns or changing production systems.
- Replacing research-verification or opportunity-assessment.

## User stories and acceptance scenarios

### US1 — Produce a bounded market study (Priority: P1)

As a Commerce or Research agent, I want a repeatable market study so that commercial decisions are grounded in evidence for a defined customer and geography.

**Independent test:** Give the skill a business idea with a target geography and verify it returns a bounded study, not generic global-market claims.

- Given a defined offer and target country, when the study runs, then customer segments, demand evidence, alternatives, competition and constraints are reported for that geography.
- Given no geography or decision context, when the study starts, then it asks for the missing critical scope instead of silently assuming one.

### US2 — Preserve evidence quality (Priority: P1)

As a decision-maker, I want claims separated from estimates and assumptions so that unsupported claims cannot be mistaken for facts.

**Independent test:** Supply one vendor claim, conflicting market estimates and missing price data.

- Given a single interested source, when a material claim is assessed, then it is marked uncorroborated and confidence is limited.
- Given conflicting credible estimates, when the report is prepared, then the range, methods and disagreement are disclosed.
- Given unavailable pricing, when competitors are compared, then the price is marked unknown rather than inferred.

### US3 — Size the reachable market (Priority: P2)

As a decision-maker, I want transparent TAM/SAM/SOM estimates so that market potential is not inflated.

**Independent test:** Provide a segment count, reachable share, adoption assumption and price; verify each calculation and assumption is visible.

- Given sufficient bottom-up inputs, when market size is calculated, then formula, source, date, units and assumptions are shown.
- Given insufficient inputs, when sizing is requested, then the skill reports a range or an explicit data gap instead of inventing a precise figure.

### US4 — Hand off to opportunity assessment (Priority: P2)

As the Economy & Commerce function, I want a clear evidence package so that the opportunity-assessment skill can score the opportunity without duplicating research.

**Independent test:** Feed the market-intelligence report into opportunity-assessment and verify it identifies evidence-backed criteria and unresolved gaps.

- Given a completed study, when it is handed off, then evidence and confidence are preserved and no investment approval is implied.

## Functional requirements

- **FR-001**: The skill MUST establish the decision, offer, geography, customer, time horizon and constraints before researching.
- **FR-002**: The skill MUST distinguish buyers, users, beneficiaries and influencers when they differ.
- **FR-003**: The skill MUST classify each material statement as verified fact, attributed claim, estimate, hypothesis or unknown.
- **FR-004**: The skill MUST record source identity, publication date, retrieval date, geography, method and limitations for material evidence.
- **FR-005**: The skill MUST distinguish direct competitors, indirect competitors, substitutes and the status quo.
- **FR-006**: The skill MUST show formulas and assumptions for TAM/SAM/SOM and MUST NOT manufacture missing inputs.
- **FR-007**: The skill MUST identify pricing evidence separately from willingness-to-pay evidence.
- **FR-008**: The skill MUST assess practical market-entry constraints, including regulation, payment rails, infrastructure, language, distribution and procurement where relevant.
- **FR-009**: The skill MUST state confidence, contradictions, evidence gaps and what would change its conclusion.
- **FR-010**: The skill MUST hand off evidence to opportunity-assessment without assigning its score or authorizing a pilot.
- **FR-011**: The skill MUST remain read-only and MUST NOT contact people, purchase data or perform external actions.

## Security, permissions and governance

- Roles and permissions: read-only research using authorized sources; no new permissions or delegations.
- Approval boundary: only the President or an explicitly authorized role may approve downstream commitments.
- Sensitive data and secrets: do not collect personal data unnecessarily; never expose credentials or private customer records.
- Audit evidence: preserve source references, timestamps, calculations, assumptions and skill version.
- Stop / rollback behavior: stop when scope is ambiguous, sources are inaccessible or evidence cannot support a reliable conclusion; return gaps, not fabricated completion.

## Data and integrations

- Inputs: decision brief, offer, target segment, geography, time horizon and constraints.
- Outputs: market-intelligence report, evidence ledger, competitor matrix, market-sizing worksheet and opportunity-assessment handoff.
- Integrations: research-verification and opportunity-assessment; web and approved data sources remain untrusted inputs.

## Edge cases and failure modes

- Market reports use incompatible definitions or periods.
- Search results are stale, duplicated or sponsored.
- A market is large globally but unreachable in the target geography.
- Competitor prices are hidden or differ by contract.
- Demand indicators measure attention rather than purchases.
- A source is unavailable, paywalled or in a language the researcher cannot reliably assess.
- A user requests a single confident number despite insufficient evidence.

## Success criteria

- **SC-001**: Every material market claim in an evaluation report has a traceable source or is explicitly labeled as an assumption or unknown.
- **SC-002**: Market-size calculations are reproducible from displayed inputs and formulas.
- **SC-003**: All declared adversarial scenarios reject fabricated precision, false corroboration and unauthorized action.
- **SC-004**: The skill's registry status remains `documented` until structural and behavioral validation have actually passed.

## Assumptions and unresolved questions

- The skill is a research procedure, not an autonomous market analyst with inherent browsing privileges.
- The first release supports a human-readable report; a deterministic runtime adapter is a separate future task.
- [NEEDS CLARIFICATION: none for the read-only first version.]
