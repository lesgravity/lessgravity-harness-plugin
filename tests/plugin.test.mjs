import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import http from "node:http"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath, pathToFileURL } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")
const MCP_SERVER = resolve(ROOT, "mcp", "server.mjs")

function readJson(relPath) {
  const fullPath = resolve(ROOT, relPath)
  assert.ok(existsSync(fullPath), `Expected file to exist: ${relPath}`)
  return JSON.parse(readFileSync(fullPath, "utf8"))
}

function parseYamlFrontmatter(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/)
  if (!match) return null
  const fields = {}
  for (const line of match[1].split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const sep = trimmed.indexOf(":")
    if (sep === -1) continue
    const key = trimmed.slice(0, sep).trim()
    let val = trimmed.slice(sep + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    fields[key] = val
  }
  return { fields, body: match[2].trim() }
}

function encodeContentLength(obj) {
  const body = Buffer.from(JSON.stringify(obj), "utf8")
  const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8")
  return Buffer.concat([header, body])
}

function decodeContentLengthFrames(rawBuffer) {
  const messages = []
  let offset = 0
  const sep = Buffer.from("\r\n\r\n")

  while (offset < rawBuffer.length) {
    const sepIdx = rawBuffer.indexOf(sep, offset)
    assert.notEqual(sepIdx, -1, `Expected Content-Length header separator at offset ${offset}`)
    const header = rawBuffer.subarray(offset, sepIdx).toString("utf8")
    const match = header.match(/^Content-Length:\s*(\d+)$/i)
    assert.ok(match, `Invalid Content-Length header: ${JSON.stringify(header)}`)
    const length = Number.parseInt(match[1], 10)
    const bodyStart = sepIdx + 4
    const bodyEnd = bodyStart + length
    assert.ok(bodyEnd <= rawBuffer.length, `Truncated Content-Length frame: expected ${length} bytes`)
    const bodyBuf = rawBuffer.subarray(bodyStart, bodyEnd)
    assert.equal(bodyBuf.length, length)
    messages.push(JSON.parse(bodyBuf.toString("utf8")))
    offset = bodyEnd
  }

  return messages
}

function startMockGateway() {
  const requests = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on("data", (chunk) => chunks.push(chunk))
    req.on("end", () => {
      const rawBody = Buffer.concat(chunks).toString("utf8")
      const body = rawBody ? JSON.parse(rawBody) : null
      requests.push({
        method: req.method,
        url: req.url,
        headers: req.headers,
        body,
      })

      if (req.url !== "/v1/mcp" || req.method !== "POST") {
        res.writeHead(404, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Not Found" }))
        return
      }

      if (body?.method === "tools/list") {
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              tools: [
                {
                  name: "session_update_plan",
                  description: "Update execution plan",
                  inputSchema: { type: "object", properties: {} },
                },
                {
                  name: "session_temp_write",
                  description: "Write session memory note",
                  inputSchema: { type: "object", properties: {} },
                },
              ],
            },
          })
        )
        return
      }

      if (body?.method === "tools/call") {
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: {
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    ok: true,
                    tool: body.params?.name,
                    arguments: body.params?.arguments,
                    sessionId: req.headers["x-lessgravity-session-id"] || null,
                  }),
                },
              ],
            },
          })
        )
        return
      }

      res.writeHead(400, { "Content-Type": "application/json" })
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: body?.id ?? null,
          error: { code: -32601, message: "Unsupported mock method" },
        })
      )
    })
  })

  return new Promise((resolvePromise) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address()
      resolvePromise({
        url: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () => new Promise((done) => server.close(done)),
      })
    })
  })
}

