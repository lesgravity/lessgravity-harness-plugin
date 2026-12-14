#!/usr/bin/env node

import { realpathSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

const DEFAULT_PROTOCOL_VERSION = "2025-03-26"
const DEFAULT_TIMEOUT_MS = 600_000
const SERVER_INFO = Object.freeze({
  name: "lessgravity",
  version: "1.0.0",
})

const CRLF_SEP = Buffer.from("\r\n\r\n")
const LF_SEP = Buffer.from("\n\n")

function normalizeGatewayUrl(rawUrl) {
  return String(rawUrl || "").trim().replace(/\/+$/, "")
}

function parseTimeoutMs(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return DEFAULT_TIMEOUT_MS
  }
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0) {
    return DEFAULT_TIMEOUT_MS
  }
  return parsed
}

function parseSseJsonRpc(rawText) {
  let lastPayload = null
  const lines = rawText.split(/\r?\n/)
  let dataLines = []

  const flushEvent = () => {
    if (dataLines.length === 0) return
    const joined = dataLines.join("\n").trim()
    dataLines = []
    if (!joined || joined === "[DONE]") return
    try {
      const parsed = JSON.parse(joined)
      if (parsed && typeof parsed === "object") {
        lastPayload = parsed
      }
    } catch {
      // Ignore non-JSON SSE chunks
    }
  }

  for (const line of lines) {
    if (line.trim() === "") {
      flushEvent()
    } else if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).trimStart())
    }
  }
  flushEvent()
  return lastPayload
}

function normalizeRpcError(err) {
  if (err && typeof err === "object") {
    const code = typeof err.code === "number" ? err.code : -32000
    const message = typeof err.message === "string" && err.message ? err.message : "Lessgravity MCP gateway error"
    return err.data !== undefined ? { code, message, data: err.data } : { code, message }
  }
  return { code: -32000, message: String(err || "Lessgravity MCP gateway error") }
}

/**
 * Encodes a JSON-RPC payload using either NDJSON or Content-Length MCP stdio framing.
 */
export function encodeFrame(payload, framing = "ndjson") {
  const json = JSON.stringify(payload)
  if (framing === "content-length") {
    const body = Buffer.from(json, "utf8")
    const header = Buffer.from(`Content-Length: ${body.length}\r\n\r\n`, "utf8")
    return Buffer.concat([header, body])
  }
  return Buffer.from(`${json}\n`, "utf8")
}

/**
 * Incremental dual-transport stdio frame decoder supporting BOTH:
 * - Newline-delimited JSON-RPC (NDJSON)
 * - Content-Length: N\r\n\r\n framed JSON-RPC (LSP / MCP)
 */
export class DualStdioFramer {
  constructor() {
    this.buffer = Buffer.alloc(0)
    this.lastFraming = "ndjson"
  }

