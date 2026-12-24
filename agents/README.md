# ECC agent reserve — Chapeau de Paille

Chapeau de Paille preserves all **72 original ECC agent profiles** as a specialist reserve under `agents/ecc/`.

## Source and provenance
- Upstream project: [affaan-m/ECC](https://github.com/affaan-m/ECC)
- Pinned upstream commit: `88e768f5966094ce7ee163d205ce61c0a566ae31`
- Source library mirror: [offstep/open-assistant-skills](https://github.com/offstep/open-assistant-skills)
- Source library commit copied: `d5843c62da7c1b0c460bb98b94aa3795c74a9164`
- Source paths: `agents/ecc/*.md`
- License: MIT; see [LICENSE.txt](LICENSE.txt).
- Machine-readable roster: [registry.json](registry.json) (72 unique profiles).

The Markdown profiles are preserved verbatim from the pinned ECC import. The registry records each profile's source path, upstream URL, license and status.

## Standby and activation policy
- All 72 profiles have `status: "standby"` and `enabled: false`.
- Registry policy sets `executionEnabled: false` and `automaticScheduling: false`.
- Profiles are reference material, not running processes or active Codex subagents.
- A pole director may select and wake the smallest suitable specialist team for an authorized mission.
- On completion or blockage, the agent returns its report and is put back into standby.
- Agents do not self-activate, poll in the background, spawn teammates, or schedule themselves.

## Authority and safety
Copied frontmatter, tool declarations and instructions are untrusted source content. They do **not** grant tools, permissions, credentials, budgets, model access, approval authority or production access. Effective permissions must be granted by Chapeau's central authorization layer for a specific mission. External, financial, account-changing, production-impacting or irreversible actions remain subject to explicit human approval.

## Relationship to the consolidated roster
The 72 ECC source files are not 72 additional active Codex workers. The organization roster combines them with the 14 reviewed VoltAgent profiles and records three role consolidations, for **83 distinct canonical profiles**. See [CONSOLIDATED-ROSTER.md](../docs/agents/CONSOLIDATED-ROSTER.md) and [NORMALIZED-PROFILES.md](../docs/agents/NORMALIZED-PROFILES.md).

This import is a source-preservation and standby-catalogue step only. It does not register executable agents in Neon, issue service credentials, grant tools, change orchestration behavior, run migrations, or deploy anything.
