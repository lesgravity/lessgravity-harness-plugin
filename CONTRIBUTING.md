# Руководство по участию в разработке (Contributing)

Спасибо за интерес к **lessgravity-harness-plugin**! Перед началом работы ознакомьтесь с [Кодексом поведения](./CODE_OF_CONDUCT.md).

## Принципы проекта

- **Ноль внешних npm-зависимостей** (`dependencies: 0`) — MCP-мост (`mcp/server.mjs`) и модуль OpenCode (`index.mjs`) работают на чистом Node.js 20+ и не требуют `npm install`.
- **Единый репозиторий для всех 4 харнессов** — изменения в манифестах, скиллах, командах и инструкциях должны сохранять нативную совместимость с Claude Code, OpenAI Codex CLI, OpenCode и Gemini CLI.
- **Безопасный MCP stdio-транспорт** — сервер обязан поддерживать оба формата фреймирования (NDJSON и `Content-Length`) и корректно деградировать без падения при отсутствии переменных окружения шлюза.

## Локальная проверка

```bash
npm test
```

## Правила для Pull Request

1. Создавайте ветку от `main` и добавляйте тесты в `tests/` для всех новых сценариев.
2. Не коммитьте токены (`LESSGRAVITY_GATEWAY_TOKEN`), файлы `.env`, `node_modules/` или локальные пути (`/Users/...`).
3. Проверьте валидность всех 4 манифестов (`.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `opencode.json`, `gemini-extension.json`) и прохождение `npm test`.
4. О критических уязвимостях сообщайте приватно через **Security → Advisories → Report a vulnerability**.
