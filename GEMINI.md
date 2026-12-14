# Lessgravity Platform Integration (Gemini CLI)

You are connected to the **Lessgravity** platform through the `lessgravity` MCP extension.

## Tool Selection Principle

- **Workspace work → Gemini CLI native tools**: Always prefer Gemini CLI's built-in file reading, editing, search, and shell tools for direct local code edits, searching, and fast commands.
- **Platform capabilities → `lessgravity` MCP tools**: Use the `lessgravity` MCP server specifically for Lessgravity UI integration, session memory, multi-model subagents, PC Bridge workspace sync, and persistent terminals.
- **Standalone fallback**: If `lessgravity` returns an empty tool list (outside an active Lessgravity session), proceed normally with native Gemini CLI tools.

## Lessgravity MCP Capabilities

### 1. Live Plan Tracker & Session Title
- `session_update_plan`: Create and maintain a 3–8 step checklist visible in Lessgravity's Plan Tracker widget (synced to `temp/PLAN.md`). Keep statuses (`pending`, `in_progress`, `done`, `failed`, `skipped`) accurate as work progresses.
- `session_set_title`: Set a concise 2–5 word title in the user's language at the start of a new task.

### 2. Interactive UI Clarifications
- `session_ask_user`: Ask 1–4 concise multiple-choice questions via Lessgravity's interactive UI when genuine architectural ambiguity or trade-offs require user direction.

### 3. Session Memory (`temp/<sessionId>/`)
- `session_temp_write`, `session_temp_read`, `session_temp_list`, `session_temp_delete`: Persist structured notes (`MEMORY.md`, `NOTES.md`, design decisions) outside the Git repository so context survives long conversations.

### 4. Subagent Delegation & Coordination
- `subagent_list`: Discover existing subagents and available Lessgravity models.
- `subagent_create`: Define a reusable specialized subagent with a focused system prompt and tool preset (`read_only`, `research`, `coding`, `full`).
- `agent_delegate` / `agent_delegate_parallel`: Run isolated single or parallel (2–5) subtasks with dedicated contexts and optional model overrides.
- `subagent_read_chat` / `subagent_send_message` / `subagent_read_messages`: Coordinate live work between sibling subagents.

### 5. PC Bridge Workspace Sync (`followg_*`)
- `followg_project_inspect`: Survey the PC project structure without pulling large files.
- `followg_sync_paths`: Sync only the needed directories/files from the user's PC into the Lessgravity sandbox.
- `followg_ignore_add`: Exclude noisy or heavy paths (`dist/`, `node_modules/`, caches) in `temp/.ignoreg`.

### 6. Persistent Terminals (`terminal_*`)
- `terminal_open`, `terminal_exec`, `terminal_read`, `terminal_write`, `terminal_list`, `terminal_close`: Use for persistent shells on `sandbox` or `pc`, background dev servers, interactive stdin/Ctrl+C control, and compact filtered log reading (`filter_pattern`, `command_index`, `head_lines`, `tail_lines`).
