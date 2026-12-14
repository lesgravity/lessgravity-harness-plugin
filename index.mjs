import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const PLUGIN_ROOT = dirname(fileURLToPath(import.meta.url))
const MCP_SERVER_PATH = resolve(PLUGIN_ROOT, "mcp", "server.mjs")
const AGENTS_MD_PATH = resolve(PLUGIN_ROOT, "AGENTS.md")

/**
 * Native OpenCode plugin entrypoint for Lessgravity.
 *
 * Registers the zero-dependency Lessgravity stdio MCP bridge and AGENTS.md instructions
 * into OpenCode's runtime configuration without requiring any external npm dependencies.
 *
 * @param {Record<string, unknown>} [_ctx]
 * @returns {Promise<Record<string, (...args: unknown[]) => unknown>>}
 */
export async function LessgravityPlugin(_ctx = {}) {
  return {
    async config(cfg) {
      if (!cfg || typeof cfg !== "object") return

      if (!cfg.mcp || typeof cfg.mcp !== "object") {
        cfg.mcp = {}
      }

      if (!cfg.mcp.lessgravity) {
        cfg.mcp.lessgravity = {
          type: "local",
          command: ["node", MCP_SERVER_PATH],
          enabled: true,
        }
      }

      if (!Array.isArray(cfg.instructions)) {
        cfg.instructions = []
      }

      if (!cfg.instructions.includes(AGENTS_MD_PATH)) {
        cfg.instructions.push(AGENTS_MD_PATH)
      }
    },

    async "experimental.chat.system.transform"(_input, output) {
      if (!output || !Array.isArray(output.system)) return

      const gatewayUrl = String(process.env.LESSGRAVITY_GATEWAY_URL || "").trim()
      if (!gatewayUrl) return

      const sessionId = String(process.env.LESSGRAVITY_SESSION_ID || "").trim()
      const hint = [
        "Lessgravity MCP bridge is connected (`lessgravity`).",
        "Prefer OpenCode's native file, search, edit, and bash tools for local workspace operations.",
        "Use `lessgravity` MCP tools for platform capabilities: `session_update_plan`, `session_ask_user`, `session_set_title`, `session_temp_*`, `subagent_*`/`agent_delegate*`, `followg_*`, and persistent `terminal_*`.",
        sessionId ? `Active Lessgravity session: ${sessionId}.` : "",
      ]
        .filter(Boolean)
        .join(" ")

      if (!output.system.includes(hint)) {
        output.system.push(hint)
      }
    },
  }
}

export default LessgravityPlugin