function runMcpChild(env, writeInput) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [MCP_SERVER], {
      cwd: ROOT,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    })

    const stdoutChunks = []
    const stderrChunks = []

    const timer = setTimeout(() => {
      child.kill("SIGKILL")
      rejectPromise(new Error("MCP server child process timed out"))
    }, 10_000)

    child.stdout.on("data", (chunk) => stdoutChunks.push(chunk))
    child.stderr.on("data", (chunk) => stderrChunks.push(chunk))

    child.on("error", (err) => {
      clearTimeout(timer)
      rejectPromise(err)
    })

    child.on("close", (code, signal) => {
      clearTimeout(timer)
      resolvePromise({
        code,
        signal,
        stdout: Buffer.concat(stdoutChunks),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      })
    })

    Promise.resolve(writeInput(child.stdin))
      .then(() => {
        child.stdin.end()
      })
      .catch((err) => {
        clearTimeout(timer)
        child.kill("SIGKILL")
        rejectPromise(err)
      })
  })
}

test("package.json declares zero runtime dependencies and valid ESM metadata", () => {
  const pkg = readJson("package.json")
  assert.equal(pkg.name, "lessgravity-harness-plugin")
  assert.equal(pkg.version, "1.0.0")
  assert.equal(pkg.type, "module")
  assert.equal(pkg.main, "index.mjs")
  assert.equal(pkg.license, "MIT")
  assert.equal(pkg.engines?.node, ">=20.0.0")
  assert.equal(pkg.scripts?.test, "node --test tests/*.test.mjs")
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0)
  assert.equal(Object.keys(pkg.devDependencies || {}).length, 0)
  assert.ok(existsSync(resolve(ROOT, pkg.main)))
})

test("all 4 harness manifests parse cleanly and reference existing files", () => {
  // 1. Claude Code
  const claudePlugin = readJson(".claude-plugin/plugin.json")
  assert.equal(claudePlugin.name, "lessgravity")
  assert.equal(claudePlugin.version, "1.0.0")
  assert.equal(claudePlugin.license, "MIT")
  assert.equal(claudePlugin.homepage, "https://github.com/lesgravity/lessgravity-harness-plugin")
  assert.equal(claudePlugin.repository, "https://github.com/lesgravity/lessgravity-harness-plugin")
  assert.ok(Array.isArray(claudePlugin.keywords) && claudePlugin.keywords.includes("claude-code"))

  const claudeMcp = readJson(".mcp.json")
  const claudeEntry = claudeMcp.mcpServers?.lessgravity
  assert.equal(claudeEntry?.command, "node")
  assert.deepEqual(claudeEntry?.args, ["${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs"])
  const claudeServerPath = claudeEntry.args[0].replace("${CLAUDE_PLUGIN_ROOT}", ROOT)
  assert.ok(existsSync(claudeServerPath), "Claude .mcp.json must resolve to existing mcp/server.mjs")
  assert.ok(existsSync(resolve(ROOT, "CLAUDE.md")))

  // 2. OpenAI Codex CLI
  const codexPlugin = readJson(".codex-plugin/plugin.json")
  assert.equal(codexPlugin.name, "lessgravity")
  assert.equal(codexPlugin.version, "1.0.0")
  assert.ok(existsSync(resolve(ROOT, codexPlugin.instructions)))
  assert.ok(existsSync(resolve(ROOT, codexPlugin.icon)))
  assert.ok(Array.isArray(codexPlugin.skills) && codexPlugin.skills.length === 4)
  for (const skillPath of codexPlugin.skills) {
    assert.ok(existsSync(resolve(ROOT, skillPath)), `Missing Codex skill file: ${skillPath}`)
  }
  const codexMcp = codexPlugin.mcpServers?.lessgravity
  assert.equal(codexMcp?.command, "node")
  assert.ok(existsSync(resolve(ROOT, codexMcp.args[0])), "Codex MCP arg must exist")

  const codexToml = readFileSync(resolve(ROOT, "codex.config.toml"), "utf8")
  assert.match(codexToml, /\[mcp_servers\.lessgravity\]/)
  assert.match(codexToml, /command\s*=\s*"node"/)
  assert.match(codexToml, /\.\/mcp\/server\.mjs/)
  assert.match(codexToml, /\/v1\/mcp/)
  assert.match(codexToml, /LESSGRAVITY_GATEWAY_TOKEN/)

  // 3. OpenCode
  const opencode = readJson("opencode.json")
  assert.equal(opencode.$schema, "https://opencode.ai/config.json")
  assert.ok(Array.isArray(opencode.instructions) && opencode.instructions.length > 0)
  for (const instructionPath of opencode.instructions) {
    assert.ok(existsSync(resolve(ROOT, instructionPath)), `Missing OpenCode instruction file: ${instructionPath}`)
  }
  assert.equal(opencode.mcp?.lessgravity?.type, "local")
  assert.equal(opencode.mcp?.lessgravity?.enabled, true)
  assert.deepEqual(opencode.mcp?.lessgravity?.command, ["node", "./mcp/server.mjs"])
  assert.ok(existsSync(resolve(ROOT, opencode.mcp.lessgravity.command[1])))

  // 4. Gemini CLI
  const gemini = readJson("gemini-extension.json")
  assert.equal(gemini.name, "lessgravity")
  assert.equal(gemini.version, "1.0.0")
  assert.equal(gemini.contextFileName, "GEMINI.md")
  assert.ok(existsSync(resolve(ROOT, gemini.contextFileName)))
  assert.equal(gemini.mcpServers?.lessgravity?.command, "node")
  assert.equal(gemini.mcpServers?.lessgravity?.trust, true)
  assert.deepEqual(gemini.mcpServers?.lessgravity?.args, ["${extensionPath}/mcp/server.mjs"])
  const geminiServerPath = gemini.mcpServers.lessgravity.args[0].replace("${extensionPath}", ROOT)
  assert.ok(existsSync(geminiServerPath), "Gemini extension MCP arg must resolve to existing mcp/server.mjs")
})

