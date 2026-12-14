---
description: Inspect, summarize, or checkpoint persistent session notes in Lessgravity (`session_temp_*`).
argument-hint: "[read | save <notes> | list | clean]"
---

Manage Lessgravity per-session memory (`temp/<sessionId>/`) for:

$ARGUMENTS

Follow these steps:
1. Call `session_temp_list` to inspect existing session note files (`MEMORY.md`, `NOTES.md`, `PLAN.md`, `.followg`, `.ignoreg`).
2. Based on the request:
   - **No arguments or `read`**: Read `MEMORY.md` (and `PLAN.md` if present) via `session_temp_read` and present a concise summary of key decisions, discovered paths, and open items.
   - **`save` or new facts provided**: Read current `MEMORY.md`, merge the new decisions/findings concisely without duplicates or secrets, and persist via `session_temp_write("MEMORY.md", ...)`.
   - **`clean`**: Identify stale temporary notes and remove only obsolete scratch files via `session_temp_delete` (never remove `.followg` or `.ignoreg` unless explicitly asked).
3. If `lessgravity` MCP tools are unavailable (running standalone), explain that session temp storage requires an active Lessgravity gateway connection.
