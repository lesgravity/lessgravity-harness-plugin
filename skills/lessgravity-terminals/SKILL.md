---
name: lessgravity-terminals
description: Run stateful shells, long-lived background servers, local PC commands via PC Bridge, and compact filtered log queries using Lessgravity persistent terminals (`terminal_open`, `terminal_exec`, `terminal_read`, `terminal_write`, `terminal_list`, `terminal_close`).
---

# Lessgravity Persistent Terminals

Use this skill when a task needs persistent shell state across commands (`cwd`, virtualenvs, exported env vars), background processes (dev servers, test watchers, Docker logs), direct execution on the user's PC via PC Bridge, or structured command-indexed output visible in the Lessgravity Terminal panel.

## Available Tools

- `terminal_open({ name?, target?, cwd?, reason? })`: Open a persistent shell with `target: "sandbox"` (server sandbox) or `target: "pc"` (user's local PC via PC Bridge; provide a clear `reason`).
- `terminal_exec({ terminal_id, command, wait_ms?, filter_pattern?, case_insensitive?, head_lines?, tail_lines?, max_chars?, reason? })`: Execute a command and get compact output, `commandIndex`, `exitCode`, `durationMs`, and updated `cwd`.
- `terminal_read({ terminal_id, command_index?, last_commands?, from_command?, to_command?, order?, filter_pattern?, head_lines?, tail_lines?, from_offset?, max_lines?, max_chars? })`: Re-read buffered command history (e.g. `command_index: -1` for latest) or poll streaming background output (`from_offset`).
- `terminal_write({ terminal_id, input?, interrupt? })`: Send stdin text or Ctrl+C (`interrupt: true`) to a running interactive process.
- `terminal_list`: List all open persistent terminals in this session.
- `terminal_close({ terminal_id })`: Terminate a persistent terminal and clean up its background processes.

## High-Signal Usage Patterns

1. **Reuse named terminals**: Open purpose-built terminals (`name: "dev-server"`, `name: "tests"`, `name: "pc-verify"`) and check `terminal_list` before opening duplicates.
2. **Keep context compact**: Use `filter_pattern`, `head_lines`, or `tail_lines` on noisy builds/test suites in `terminal_exec` or `terminal_read` instead of dumping entire logs.
3. **Background servers**: Start servers with a short `wait_ms` (e.g. `3000`–`5000`), verify startup via `terminal_read`, and cleanly stop with `terminal_write({ terminal_id, interrupt: true })` or `terminal_close` when finished.
4. **PC vs Sandbox**: Keep routine local workspace commands in your harness's native shell or `target: "sandbox"`. Reserve `target: "pc"` for commands that explicitly must run on the user's local machine (hardware, local Docker, GUI apps, local services) and always include a concise `reason`.
