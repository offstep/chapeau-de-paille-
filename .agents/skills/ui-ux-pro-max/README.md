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
