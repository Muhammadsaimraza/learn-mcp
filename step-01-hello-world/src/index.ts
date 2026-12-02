import { createMcpHandler } from "agents/mcp";
import { createServer } from "./createServer";

/**
 * Create the MCP handler once at module level with a factory function.
 * The factory is called on every request, ensuring a fresh McpServer instance.
 * Zero request state is kept in module scope.
 */
const mcpHandler = createMcpHandler(createServer);

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    return mcpHandler(request, env, ctx);
  },
};
