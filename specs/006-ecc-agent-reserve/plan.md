# Implementation Plan: ECC 72-agent standby reserve

**Spec**: [spec.md](./spec.md)

## Design
Keep source Markdown profiles verbatim in `agents/ecc/`. Keep the source registry as `agents/registry.json`, and preserve the MIT license at `agents/LICENSE.txt`. This is a versioned repository catalogue, not a runtime worker pool.

The existing 14 Codex-native TOML definitions remain in `.codex/agents/`. ECC Markdown files must not be copied into that directory or treated as executable Codex subagents.

## Standby contract
- Initial status: `standby`.
- Enabled: `false`.
- Execution enabled: `false`.
- Automatic scheduling: `false`.
- Activation: explicit mission assignment by an authorized pole director.
- Completion: report, release assignment, return to standby.
- Permissions: empty unless separately granted by the central authorization service.

## Provenance
- ECC: `88e768f5966094ce7ee163d205ce61c0a566ae31`
- Mirror used for exact profile files and registry: `offstep/open-assistant-skills` at `d5843c62da7c1b0c460bb98b94aa3795c74a9164`
- License: MIT.

## Validation
A Node test checks the 72 Markdown files, 72 unique registry IDs, exact registry path coverage, source revision and standby defaults. GitHub Actions will run the repository test suite on the pull request. No Neon migration, provider call, credential issuance or production deployment is part of this plan.
