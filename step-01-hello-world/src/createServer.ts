import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Factory function that creates a fresh McpServer instance and registers tools.
 * This is called on every request to ensure zero request state in module scope.
 */
export function createServer(): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-01",
    version: "0.0.1",
  });

  // Tool: greet - takes a required name string and returns a friendly greeting
  server.registerTool(
    "greet",
    {
      title: "Greet",
      description: "Returns a friendly greeting for the given name.",
      inputSchema: {
        name: z.string().min(1).max(100).describe("The name to greet"),
      },
    },
    async ({ name }) => {
      const greeting = `Hello, ${name}! Welcome to Stockroom's MCP server.`;
      return {
        content: [{ type: "text", text: greeting }],
        structuredContent: { greeting, name },
      };
    }
  );

  // Tool: get_time - takes an optional IANA timezone string and returns the current time
  server.registerTool(
    "get_time",
    {
      title: "Get Current Time",
      description: "Returns the current time in the specified IANA timezone (defaults to UTC).",
      inputSchema: {
        timezone: z
          .string()
          .optional()
          .describe("IANA timezone identifier (e.g., 'America/New_York', 'Europe/London', 'Asia/Tokyo'). Defaults to UTC."),
      },
    },
    async ({ timezone }) => {
      const now = new Date();
      let timeString: string;
      let usedTimezone = "UTC";

      if (timezone) {
        try {
          timeString = now.toLocaleString("en-US", {
            timeZone: timezone,
            hour12: false,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          });
          usedTimezone = timezone;
        } catch {
          // If invalid timezone, fall back to UTC
          timeString = now.toISOString().replace("T", " ").substring(0, 19);
        }
      } else {
        timeString = now.toISOString().replace("T", " ").substring(0, 19);
      }

      const result = `Current time in ${usedTimezone}: ${timeString}`;
      return {
        content: [{ type: "text", text: result }],
        structuredContent: { time: timeString, timezone: usedTimezone },
      };
    }
  );

  return server;
}
