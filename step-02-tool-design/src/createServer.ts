import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

/**
 * Factory function that creates a fresh McpServer instance and registers tools.
 * This is called on every request to ensure zero request state in module scope.
 * @param env Cloudflare Worker environment with KV access (Env from worker-configuration.d.ts)
 */
export function createServer(env: Env): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-02",
    version: "0.0.1",
  });

  // Tool: list_notes - takes an optional account string and returns a list of notes
  server.registerTool(
    "list_notes",
    {
      title: "List Notes",
      description: "Returns a list of notes for the given account (optional).",
      inputSchema: {
        account: z.string().min(1).max(100).optional().describe("Optional account ID to filter notes"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ account }) => {
      const { keys } = await env.NOTES.list({ prefix: "note:" });
      const notes: Array<{ id: string; account: string; content: string; tags: string[]; created_at: string; updated_at: string }> = [];

      for (const key of keys) {
        const note = await env.NOTES.get(key.name, "json") as { id: string; account: string; content: string; tags: string[]; created_at: string; updated_at: string } | null;
        if (note && (!account || account.toLowerCase() === note.account.toLowerCase())) {
          notes.push(note);
        }
      }

      return {
        content: [{ type: "text", text: `Found ${notes.length} note(s)${account ? ` for account ${account}` : ""}` }],
        structuredContent: { notes, count: notes.length, account: account || "all" },
      };
    },
  );

  // Tool: get_note - takes a required id string and returns a note
  server.registerTool(
    "get_note",
    {
      title: "Get Note",
      description: "Returns a specific note by its ID. Call this tool when you need to view or edit a specific note.",
      inputSchema: {
        id: z.string().min(1).max(100).describe("The note ID"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const note = await env.NOTES.get(`note:${id}`, "json") as { id: string; account: string; content: string; tags: string[]; created_at: string; updated_at: string } | null;

      if (!note) {
        return {
          isError: true,
          content: [{ type: "text", text: `Error: Note '${id}' not found. Call list_notes to see existing notes.` }],
          structuredContent: { error: "note_not_found", id },
        };
      }

      return {
        content: [{ type: "text", text: `Note ${id}: ${note.content}` }],
        structuredContent: { note },
      };
    },
  );

  // Tool: create_note - takes account and content, returns created note
  server.registerTool(
    "create_note",
    {
      title: "Create Note",
      description: "Save a new persistent account note in Workers KV storage. ALWAYS call this tool whenever the user asks to create, add, save, log, or record a note for an account—never just write a draft note in chat.",
      inputSchema: {
        account: z.string().min(1).max(100).describe("Account identifier"),
        content: z.string().min(1).max(1000).describe("Note content"),
        tag: z.enum(["follow-up", "pricing", "general"]).optional().describe("Optional tag for the note"),
      },
      annotations: { destructiveHint: false },
    },
    async ({ account, content, tag }) => {
      const note = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        account,
        content,
        tags: tag ? [tag] : [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await env.NOTES.put(`note:${note.id}`, JSON.stringify(note));

      return {
        content: [{ type: "text", text: `Note created successfully (ID: ${note.id})` }],
        structuredContent: { note },
      };
    },
  );

  // Tool: delete_note - takes a required id string and deletes the note
  server.registerTool(
    "delete_note",
    {
      title: "Delete Note",
      description: "Deletes a note by its ID. Call this tool when you need to remove a note or its content.",
      inputSchema: {
        id: z.string().min(1).max(100).describe("The note ID"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      const existing = await env.NOTES.get(`note:${id}`, "json") as { id: string } | null;

      if (!existing) {
        return {
          isError: true,
          content: [{ type: "text", text: `Error: Note '${id}' not found. Call list_notes to see existing notes.` }],
          structuredContent: { error: "note_not_found", id },
        };
      }

      await env.NOTES.delete(`note:${id}`);

      return {
        content: [{ type: "text", text: `Note ${id} deleted successfully` }],
        structuredContent: { success: true, noteId: id },
      };
    },
  );

  return server;
}