# Lessgravity Platform Integration (Codex CLI & OpenCode)

You are connected to the **Lessgravity** platform through the `lessgravity` MCP server.

## Tool Selection Principle

- **Workspace work → Harness native tools**: Always prefer your harness's native file reading, editing, patch, search, and shell tools for local codebase exploration, code changes, and quick commands.
- **Platform capabilities → `lessgravity` MCP tools**: Call `lessgravity` MCP tools specifically for Lessgravity UI widgets, isolated session memory, multi-model subagent orchestration, PC Bridge sync, and persistent terminals.
- **Standalone fallback**: If `lessgravity` exposes no tools (running outside a Lessgravity session), continue seamlessly with native tools.

## Lessgravity MCP Capabilities

### 1. Execution Plans & Session Identity
- `session_update_plan`: Publish and update a concise 3–8 step plan shown live in Lessgravity's Plan Tracker widget (mirrored to `temp/PLAN.md`). Valid statuses: `pending`, `in_progress`, `done`, `failed`, `skipped`.
- `session_set_title`: Set a short 2–5 word title for the session in the user's language.

### 2. Interactive User Decisions
- `session_ask_user`: Pause execution and present 1–4 structured multiple-choice questions in the Lessgravity UI when requirements or architectural choices are genuinely ambiguous.

### 3. Per-Session Memory (`temp/<sessionId>/`)
- `session_temp_write`, `session_temp_read`, `session_temp_list`, `session_temp_delete`: Persist durable notes (`MEMORY.md`, `NOTES.md`, checklists, findings) inside the session's isolated temp directory without modifying project Git state.

### 4. Subagent Orchestration
- `subagent_list`: Inspect active/completed subagents and available models in Lessgravity.
- `subagent_create`: Register reusable specialized subagents with explicit `tool_preset` (`read_only`, `research`, `coding`, `full`).
- `agent_delegate` / `agent_delegate_parallel`: Delegate focused single tasks or 2–5 concurrent tasks to clean subagent contexts (optionally choosing specific models/effort levels).
- `subagent_read_chat`, `subagent_send_message`, `subagent_read_messages`: Inspect transcripts and exchange real-time messages between subagents.

### 5. PC Bridge Project Sync (`followg_*`)
- `followg_project_inspect`: Inspect the directory tree on the user's PC while respecting `temp/.ignoreg`.
- `followg_sync_paths`: Index and pull only relevant directories/files from PC into the sandbox (`max_files` cap).
- `followg_ignore_add`: Add ignore patterns to `temp/.ignoreg` and optionally prune already-tracked junk.

### 6. Persistent Terminals (`terminal_*`)
- `terminal_open` (`target: "sandbox"` or `"pc"`), `terminal_exec`, `terminal_read`, `terminal_write`, `terminal_list`, `terminal_close`: Maintain stateful shells, run background servers/watchers, execute commands directly on the user's PC via PC Bridge, and inspect large logs compactly with `command_index`, `filter_pattern`, `head_lines`, and `tail_lines`.
