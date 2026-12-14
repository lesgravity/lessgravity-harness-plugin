---
description: Create or update the live Lessgravity execution plan (`session_update_plan`) and clarify ambiguities via `session_ask_user`.
argument-hint: "[goal or task description]"
---

Create or refresh the live Lessgravity execution plan for:

$ARGUMENTS

Follow these steps:
1. Check existing context first (`session_temp_read("PLAN.md")` and `session_temp_read("MEMORY.md")` if `lessgravity` MCP tools are available) and inspect the relevant codebase files with your native read/search tools.
2. If genuine architectural ambiguity or missing requirements remain, pause and call `session_ask_user` with 1–3 concise multiple-choice questions (putting the recommended option first).
3. Call `session_update_plan` with a concise title in the user's language and 3–8 ordered imperative steps (`pending`, `in_progress`, `done`, `failed`, `skipped`).
4. Optionally call `session_set_title` if the session does not yet have a descriptive 2–5 word title.
5. Summarize the plan briefly and confirm whether to proceed or start the first step immediately.
