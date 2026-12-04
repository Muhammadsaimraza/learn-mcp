import { createMcpHandler } from "agents/mcp";
import { createServer } from "./createServer";

/**
 * Create the MCP handler inside the fetch handler so it closes over the
 * per-request `env` (which carries the NOTES KV binding). Zero module-level
 * request state: a fresh McpServer is built for every request.
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const mcpHandler = createMcpHandler(() => createServer(env));
    return mcpHandler(request, env, ctx);
  },
};