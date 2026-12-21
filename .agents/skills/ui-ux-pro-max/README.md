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

The vendored directory contains 51 files totaling approximately 3.49 MB. It is repository guidance only and is not bundled into the application runtime.

A read-only blob comparison against upstream nextlevelbuilder/ui-ux-pro-max-skill main at commit 80b938ed4c823726fc5bc43bd69fb4c2e7b5ef14 found:
- scripts/search.py is byte-identical to the upstream file at that commit.
- All 40 of the 40 bundled files under data/ are byte-identical to upstream data after refreshing the catalog summary and Nuxt UI 4.13.3 stack snapshot.
- The bundled Google Fonts metadata records 1,894 OFL, 35 Apache-2.0 and 5 UFL families; the bundled Phosphor Icons 2.1.1 metadata points to the upstream MIT-licensed package. This covers those two data families only, not the full licensing review.
- Other scripts/references include local adaptations; this is not claimed to be a byte-for-byte snapshot of one upstream commit.

The exact original import commit has not been established. Review the provenance/licensing of all data families and identify the exact original import commit before treating this vendored copy as fully pinned.
