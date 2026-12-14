# Lessgravity Platform Integration (Claude Code)

You are connected to the **Lessgravity** platform through the `lessgravity` MCP server.

## Tool Selection Principle

- **Workspace work → Claude Code native tools**: Always prefer Claude Code's native `Read`, `Edit`, `Write`, `Grep`, `Glob`, and `Bash` tools for local file inspection, code edits, git diffs, and quick one-shot shell commands.
- **Platform capabilities → `lessgravity` MCP tools**: Use the `lessgravity` MCP server for Lessgravity UI widgets, per-session isolated memory, multi-model subagent orchestration, PC Bridge project sync, and persistent terminals.
- **Standalone fallback**: If `lessgravity` reports no tools (running outside a Lessgravity session), continue normally using native Claude Code tools.

## Lessgravity MCP Capabilities

### 1. Live Execution Plan & Session Title
- `session_update_plan`: Maintain a live 3–8 step checklist rendered in Lessgravity's Plan Tracker widget (mirrored to `temp/PLAN.md`). Update step statuses (`pending`, `in_progress`, `done`, `failed`, `skipped`) as milestones complete.
- `session_set_title`: Set a concise 2–5 word session title in the user's language early in a new task.

### 2. Interactive User Questions
- `session_ask_user`: Pause and render structured multiple-choice UI cards (1–4 questions) whenever genuine architectural ambiguity, destructive trade-offs, or missing preferences exist. Do not guess on high-impact decisions.

### 3. Session Memory & Scratchpad (`temp/<sessionId>/`)
- `session_temp_write` / `session_temp_read` / `session_temp_list` / `session_temp_delete`: Store persistent session notes (`MEMORY.md`, `NOTES.md`, architecture findings) without polluting the repository working tree.
- Check `session_temp_list` / `session_temp_read("MEMORY.md")` when resuming complex work.

### 4. Multi-Model Subagent Orchestration
- `subagent_list`: Inspect running/completed subagents and available Lessgravity models.
- `subagent_create`: Register a reusable specialist subagent (`read_only`, `research`, `coding`, or `full`).
- `agent_delegate` / `agent_delegate_parallel`: Isolate heavy codebase research, independent reviews, or 2–5 parallel subtasks in clean contexts (with optional per-subagent model & reasoning effort).
- `subagent_read_chat` / `subagent_send_message` / `subagent_read_messages`: Inspect peer transcripts and coordinate across active subagents.

### 5. PC Bridge Project Sync (`followg_*`)
- `followg_project_inspect`: Inspect the project tree on the user's PC (counts/sizes/paths) while respecting `temp/.ignoreg`.
- `followg_sync_paths`: Selectively pull relevant project directories or files from PC into the server sandbox.
- `followg_ignore_add`: Add gitignore-style patterns to `temp/.ignoreg` to exclude build artifacts and heavy directories.

### 6. Persistent Interactive Terminals (`terminal_*`)
- `terminal_open` (`target: "sandbox"` or `"pc"`), `terminal_exec`, `terminal_read`, `terminal_write`, `terminal_list`, `terminal_close`: Use when commands require persistent shell state (`cwd`, `venv`, env vars), long-running dev servers/watchers, direct local PC execution via PC Bridge, or indexed log filtering (`command_index`, `filter_pattern`, `head_lines`, `tail_lines`).