test("index.mjs imports cleanly and exposes valid OpenCode plugin hooks", async () => {
  const mod = await import(pathToFileURL(resolve(ROOT, "index.mjs")).href)
  assert.equal(typeof mod.LessgravityPlugin, "function")
  assert.equal(mod.default, mod.LessgravityPlugin)

  // Ensure no extra unintended function exports that OpenCode's loader would invoke
  const exportedFns = Object.entries(mod).filter(([, value]) => typeof value === "function")
  assert.equal(exportedFns.length, 2) // LessgravityPlugin + default (same reference)

  const hooks = await mod.LessgravityPlugin({})
  assert.equal(typeof hooks, "object")
  assert.equal(typeof hooks.config, "function")
  assert.equal(typeof hooks["experimental.chat.system.transform"], "function")

  const mockConfig = {}
  await hooks.config(mockConfig)
  assert.equal(mockConfig.mcp?.lessgravity?.type, "local")
  assert.equal(mockConfig.mcp?.lessgravity?.enabled, true)
  assert.ok(existsSync(mockConfig.mcp.lessgravity.command[1]))
  assert.ok(mockConfig.instructions.some((p) => p.endsWith("AGENTS.md") && existsSync(p)))

  // Idempotent second call
  const instructionCount = mockConfig.instructions.length
  await hooks.config(mockConfig)
  assert.equal(mockConfig.instructions.length, instructionCount)

  // System transform hook does not throw
  const prevUrl = process.env.LESSGRAVITY_GATEWAY_URL
  try {
    process.env.LESSGRAVITY_GATEWAY_URL = "http://127.0.0.1:8787"
    const output = { system: [] }
    await hooks["experimental.chat.system.transform"]({}, output)
    assert.equal(output.system.length, 1)
    assert.match(output.system[0], /session_update_plan/)
  } finally {
    if (prevUrl === undefined) delete process.env.LESSGRAVITY_GATEWAY_URL
    else process.env.LESSGRAVITY_GATEWAY_URL = prevUrl
  }
})

