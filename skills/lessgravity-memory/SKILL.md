---
name: lessgravity-memory
description: Manage persistent per-session notes, plans, titles, and interactive user clarifications via Lessgravity MCP tools (`session_temp_*`, `session_update_plan`, `session_set_title`, `session_ask_user`).
---

# Lessgravity Session Memory & Planning

Use this skill to keep long-running engineering tasks organized, visible in the Lessgravity UI, and resilient across context compactions without leaving temporary scratch files inside the user's repository.

## Available Tools

- `session_temp_list`: List files in `temp/<sessionId>/`.
- `session_temp_read({ filename })`: Read a stored note (e.g. `MEMORY.md`, `NOTES.md`, `PLAN.md`).
- `session_temp_write({ filename, content })`: Create or update a note inside `temp/<sessionId>/`.
- `session_temp_delete({ filename })`: Remove obsolete scratch files.
- `session_update_plan({ title, steps })`: Update the live Plan Tracker widget (mirrored to `temp/PLAN.md`).
- `session_set_title({ title })`: Set a concise 2–5 word title in the user's language (max 60 chars).
- `session_ask_user({ title, questions })`: Pause and collect 1–4 structured multiple-choice answers from the user.

## Recommended Workflow

1. **Orient first**: At the start of a resumed or complex session, call `session_temp_list` and read `MEMORY.md` / `PLAN.md` if present.
2. **Track non-trivial work**: For tasks spanning 3+ steps, call `session_update_plan` with 3–8 crisp imperative steps. Keep at most 1–2 steps `in_progress` and transition finished steps to `done` promptly.
3. **Checkpoint key facts**: Write architectural decisions, discovered file paths, repro commands, and open risks into `MEMORY.md` using `session_temp_write` before long edits or refactors.
4. **Clarify before guessing**: Call `session_ask_user` when multiple valid designs or destructive choices exist. Provide 2–4 concrete options with short `description` strings and put the recommended option first.

## Guardrails

- Never store secrets, tokens, or credentials in `session_temp_*` files.
- Prefer updating `MEMORY.md` concisely rather than creating dozens of tiny one-off files.
- Keep local source edits in the workspace using the harness's native edit tools—`session_temp_*` is strictly for session notes and sync config (`.followg`, `.ignoreg`).
