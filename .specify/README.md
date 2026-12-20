# GitHub Spec Kit — Chapeau de Paille

This repository uses a project-local Spec-Driven Development (SDD) workspace.

## Official CLI

Spec Kit's official installer is the Python CLI. From a development environment with Python 3.11+ and uv:

```bash
uv tool install specify-cli
specify --version
```

This repository already contains the project workspace and Codex skill entry points. To refresh or manage the official Codex integration with the CLI, run from the repository root:

```bash
specify integration install codex
```

The repository integration committed here is intentionally reviewable and does not execute installation scripts or download code during CI.

## Workflow

Use the Codex skills in order for a feature:

1. `$speckit-specify` — requirements and acceptance criteria.
2. `$speckit-plan` — technical plan, research and data model.
3. `$speckit-tasks` — implementation checklist.
4. `$speckit-implement` — execute approved tasks.
5. `$speckit-converge` — compare implementation against the artifacts and append missing tasks.

Additional skills: `$speckit-constitution`, `$speckit-clarify`, `$speckit-checklist`, and `$speckit-analyze`.

Feature artifacts live in `specs/NNN-feature-name/`. Project principles live in `memory/constitution.md`.

## Chapeau de Paille governance

Spec Kit does not replace the operational constitution in `docs/constitution.md`. The Spec Kit constitution is a development-process companion. Any proposed change to institutional powers, approval authority, financial delegation, security policy, or emergency-stop rules must remain consistent with the source constitution and be escalated for presidential approval where required.

## References

- [GitHub Spec Kit](https://github.com/github/spec-kit)
- [Official installation guide](https://github.github.io/spec-kit/installation.html)
- [Codex integration](https://github.github.io/spec-kit/integrations/codex.html)
- [Spec-driven development quickstart](https://github.github.io/spec-kit/quickstart.html)