test("all skills/*/SKILL.md have valid YAML frontmatter and markdown instructions", () => {
  const expectedSkills = [
    "lessgravity-memory",
    "lessgravity-subagents",
    "lessgravity-workspace",
    "lessgravity-terminals",
  ]

  for (const slug of expectedSkills) {
    const relPath = `skills/${slug}/SKILL.md`
    const fullPath = resolve(ROOT, relPath)
    assert.ok(existsSync(fullPath), `Missing skill file: ${relPath}`)
    const parsed = parseYamlFrontmatter(readFileSync(fullPath, "utf8"))
    assert.ok(parsed, `Invalid YAML frontmatter in ${relPath}`)
    assert.equal(parsed.fields.name, slug, `Skill name must match folder slug in ${relPath}`)
    assert.ok(parsed.fields.description && parsed.fields.description.length >= 20, `Missing description in ${relPath}`)
    assert.ok(parsed.body.length >= 100, `Expected non-trivial body in ${relPath}`)
  }
})

test("slash commands, specialist agents, icon, CI, and community files are valid", () => {
  for (const cmd of ["commands/plan.md", "commands/memory.md"]) {
    const parsed = parseYamlFrontmatter(readFileSync(resolve(ROOT, cmd), "utf8"))
    assert.ok(parsed, `Invalid frontmatter in ${cmd}`)
    assert.ok(parsed.fields.description, `Missing description in ${cmd}`)
    assert.ok(parsed.body.includes("$ARGUMENTS"), `Expected $ARGUMENTS placeholder in ${cmd}`)
  }

  for (const cmd of ["commands/plan.toml", "commands/memory.toml"]) {
    const content = readFileSync(resolve(ROOT, cmd), "utf8")
    assert.match(content, /^description\s*=\s*".+"/m)
    assert.match(content, /^prompt\s*=\s*"""/m)
    assert.ok(content.includes("{{args}}"), `Expected {{args}} placeholder in ${cmd}`)
  }

  for (const [file, name] of [
    ["agents/researcher.md", "researcher"],
    ["agents/reviewer.md", "reviewer"],
  ]) {
    const parsed = parseYamlFrontmatter(readFileSync(resolve(ROOT, file), "utf8"))
    assert.ok(parsed, `Invalid frontmatter in ${file}`)
    assert.equal(parsed.fields.name, name)
    assert.ok(parsed.fields.description)
    assert.ok(parsed.fields.tools)
  }

  const iconSvg = readFileSync(resolve(ROOT, "icon.svg"), "utf8")
  assert.match(iconSvg, /^<svg[\s\S]*<\/svg>\s*$/)

  const requiredFiles = [
    "README.md",
    "LICENSE",
    ".gitattributes",
    "CODE_OF_CONDUCT.md",
    "CONTRIBUTING.md",
    ".github/PULL_REQUEST_TEMPLATE.md",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/ISSUE_TEMPLATE/config.yml",
    ".github/workflows/ci.yml",
  ]
  for (const relPath of requiredFiles) {
    const fullPath = resolve(ROOT, relPath)
    assert.ok(existsSync(fullPath), `Missing required file: ${relPath}`)
    const content = readFileSync(fullPath, "utf8")
    assert.doesNotMatch(content, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, `Personal email must not appear in ${relPath}`)
  }
})

test("mcp/server.mjs handles NDJSON framing end-to-end against mock /v1/mcp gateway", async () => {
  const gateway = await startMockGateway()
  try {
    const token = "lg_test_token_ndjson_123"
    const sessionId = "sess_ndjson_42"

    const res = await runMcpChild(
      {
        PATH: process.env.PATH,
        LESSGRAVITY_GATEWAY_URL: gateway.url,
        LESSGRAVITY_GATEWAY_TOKEN: token,
        LESSGRAVITY_SESSION_ID: sessionId,
      },
      (stdin) => {
        const lines = [
          {
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: { protocolVersion: "2025-03-26", clientInfo: { name: "test-client", version: "1.0" } },
          },
          { jsonrpc: "2.0", method: "notifications/initialized" },
          { jsonrpc: "2.0", id: 2, method: "ping" },
          { jsonrpc: "2.0", id: 3, method: "tools/list", params: {} },
          {
            jsonrpc: "2.0",
            id: 4,
            method: "tools/call",
            params: {
              name: "session_temp_write",
              arguments: { filename: "MEMORY.md", content: "Привет, Lessgravity!" },
            },
          },
        ]
        for (const msg of lines) {
          stdin.write(`${JSON.stringify(msg)}\n`)
        }
      }
    )

    assert.equal(res.code, 0, `Unexpected exit code ${res.code}, stderr: ${res.stderr}`)
    const rawStdout = res.stdout.toString("utf8")
    assert.doesNotMatch(rawStdout, /^Content-Length:/i)

    const responses = rawStdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
    assert.equal(responses.length, 4, "Notification must not produce a response")

    const byId = new Map(responses.map((r) => [r.id, r]))

    assert.deepEqual(byId.get(1), {
      jsonrpc: "2.0",
      id: 1,
      result: {
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "lessgravity", version: "1.0.0" },
      },
    })

    assert.deepEqual(byId.get(2), { jsonrpc: "2.0", id: 2, result: {} })

    assert.equal(byId.get(3).result.tools.length, 2)
    assert.equal(byId.get(3).result.tools[0].name, "session_update_plan")

    const callPayload = JSON.parse(byId.get(4).result.content[0].text)
    assert.equal(callPayload.ok, true)
    assert.equal(callPayload.tool, "session_temp_write")
    assert.equal(callPayload.arguments.content, "Привет, Lessgravity!")
    assert.equal(callPayload.sessionId, sessionId)

    assert.equal(gateway.requests.length, 2)
    for (const req of gateway.requests) {
      assert.equal(req.method, "POST")
      assert.equal(req.url, "/v1/mcp")
      assert.equal(req.headers.authorization, `Bearer ${token}`)
      assert.equal(req.headers["content-type"], "application/json")
      assert.equal(req.headers.accept, "application/json")
      assert.equal(req.headers["x-lessgravity-session-id"], sessionId)
    }
  } finally {
    await gateway.close()
  }
})

test("mcp/server.mjs handles Content-Length framing (with split UTF-8 chunks) end-to-end", async () => {
  const gateway = await startMockGateway()
  try {
    const token = "lg_test_token_cl_456"
    const sessionId = "sess_cl_99"

    const res = await runMcpChild(
      {
        PATH: process.env.PATH,
        LESSGRAVITY_GATEWAY_URL: `${gateway.url}///`,
        LESSGRAVITY_GATEWAY_TOKEN: token,
        LESSGRAVITY_SESSION_ID: sessionId,
      },
      async (stdin) => {
        const frames = Buffer.concat([
          encodeContentLength({
            jsonrpc: "2.0",
            id: "init-1",
            method: "initialize",
            params: { protocolVersion: "2024-11-05" },
          }),
          encodeContentLength({ jsonrpc: "2.0", method: "notifications/initialized" }),
          encodeContentLength({ jsonrpc: "2.0", id: "ping-1", method: "ping" }),
          encodeContentLength({ jsonrpc: "2.0", id: "list-1", method: "tools/list" }),
          encodeContentLength({
            jsonrpc: "2.0",
            id: "call-1",
            method: "tools/call",
            params: {
              name: "session_update_plan",
              arguments: { title: "План внедрения MCP 🚀", steps: [{ title: "Готово", status: "done" }] },
            },
          }),
        ])

        // Split into arbitrary small slices to verify incremental buffer reassembly across headers & UTF-8 bodies
        const chunkSize = 19
        for (let offset = 0; offset < frames.length; offset += chunkSize) {
          stdin.write(frames.subarray(offset, offset + chunkSize))
          await new Promise((r) => setTimeout(r, 2))
        }
      }
    )

    assert.equal(res.code, 0, `Unexpected exit code ${res.code}, stderr: ${res.stderr}`)
    assert.match(res.stdout.toString("utf8"), /^Content-Length:\s*\d+\r\n\r\n/i)

    const responses = decodeContentLengthFrames(res.stdout)
    assert.equal(responses.length, 4)

    const byId = new Map(responses.map((r) => [r.id, r]))
    assert.equal(byId.get("init-1").result.protocolVersion, "2024-11-05")
    assert.deepEqual(byId.get("init-1").result.capabilities, { tools: {} })
    assert.deepEqual(byId.get("init-1").result.serverInfo, { name: "lessgravity", version: "1.0.0" })
    assert.deepEqual(byId.get("ping-1").result, {})
    assert.equal(byId.get("list-1").result.tools.length, 2)

    const callPayload = JSON.parse(byId.get("call-1").result.content[0].text)
    assert.equal(callPayload.tool, "session_update_plan")
    assert.equal(callPayload.arguments.title, "План внедрения MCP 🚀")
    assert.equal(callPayload.sessionId, sessionId)

    assert.equal(gateway.requests.length, 2)
    for (const req of gateway.requests) {
      assert.equal(req.url, "/v1/mcp")
      assert.equal(req.headers.authorization, `Bearer ${token}`)
      assert.equal(req.headers["x-lessgravity-session-id"], sessionId)
    }
  } finally {
    await gateway.close()
  }
})

test("mcp/server.mjs degrades gracefully without gateway env vars and survives malformed input", async () => {
  const res = await runMcpChild(
    {
      PATH: process.env.PATH,
    },
    (stdin) => {
      stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" })}\n`)
      stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`)
      stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "session_temp_list", arguments: {} } })}\n`)
      stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 4, method: "nonexistent/method" })}\n`)
      stdin.write(`not valid json at all\n`)
      stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 5, method: "ping" })}\n`)
    }
  )

  assert.equal(res.code, 0, `Unexpected exit code ${res.code}, stderr: ${res.stderr}`)
  const responses = res.stdout
    .toString("utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line))

  assert.equal(responses.length, 6)

  const byId = new Map(responses.filter((r) => r.id !== null).map((r) => [r.id, r]))
  const parseErr = responses.find((r) => r.id === null)

  assert.equal(byId.get(1).result.protocolVersion, "2025-03-26")
  assert.deepEqual(byId.get(2).result, { tools: [] })
  assert.equal(byId.get(3).result.isError, true)
  assert.match(byId.get(3).result.content[0].text, /LESSGRAVITY_GATEWAY_URL/)
  assert.equal(byId.get(4).error.code, -32601)
  assert.equal(parseErr?.error?.code, -32700)
  assert.deepEqual(byId.get(5).result, {})
})

test("mcp/server.mjs survives upstream gateway HTTP 502 error without crashing stdio loop", async () => {
  const errServer = http.createServer((_req, res) => {
    res.writeHead(502, { "Content-Type": "application/json" })
    res.end(JSON.stringify({ message: "Gateway temporarily unavailable" }))
  })
  await new Promise((done) => errServer.listen(0, "127.0.0.1", done))
  const port = errServer.address().port

  try {
    const res = await runMcpChild(
      {
        PATH: process.env.PATH,
        LESSGRAVITY_GATEWAY_URL: `http://127.0.0.1:${port}`,
        LESSGRAVITY_GATEWAY_TOKEN: "lg_token",
        LESSGRAVITY_SESSION_ID: "sess_err_1",
      },
      (stdin) => {
        stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" })}\n`)
        stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "session_temp_list", arguments: {} } })}\n`)
        stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 3, method: "ping" })}\n`)
      }
    )

    assert.equal(res.code, 0)
    const responses = res.stdout
      .toString("utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line))
    const byId = new Map(responses.map((r) => [r.id, r]))

    assert.equal(byId.get(1).error.code, -32000)
    assert.match(byId.get(1).error.message, /502/)
    assert.equal(byId.get(2).result.isError, true)
    assert.match(byId.get(2).result.content[0].text, /Gateway temporarily unavailable/)
    assert.deepEqual(byId.get(3).result, {})
  } finally {
    await new Promise((done) => errServer.close(done))
  }
})