  push(chunk, eof = false) {
    if (chunk && chunk.length > 0) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, "utf8")
      this.buffer = this.buffer.length === 0 ? buf : Buffer.concat([this.buffer, buf])
    }
    return this.drain(eof)
  }

  drain(eof = false) {
    const frames = []

    while (this.buffer.length > 0) {
      // Strip leading CR/LF bytes between frames
      let start = 0
      while (start < this.buffer.length && (this.buffer[start] === 0x0d || this.buffer[start] === 0x0a)) {
        start += 1
      }
      if (start > 0) {
        this.buffer = this.buffer.subarray(start)
      }
      if (this.buffer.length === 0) break

      const firstByte = this.buffer[0]

      // NDJSON frame starts directly with '{' or '['
      if (firstByte === 0x7b || firstByte === 0x5b) {
        const nlIndex = this.buffer.indexOf(0x0a)
        if (nlIndex === -1) {
          if (!eof) break
          const raw = this.buffer.toString("utf8").trim()
          this.buffer = Buffer.alloc(0)
          if (raw) {
            this.lastFraming = "ndjson"
            frames.push({ framing: "ndjson", raw })
          }
          break
        }
        const raw = this.buffer.subarray(0, nlIndex).toString("utf8").replace(/\r$/, "")
        this.buffer = this.buffer.subarray(nlIndex + 1)
        this.lastFraming = "ndjson"
        if (raw.trim()) {
          frames.push({ framing: "ndjson", raw })
        }
        continue
      }

      // Check for Content-Length (or other HTTP-style) header block
      const crlfIdx = this.buffer.indexOf(CRLF_SEP)
      const lfIdx = this.buffer.indexOf(LF_SEP)
      let sepIdx = -1
      let sepLen = 0
      if (crlfIdx !== -1 && (lfIdx === -1 || crlfIdx < lfIdx)) {
        sepIdx = crlfIdx
        sepLen = 4
      } else if (lfIdx !== -1) {
        sepIdx = lfIdx
        sepLen = 2
      }

      if (sepIdx === -1) {
        // Detect invalid non-header single-line input so malformed NDJSON does not stall the stream
        const nlIndex = this.buffer.indexOf(0x0a)
        if (nlIndex !== -1) {
          const firstLine = this.buffer.subarray(0, nlIndex).toString("utf8").replace(/\r$/, "")
          if (!firstLine.includes(":")) {
            this.buffer = this.buffer.subarray(nlIndex + 1)
            frames.push({ framing: this.lastFraming, raw: firstLine })
            continue
          }
        }
        if (eof) {
          const raw = this.buffer.toString("utf8").trim()
          this.buffer = Buffer.alloc(0)
          if (raw) {
            frames.push({ framing: this.lastFraming, raw })
          }
        }
        break
      }

      const headerText = this.buffer.subarray(0, sepIdx).toString("utf8")
      const lengthMatch = headerText.match(/^content-length\s*:\s*(\d+)\s*$/im)
      if (!lengthMatch) {
        // Discard malformed header block without crashing stdio loop
        this.buffer = this.buffer.subarray(sepIdx + sepLen)
        frames.push({ framing: "content-length", parseError: "Missing or invalid Content-Length header" })
        continue
      }

      const contentLength = Number.parseInt(lengthMatch[1], 10)
      const bodyStart = sepIdx + sepLen
      const bodyEnd = bodyStart + contentLength

      if (this.buffer.length < bodyEnd) {
        if (eof) {
          this.buffer = Buffer.alloc(0)
          frames.push({ framing: "content-length", parseError: "Truncated Content-Length frame" })
        }
        break
      }

      const raw = this.buffer.subarray(bodyStart, bodyEnd).toString("utf8")
      this.buffer = this.buffer.subarray(bodyEnd)
      this.lastFraming = "content-length"
      frames.push({ framing: "content-length", raw })
    }

    return frames
  }
}

/**
 * Handles a single parsed JSON-RPC 2.0 MCP message and returns a response object (or null for notifications).
 */
export async function handleJsonRpcMessage(msg, options = {}) {
  const env = options.env || process.env
  const fetchImpl = options.fetch || globalThis.fetch

  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return {
      jsonrpc: "2.0",
      id: null,
      error: { code: -32600, message: "Invalid Request" },
    }
  }

  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined
  const id = hasId ? msg.id : undefined
  const method = typeof msg.method === "string" ? msg.method : ""

  // Notifications require no JSON-RPC response
  if (!hasId) {
    return null
  }

  if (!method) {
    return {
      jsonrpc: "2.0",
      id,
      error: { code: -32600, message: "Invalid Request: missing method" },
    }
  }

  if (method === "initialize") {
    const requestedVersion =
      typeof msg.params?.protocolVersion === "string" && msg.params.protocolVersion.trim()
        ? msg.params.protocolVersion.trim()
        : DEFAULT_PROTOCOL_VERSION

    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: requestedVersion,
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
      },
    }
  }

  if (method === "ping") {
    return {
      jsonrpc: "2.0",
      id,
      result: {},
    }
  }

  if (method === "tools/list" || method === "tools/call") {
    return forwardToGateway({ id, method, params: msg.params ?? {} }, { env, fetchImpl })
  }

  return {
    jsonrpc: "2.0",
    id,
    error: {
      code: -32601,
      message: `Method not found: ${method}`,
    },
  }
}

