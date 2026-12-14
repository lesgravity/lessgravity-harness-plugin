---
name: lessgravity-workspace
description: Inspect and selectively synchronize project files between the user's local PC and the Lessgravity server sandbox via PC Bridge (`followg_project_inspect`, `followg_sync_paths`, `followg_ignore_add`).
---

# Lessgravity PC Bridge & Selective Workspace Sync

Use this skill when working in a Lessgravity session backed by a PC-connected project so you pull only the relevant source directories into the server sandbox instead of copying gigabytes of build artifacts or dependencies.

## Available Tools

- `followg_project_inspect({ path?, max_depth? })`: Inspect the PC project directory tree (file counts, sizes, and paths) respecting `temp/.ignoreg` without transferring file contents.
- `followg_sync_paths({ paths, max_files? })`: Add specific project files or directories to `temp/.followg` (strictly inside `PROJECT_ROOT_PATH`) and sync them into the server sandbox. Default `max_files` is `80` (max `250`).
- `followg_ignore_add({ patterns, prune_followg? })`: Append gitignore-style patterns to `temp/.ignoreg` and optionally prune matching paths from `temp/.followg`.

## Recommended Workflow

1. **Survey first**: Run `followg_project_inspect({ path: ".", max_depth: 3 })` to see top-level layout and heavy folders.
2. **Exclude noise early**: If you spot heavy generated folders (`dist/`, `build/`, `.next/`, `target/`, `coverage/`, large datasets), call `followg_ignore_add({ patterns: [...], prune_followg: true })` before syncing.
3. **Sync surgically**: Call `followg_sync_paths({ paths: ["src/auth", "tests/auth.test.ts", "package.json"] })` for the exact modules required by the current task.
4. **Edit with native tools**: Once files are synced into the workspace, inspect and edit them with your harness's native file/search/edit tools.

## Guardrails

- Never sync `node_modules/`, `.git/`, binary caches, or virtual environments.
- Keep `paths` scoped strictly inside the linked project root; avoid requesting broad wildcards on large monorepos.
- Remember that `session_temp_read(".followg")` and `session_temp_read(".ignoreg")` let you audit active sync rules at any time.
