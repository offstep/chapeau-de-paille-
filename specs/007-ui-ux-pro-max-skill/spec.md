# Feature Specification: Vendor UI/UX Pro Max design skill

**Branch**: `install-ui-ux-pro-max-skill`  
**Status**: Vendored content present; review required  
**Approving authority**: Repository maintainers

## Problem and desired outcome
Give project agents a local, reproducible UI/UX reference skill for designing and reviewing web, mobile and desktop interfaces, without depending on a remote runtime service for each query.

## Scope
### In scope
- Vendor the upstream skill, its MIT license, searchable datasets, scripts and references.
- Provide a Codex skill entry point and documented local invocation.
- Preserve upstream attribution and provenance.
- Keep the skill advisory: recommendations must be checked against product context and accessibility requirements.
### Out of scope
- Automatically redesigning product interfaces.
- Running the search tool automatically during repository setup.
- Installing Python or external dependencies on behalf of users.
- Treating generated recommendations as authority to change product behavior.

## User stories and acceptance scenarios
### US1 — Discover design guidance locally (P1)
As an agent/developer, I can query bundled design guidance without network access.
- Given Python 3 is available, when the documented search command runs, then it returns matching local guidance.
- Given a query has no relevant match, when retrying narrowly, then the skill states no verified match rather than inventing results.

### US2 — Apply guidance responsibly (P1)
As a developer, I can choose the smallest relevant search mode and check relevance before applying recommendations.
- Given a system-wide design task, when using the skill, then design-system mode is preferred.
- Given a targeted UX issue, when using the skill, then a focused domain query is used.
- Given a pure backend task, when no visual behavior changes, then the skill is skipped.

## Functional requirements
- **FR-001**: The repository MUST include the upstream MIT license and attribution.
- **FR-002**: The skill MUST expose a valid `SKILL.md` entry point with activation guidance.
- **FR-003**: Search scripts and bundled datasets MUST be local and documented.
- **FR-004**: README MUST state Python 3 runtime requirement and example commands.
- **FR-005**: Skill instructions MUST require relevance checking and bounded retry.
- **FR-006**: The skill MUST NOT claim automatic installation of Python or automatic execution.

## Security, permissions and governance
Vendored code is untrusted until reviewed. No credentials or network permissions required for local search. Keep upstream license. Skill is guidance only and cannot override repository governance, user approval, security or accessibility standards.

## Data and integrations
Local CSV/JSON datasets and Python search script under `.agents/skills/ui-ux-pro-max/`. No external API integration required at runtime.

## Edge cases and failure modes
Python unavailable; dataset malformed; stale upstream data; irrelevant search result; missing file; platform-specific advice incorrectly applied to another stack.

## Success criteria
- **SC-001**: Skill metadata and referenced paths exist.
- **SC-002**: Python search command runs in a clean supported environment.
- **SC-003**: License and attribution are present.
- **SC-004**: Guidance instructs users to verify relevance and not persist unverified output.

## Assumptions and unresolved questions
- Upstream source is `nextlevelbuilder/ui-ux-pro-max-skill`, branch `main`; verify source commit/version and file integrity during review.