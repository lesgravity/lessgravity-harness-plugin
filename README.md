<div align="center">

<img src="./icon.png" alt="Lessgravity Harness Plugin" width="112" height="112" />

# lessgravity-harness-plugin

**Единый нативный плагин платформы [Lessgravity](https://github.com/lesgravity/Lessgravity) сразу для всех 4 внешних агентных харнессов: Claude Code, OpenAI Codex CLI, OpenCode и Gemini CLI.**

Подключает к любому харнессу платформенные возможности Lessgravity — живые планы выполнения, интерактивные вопросы пользователю, изолированную память сессии, мультимодельных субагентов, синхронизацию PC Bridge (`followg_*`) и персистентные терминалы — через встроенный MCP stdio-мост на чистом Node.js без единой внешней зависимости.

[![CI](https://img.shields.io/github/actions/workflow/status/lesgravity/lessgravity-harness-plugin/ci.yml?style=flat-square&label=CI&labelColor=0e0e12&color=27272e)](https://github.com/lesgravity/lessgravity-harness-plugin/actions/workflows/ci.yml)
[![Harnesses](https://img.shields.io/badge/Harnesses-Claude%20%7C%20Codex%20%7C%20OpenCode%20%7C%20Gemini-27272e?style=flat-square&labelColor=0e0e12)](#установка-по-харнессам)
[![Node.js >= 20](https://img.shields.io/badge/Node.js-%3E%3D20-27272e?style=flat-square&labelColor=0e0e12&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/dependencies-0-27272e?style=flat-square&labelColor=0e0e12)](#)
[![License: MIT](https://img.shields.io/badge/License-MIT-27272e?style=flat-square&labelColor=0e0e12)](./LICENSE)

</div>

---

## Возможности

- **Один репозиторий — 4 нативных формата плагинов**:
  - **Claude Code**: `.claude-plugin/plugin.json`, `.mcp.json`, `CLAUDE.md`, `commands/*.md`, `agents/*.md`, `skills/*/SKILL.md`
  - **OpenAI Codex CLI**: `.codex-plugin/plugin.json`, `codex.config.toml`, `AGENTS.md`, `skills/*/SKILL.md`
  - **OpenCode**: `opencode.json`, `index.mjs` (ESM-модуль плагина), `AGENTS.md`, `commands/*.md`, `skills/*/SKILL.md`
  - **Gemini CLI**: `gemini-extension.json`, `GEMINI.md`, `commands/*.toml`, `skills/*/SKILL.md`
- **Нулевые runtime-зависимости (`dependencies: 0`)** — работает на чистом Node.js 20+ (`fetch`, `node:test`) без `npm install` в песочницах и Docker-контейнерах.
- **Универсальный MCP stdio-мост (`mcp/server.mjs`)**:
  - Автоматически распознаёт и отвечает в том же формате фреймирования, который использует клиент: **NDJSON** (newline-delimited JSON-RPC) или **`Content-Length: N\r\n\r\n`** (LSP/MCP).
  - Пробрасывает `tools/list` и `tools/call` в Lessgravity Gateway (`POST ${LESSGRAVITY_GATEWAY_URL}/v1/mcp`) с заголовками `Authorization: Bearer ...` и `X-Lessgravity-Session-Id`.
  - Безопасно деградирует при запуске вне сессии Lessgravity (возвращает пустой список инструментов без падения stdio-цикла).
- **Чёткое разделение ответственности** — контекстные инструкции (`CLAUDE.md`, `GEMINI.md`, `AGENTS.md`) направляют харнесс использовать собственные нативные инструменты для файлов/поиска/быстрых команд и обращаться к MCP-инструментам `lessgravity` для платформенных функций.
- **4 общих Agent Skills, slash-команды и субагенты** — готовые инструкции для памяти, субагентов, PC Bridge и персистентных терминалов.

---

## Архитектура

```mermaid
flowchart LR
    subgraph Harnesses["Внешние харнессы"]
        CC["Claude Code\n(.claude-plugin + .mcp.json)"]
        CX["OpenAI Codex CLI\n(.codex-plugin + codex.config.toml)"]
        OC["OpenCode\n(opencode.json + index.mjs)"]
        GM["Gemini CLI\n(gemini-extension.json)"]
    end

    Bridge["Zero-Dep Stdio MCP Bridge\nmcp/server.mjs\n(NDJSON + Content-Length)"]
    GW["Lessgravity Gateway\nPOST /v1/mcp\n(Bearer + X-Lessgravity-Session-Id)"]

    subgraph Platform["Платформа Lessgravity"]
        UI["Plan Tracker &\nInteractive Questions"]
        Mem["Session Memory\ntemp/&lt;sessionId&gt;/"]
        Sub["Multi-Model\nSubagents"]
        Sync["PC Bridge Sync\nfollowg_*"]
        Term["Persistent Terminals\nsandbox / pc"]
    end

    CC -->|"stdio JSON-RPC 2.0"| Bridge
    CX -->|"stdio JSON-RPC 2.0"| Bridge
    OC -->|"stdio JSON-RPC 2.0"| Bridge
    GM -->|"stdio JSON-RPC 2.0"| Bridge
    Bridge -->|"HTTP fetch"| GW
    GW --> UI
    GW --> Mem
    GW --> Sub
    GW --> Sync
    GW --> Term
```

---

## Установка по харнессам

### Через интерфейс Lessgravity (рекомендуется)

В окне **Плагины и Харнессы** выберите нужный харнесс (`Claude Code`, `OpenAI Codex`, `OpenCode` или `Gemini CLI`), нажмите **Установить плагин** и вставьте URL репозитория:

```text
https://github.com/lesgravity/lessgravity-harness-plugin
```

Lessgravity автоматически распознает нативный манифест выбранного харнесса и передаст `LESSGRAVITY_GATEWAY_URL`, `LESSGRAVITY_GATEWAY_TOKEN` и `LESSGRAVITY_SESSION_ID` при запуске сессии.

---

### Ручная / CLI-установка

Склонируйте репозиторий локально:

```bash
git clone https://github.com/lesgravity/lessgravity-harness-plugin.git
```

#### 1. Claude Code

Запустите Claude Code с флагом `--plugin-dir` (или добавьте директорию в каталог плагинов Claude Code):

```bash
claude --plugin-dir /path/to/lessgravity-harness-plugin
```

Подключаются автоматически: `.claude-plugin/plugin.json`, `.mcp.json`, `CLAUDE.md`, `commands/*.md`, `agents/*.md`, `skills/*/SKILL.md`.

#### 2. OpenAI Codex CLI

Скопируйте блок `[mcp_servers.lessgravity]` из [`codex.config.toml`](./codex.config.toml) в `~/.codex/config.toml` (указав путь к `mcp/server.mjs` или прямой URL Streamable HTTP `/v1/mcp`), а папку `skills/` подключите в каталог скиллов Codex (`~/.codex/skills/`):

```toml
[mcp_servers.lessgravity]
command = "node"
args = ["/path/to/lessgravity-harness-plugin/mcp/server.mjs"]
env_vars = [
  "LESSGRAVITY_GATEWAY_URL",
  "LESSGRAVITY_GATEWAY_TOKEN",
  "LESSGRAVITY_SESSION_ID",
]
```

#### 3. OpenCode

Подключите [`index.mjs`](./index.mjs) в секции `plugin` файла `opencode.json` или используйте готовый [`opencode.json`](./opencode.json) из корня плагина:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugin": ["/path/to/lessgravity-harness-plugin/index.mjs"]
}
```

Плагин автоматически добавляет локальный MCP-сервер `lessgravity` и инструкции `AGENTS.md` в runtime-конфигурацию OpenCode.

#### 4. Gemini CLI

Установите расширение напрямую из GitHub или локальной папки:

```bash
gemini extensions install https://github.com/lesgravity/lessgravity-harness-plugin
# или локально:
gemini extensions link /path/to/lessgravity-harness-plugin
```

Подключаются автоматически: `gemini-extension.json`, `GEMINI.md`, `commands/*.toml`, `skills/*/SKILL.md` и доверенный MCP-сервер `lessgravity`.

---

## Как работает MCP-мост (`mcp/server.mjs`)

[`mcp/server.mjs`](./mcp/server.mjs) — автономный stdio-сервер JSON-RPC 2.0 (Node.js ≥ 20, без зависимостей):

| Переменная окружения | Обязательность | Назначение |
| :--- | :--- | :--- |
| `LESSGRAVITY_GATEWAY_URL` | Да (в сессии) | Базовый URL шлюза Lessgravity (например, `http://127.0.0.1:8787`). Запросы идут на `<URL>/v1/mcp`. |
| `LESSGRAVITY_GATEWAY_TOKEN` | Да (в сессии) | Токен авторизации, передаётся в `Authorization: Bearer <token>`. |
| `LESSGRAVITY_SESSION_ID` | Опционально | Идентификатор активной сессии Lessgravity, передаётся в заголовке `X-Lessgravity-Session-Id`. |
| `LESSGRAVITY_MCP_TIMEOUT_MS` | Опционально | Таймаут HTTP-запросов к шлюзу в мс (по умолчанию `600000` — 10 минут для `session_ask_user` и субагентов; `0` отключает таймаут). |

### Поддерживаемые методы и транспорты

- **Транспорты**: автоматическое определение **NDJSON** (одно JSON-сообщение на строку) и **`Content-Length: N\r\n\r\n`** (с корректным подсчётом длины в байтах UTF-8). Ответ всегда отправляется в том же фреймировании, в котором пришёл запрос.
- **Локальные методы**: `initialize` (эхо `protocolVersion` клиента или `2025-03-26`, `capabilities: { tools: {} }`, `serverInfo: { name: "lessgravity", version: "1.0.0" }`), `notifications/initialized`, `ping`.
- **Проксируемые методы**: `tools/list` и `tools/call` → `POST ${LESSGRAVITY_GATEWAY_URL}/v1/mcp` (`Accept: application/json`, с поддержкой ответов JSON и SSE).
- **Работа без шлюза**: если `LESSGRAVITY_GATEWAY_URL` или `LESSGRAVITY_GATEWAY_TOKEN` не заданы, `tools/list` возвращает `{ "tools": [] }`, а `tools/call` возвращает структурированную MCP-ошибку `isError: true` без завершения процесса.

---

## Состав плагина

### Скиллы (`skills/*/SKILL.md`)

| Скилл | Инструменты Lessgravity | Назначение |
| :--- | :--- | :--- |
| [`lessgravity-memory`](./skills/lessgravity-memory/SKILL.md) | `session_temp_*`, `session_update_plan`, `session_set_title`, `session_ask_user` | Память сессии, живой трекер плана, заголовок и интерактивные уточняющие вопросы |
| [`lessgravity-subagents`](./skills/lessgravity-subagents/SKILL.md) | `subagent_create`, `subagent_list`, `agent_delegate`, `agent_delegate_parallel`, `subagent_*` | Оркестрация специализированных и параллельных (2–5) мультимодельных субагентов |
| [`lessgravity-workspace`](./skills/lessgravity-workspace/SKILL.md) | `followg_project_inspect`, `followg_sync_paths`, `followg_ignore_add` | Выборочная синхронизация файлов проекта между ПК и песочницей через PC Bridge |
| [`lessgravity-terminals`](./skills/lessgravity-terminals/SKILL.md) | `terminal_open`, `terminal_exec`, `terminal_read`, `terminal_write`, `terminal_list`, `terminal_close` | Персистентные терминалы в песочнице и на ПК, фоновые серверы и фильтрация логов |

### Slash-команды и субагенты

- **Команды**: [`commands/plan.md`](./commands/plan.md) / [`commands/plan.toml`](./commands/plan.toml) (`/plan`), [`commands/memory.md`](./commands/memory.md) / [`commands/memory.toml`](./commands/memory.toml) (`/memory`).
- **Субагенты**: [`agents/researcher.md`](./agents/researcher.md) (read-only исследователь кодовой базы), [`agents/reviewer.md`](./agents/reviewer.md) (независимый аудит кода и безопасности).

---

## Тестирование

Набор тестов использует встроенный `node:test` и не требует установки пакетов:

```bash
npm test
```

Проверяются:
- корректность `package.json` (ESM, `dependencies: 0`) и всех 4 нативных манифестов харнессов с проверкой существования каждого указанного файла;
- чистый импорт и выполнение хуков OpenCode-модуля `index.mjs`;
- валидность YAML frontmatter у всех `skills/*/SKILL.md`, команд и субагентов;
- интеграционный запуск реального дочернего процесса `node mcp/server.mjs` против локального mock HTTP-сервера `/v1/mcp` в обоих режимах фреймирования (NDJSON и `Content-Length` с UTF-8), проверка заголовков `Authorization` и `X-Lessgravity-Session-Id`, а также graceful-деградация без переменных окружения.

---

## Лицензия

[MIT](./LICENSE) © 2026 Lessgravity
