---
name: lessgravity-subagents
description: Orchestrate specialized and parallel subagents across Lessgravity models using `subagent_create`, `subagent_list`, `agent_delegate`, `agent_delegate_parallel`, and peer collaboration tools (`subagent_read_chat`, `subagent_send_message`, `subagent_read_messages`).
---

# Lessgravity Multi-Model Subagent Orchestration

Use this skill when a task benefits from isolating heavy codebase exploration, running independent reviews, or parallelizing 2–5 distinct workstreams without bloating the main context window.

## Available Tools

- `subagent_list`: Inspect active/completed subagent runs, custom/plugin subagents, current parent model, and the live catalog of available Lessgravity models.
- `subagent_create({ name, role, system_prompt, description, model?, effort?, tool_preset?, allowed_tools?, max_steps? })`: Register a reusable specialist subagent for the session.
- `agent_delegate({ task, agent_name?, role?, system_prompt?, model?, effort?, tool_preset?, context_files?, max_steps? })`: Run one focused subtask in a clean subagent context.
- `agent_delegate_parallel({ tasks })`: Spawn 2–5 collaborating subagents concurrently and receive all reports together.
- `subagent_read_chat({ subagent_id, last_messages?, offset?, include_tool_outputs? })`: Read another subagent's live or completed transcript.
- `subagent_send_message({ to, message, wait_for_reply_sec? })`: Message a running subagent (by ID or name) or broadcast to `"all"`.
- `subagent_read_messages({ only_unread?, limit? })`: Read collaboration messages exchanged in the session.

## Choosing Tool Presets

| Preset | Access | Best For |
| :--- | :--- | :--- |
| `read_only` | Read/search files & git status/diff | Code audits, architecture mapping, bug root-cause analysis |
| `research` | Read/search files + web search/fetch | Library API verification, documentation lookup, dependency research |
| `coding` | Read/write/edit files + sandbox commands | Scoped feature implementation, test writing, isolated refactoring |
| `full` | All sandbox + web + session temp tools | Autonomous end-to-end sub-tasks with notes and verification |

## Recommended Patterns

1. **Parallel discovery**: Call `agent_delegate_parallel` with 2–3 `read_only` subagents scanning disjoint subsystems (e.g. backend API, frontend state, test suite), then synthesize their reports before editing.
2. **Specialist reuse**: Call `subagent_create` once for recurring roles (e.g. `security-auditor`, `test-verifier`), then invoke by `agent_name` across milestones.
3. **Model matching**: Call `subagent_list` to discover available models before assigning an explicit `model`; omit `model` to inherit the active session model by default.
4. **Clear briefs**: Every `task` prompt must be self-contained—state exact scope, target files (`context_files`), constraints, and the exact summary format to return.
