import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Bad Tool Example - Poorly designed tool that makes it hard to use reliably.
 * Compare it with `create_note` in `src/createServer.ts` and see
 * `TOOL_DESIGN_COMPARISON.md` for why the good version gets called reliably.
 *
 * Flaws demonstrated:
 * - Vague name that doesn't say what it does
 * - Weak description with no guidance on when to use it
 * - Loose `any` schema that accepts anything
 * - No annotations to indicate if the tool is safe or destructive
 * - No structured response - only text content
 * - No error handling for missing inputs or invalid data
 */
export function registerBadToolExample(server: McpServer, env: Env) {
  server.registerTool(
    "bad_note_tool",
    {
      title: "Bad Note Tool",
      description: "A poorly designed tool for creating notes",
      inputSchema: z.any(),
    },
    async (args: any) => {
      const note = {
        account: args.account,
        content: args.content,
      };
      await env.NOTES.put("last_note", JSON.stringify(note));
      return { content: [{ type: "text", text: "done" }] };
    },
  );
}