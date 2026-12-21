# UI/UX Pro Max

This skill is vendored from [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), upstream branch `main`.

- Upstream license: MIT; see [LICENSE.txt](LICENSE.txt).
- Codex entry point: [SKILL.md](SKILL.md).
- Search engine: `scripts/`.
- Searchable design datasets: `data/` (including all 23 stack profiles).
- Reference guidance: `references/`.
- Runtime requirement: Python 3.x; the search tool is local and uses bundled data.

Run from the repository root:

```bash
python .agents/skills/ui-ux-pro-max/scripts/search.py "dashboard mobile responsive" --domain ux
python .agents/skills/ui-ux-pro-max/scripts/search.py "SaaS dashboard" --design-system -p "Chapeau de paille"
python .agents/skills/ui-ux-pro-max/scripts/search.py "dashboard" --stack react
```

Use the smallest relevant search mode. For new pages or a system-wide visual direction, use `--design-system`; for a targeted UX issue, use one `--domain`; for stack-specific implementation, use `--stack`. Read the skill instructions before applying recommendations.

The upstream source and its MIT license are retained. This vendored copy is a project-local Codex skill; it does not install Python or execute searches automatically.

## Provenance check (2026-12-22)

The vendored directory contains 51 files totaling approximately 3.48 MB. It is repository guidance only and is not bundled into the application runtime.

A read-only blob comparison against upstream nextlevelbuilder/ui-ux-pro-max-skill main at commit 80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14 found:
- scripts/search.py is byte-identical to the upstream file at that commit.
- 38 of the 40 bundled files under data/ are byte-identical to upstream data.
- data/catalog-summary.json and data/stacks/nuxt-ui.csv are older snapshots (the latter records Nuxt UI 4.12.0, while the checked upstream head records 4.13.3).
- Other scripts/references include local adaptations; this is not claimed to be a byte-for-byte snapshot of one upstream commit.

The exact original import commit has not been established. Review the two stale data snapshots and the provenance/licensing of all data families before treating this vendored copy as fully current.