async function forwardToGateway(req, { env, fetchImpl }) {
  const gatewayUrl = normalizeGatewayUrl(env.LESSGRAVITY_GATEWAY_URL)
  const gatewayToken = String(env.LESSGRAVITY_GATEWAY_TOKEN || "").trim()
  const sessionId = String(env.LESSGRAVITY_SESSION_ID || "").trim()

  if (!gatewayUrl || !gatewayToken) {
    if (req.method === "tools/list") {
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: { tools: [] },
      }
    }
    return {
      jsonrpc: "2.0",
      id: req.id,
      result: {
        isError: true,
        content: [
          {
            type: "text",
            text: "Lessgravity gateway is not configured: LESSGRAVITY_GATEWAY_URL and LESSGRAVITY_GATEWAY_TOKEN are required.",
          },
        ],
      },
    }
  }

  const endpoint = `${gatewayUrl}/v1/mcp`
  const headers = {
    Authorization: `Bearer ${gatewayToken}`,
    "Content-Type": "application/json",
    Accept: "application/json",
    ...(sessionId ? { "X-Lessgravity-Session-Id": sessionId } : {}),
  }

  const timeoutMs = parseTimeoutMs(env.LESSGRAVITY_MCP_TIMEOUT_MS)
  const signal = timeoutMs > 0 && typeof AbortSignal?.timeout === "function" ? AbortSignal.timeout(timeoutMs) : undefined

  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: req.id,
        method: req.method,
        params: req.params,
      }),
      ...(signal ? { signal } : {}),
    })

    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase()
    const rawText = await response.text()

    let payload = null
    if (contentType.includes("text/event-stream")) {
      payload = parseSseJsonRpc(rawText)
    } else if (rawText.trim()) {
      try {
        payload = JSON.parse(rawText)
      } catch {
        payload = null
      }
    }

    if (payload && typeof payload === "object") {
      if (payload.error && payload.result === undefined) {
        return {
          jsonrpc: "2.0",
          id: req.id,
          error: normalizeRpcError(payload.error),
        }
      }
      if (payload.result !== undefined) {
        return {
          jsonrpc: "2.0",
          id: req.id,
          result: payload.result,
        }
      }
      if (response.ok) {
        return {
          jsonrpc: "2.0",
          id: req.id,
          result: payload,
        }
      }
    }

    const detail =
      (payload && typeof payload.message === "string" && payload.message) ||
      rawText.trim().slice(0, 500) ||
      response.statusText ||
      "Unexpected empty response"
    const errorMessage = `Lessgravity gateway HTTP ${response.status}: ${detail}`

    if (req.method === "tools/call") {
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: {
          isError: true,
          content: [{ type: "text", text: errorMessage }],
        },
      }
    }

    return {
      jsonrpc: "2.0",
      id: req.id,
      error: {
        code: -32000,
        message: errorMessage,
      },
    }
  } catch (err) {
    const message = `Failed to reach Lessgravity gateway (${endpoint}): ${err instanceof Error ? err.message : String(err)}`
    if (req.method === "tools/call") {
      return {
        jsonrpc: "2.0",
        id: req.id,
        result: {
          isError: true,
          content: [{ type: "text", text: message }],
        },
      }
    }
    return {
      jsonrpc: "2.0",
      id: req.id,
      error: {
        code: -32000,
        message,
      },
    }
  }
}

/**
 * Attaches the MCP JSON-RPC bridge to readable/writable streams (defaults to process.stdin / process.stdout).
 */
export function startStdioBridge(options = {}) {
  const input = options.input || process.stdin
  const output = options.output || process.stdout
  const env = options.env || process.env
  const fetchImpl = options.fetch || globalThis.fetch

  const framer = new DualStdioFramer()

  const writeResponse = (payload, framing) => {
    if (!payload || output.destroyed || output.writableEnded) return
    try {
      output.write(encodeFrame(payload, framing))
    } catch {
      // Ignore broken pipe when host harness closes stdout
    }
  }

  const processFrame = async (frame) => {
    if (frame.parseError) {
      writeResponse(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: `Parse error: ${frame.parseError}` },
        },
        frame.framing
      )
      return
    }

    let parsed
    try {
      parsed = JSON.parse(frame.raw)
    } catch {
      writeResponse(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error: invalid JSON" },
        },
        frame.framing
      )
      return
    }

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        writeResponse(
          {
            jsonrpc: "2.0",
            id: null,
            error: { code: -32600, message: "Invalid Request: empty batch" },
          },
          frame.framing
        )
        return
      }
      const results = (
        await Promise.all(parsed.map((item) => handleJsonRpcMessage(item, { env, fetchImpl })))
      ).filter((item) => item !== null)
      if (results.length > 0) {
        writeResponse(results, frame.framing)
      }
      return
    }

    const response = await handleJsonRpcMessage(parsed, { env, fetchImpl })
    if (response !== null) {
      writeResponse(response, frame.framing)
    }
  }

  const dispatchFrames = (frames) => {
    for (const frame of frames) {
      processFrame(frame).catch((err) => {
        writeResponse(
          {
            jsonrpc: "2.0",
            id: null,
            error: {
              code: -32603,
              message: `Internal error: ${err instanceof Error ? err.message : String(err)}`,
            },
          },
          frame.framing
        )
      })
    }
  }

  input.on("data", (chunk) => {
    dispatchFrames(framer.push(chunk, false))
  })

  input.on("end", () => {
    dispatchFrames(framer.push(null, true))
  })

  input.on("error", () => {
    // Keep process resilient on unexpected stream errors
  })

  output.on("error", () => {
    // Ignore EPIPE when parent closes stdio
  })

  return { framer }
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return resolve(process.argv[1]) === fileURLToPath(import.meta.url)
  }
}

if (isExecutedDirectly()) {
  startStdioBridge()
}
