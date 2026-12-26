# Repository-wide agent coordination rules

These rules apply to every human contributor, AI agent, Codex subagent, external coding agent and automation working in this repository.

## Mandatory preflight — before editing anything

1. Read this file and `agents/WORK_REGISTRY.md`.
2. Inspect the current default branch, your working tree, recent commits, open pull requests and the target branch's latest SHA.
3. Search the registry for an existing task, branch, PR or overlapping file scope. Do not start duplicate work.
4. If the task is already registered, coordinate with its owner or continue that exact task; do not create a competing branch.
5. If no entry exists, add a reservation before editing. Use a unique `agent_id` (for example, `codex-session-2026-12-26-a`, `claude-opus-session-2026-12-26-a` or a human handle), a unique task ID, branch, intended PR/base, precise file scope, dependencies and UTC timestamp.
6. Commit the reservation first. If another reservation lands first or the registry changed concurrently, fetch/rebase and resolve the collision before proceeding.

## While working

- Keep one task per branch and one owner per reservation.
- Declare the exact files/directories you intend to change. Expand scope only after updating the registry.
- Update the entry when a PR is opened, when the scope changes, when blocked, and when work is handed off.
- Record dependencies by PR/task ID. Do not build against an assumed merge; verify the dependency's actual head/base state.
- Before every push, fetch the target branch and inspect whether another contributor changed the same files.
- Never force-push over another contributor's work. Use a lease only when you own the branch and have verified its current head.
- Do not overwrite, revert, cherry-pick or merge another agent's changes without coordination and explicit authorization.
- Treat the registry as a coordination ledger, not proof of exclusive filesystem locks. GitHub's branch/PR state and the actual diff remain authoritative.

## Before opening or updating a PR

- Update the registry with the PR number, exact head SHA, base branch, status and validation results.
- Include the task ID and agent ID in the PR body.
- State what was tested and what was not tested. Never describe declarative scenarios as executed tests.
- Inspect all open PRs for overlapping paths and dependencies.
- Keep a PR in draft while tests, security review, dependencies or required approvals are outstanding.

## Merge, deployment and production

- No agent may merge a PR, deploy, run a production migration, change production secrets, enable a provider, spend money or perform an irreversible/external action unless the President explicitly authorizes that exact action.
- A green CI check is not merge authorization.
- Before a merge, verify the exact PR head SHA, base SHA, changed files, dependency order, review status and CI status. Stop if the head moved or the diff changed.
- After an authorized merge/deployment, record the resulting commit/deployment and close the registry entry only after verification.

## Handoffs and stale reservations

- On handoff, record the outgoing owner, incoming owner, current head SHA, remaining work, test status and known risks.
- A heartbeat older than 24 hours is **stale, not automatically free**. Check the branch, PR, workflow runs and ask the owner/user before taking over.
- Never delete a reservation merely because its owner is not identifiable from GitHub's shared account.
- When work is complete, mark it `completed` with the merged PR/commit or `cancelled` with a reason. Preserve history.

## Identity

GitHub's shared `offstep` author identity may be used by multiple AI sessions. Therefore, commit author alone is not an agent identity. Every contributor must declare a distinct `agent_id` in the registry and PR body. Do not infer that two commits belong to the same agent—or different agents—from the GitHub author field alone.
