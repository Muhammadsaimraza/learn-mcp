import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { z } from "zod";

interface NoteRecord {
  id: string;
  account: string;
  content: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

/**
 * Factory function that creates a fresh McpServer instance and registers
 * tools, resources, and prompts on every request (zero module-level state).
 */
export function createServer(env: Env): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-03",
    version: "0.0.1",
  });

  // Helper to notify connected clients when the resource list changes
  async function notifyNotesChanged() {
    try {
      await server.sendResourceListChanged();
    } catch {
      // Stateless HTTP requests without an open stream will safely ignore this
    }
  }

  // Tool: list_notes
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
      const notesData: NoteRecord[] = [];

      for (const key of keys) {
        const note = (await env.NOTES.get(key.name, "json")) as NoteRecord | null;
        if (note && (!account || account.toLowerCase() === note.account.toLowerCase())) {
          notesData.push(note);
        }
      }

      return {
        content: [{ type: "text", text: notesData.length ? `Found ${notesData.length} note(s):\n` + notesData.map((n) => `- [${n.id}] ${n.account} (${(n.tags || []).join(", ") || "general"}): ${n.content}`).join("\n") : "Found 0 notes." }],
        structuredContent: { notes: notesData, count: notesData.length, account: account || "all" },
      };
    },
  );

  // Tool: get_note
  server.registerTool(
    "get_note",
    {
      title: "Get Note",
      description: "Returns a specific note by its ID.",
      inputSchema: {
        id: z.string().min(1).max(100).describe("The note ID"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const note = (await env.NOTES.get(`note:${id}`, "json")) as NoteRecord | null;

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

  // Tool: create_note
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
      const note: NoteRecord = {
        id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        account,
        content,
        tags: tag ? [tag] : [],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      await env.NOTES.put(`note:${note.id}`, JSON.stringify(note));
      await notifyNotesChanged();

      return {
        content: [{ type: "text", text: `Note created successfully (ID: ${note.id})` }],
        structuredContent: { note },
      };
    },
  );

  // Tool: delete_note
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
      const existing = (await env.NOTES.get(`note:${id}`, "json")) as { id: string } | null;

      if (!existing) {
        return {
          isError: true,
          content: [{ type: "text", text: `Error: Note '${id}' not found. Call list_notes to see existing notes.` }],
          structuredContent: { error: "note_not_found", id },
        };
      }

      await env.NOTES.delete(`note:${id}`);
      await notifyNotesChanged();

      return {
        content: [{ type: "text", text: `Note ${id} deleted successfully` }],
        structuredContent: { success: true, noteId: id },
      };
    },
  );

  // Resource Template: note://{id}
  server.registerResource(
    "note",
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const { keys } = await env.NOTES.list({ prefix: "note:" });
        const resources = [];

        for (const key of keys) {
          const note = (await env.NOTES.get(key.name, "json")) as NoteRecord | null;
          if (note) {
            const tagLabel = note.tags && note.tags.length > 0 ? note.tags.join(", ") : "general";
            resources.push({
              uri: `note://${note.id}`,
              name: `${note.account} (${tagLabel})`,
              description: note.content.slice(0, 80),
              mimeType: "text/plain",
            });
          }
        }

        return { resources };
      },
    }),
    {
      title: "Account Note",
      description: "Read-only account note stored in Stockroom Notes.",
      mimeType: "text/plain",
    },
    async (uri, { id }) => {
      const noteId = Array.isArray(id) ? id[0] : id;
      const note = (await env.NOTES.get(`note:${noteId}`, "json")) as NoteRecord | null;

      if (!note) {
        throw new Error(`Note '${noteId}' not found`);
      }

      const tagLabel = note.tags && note.tags.length > 0 ? note.tags.join(", ") : "general";
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "text/plain",
            text: `Account: ${note.account}\nTags: ${tagLabel}\nCreated: ${note.created_at}\n\n${note.content}`,
          },
        ],
      };
    },
  );

  // Prompt: summarize_notes
  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize My Notes",
      description: "Generate a concise weekly manager summary of Stockroom account notes, optionally filtered by tag.",
      argsSchema: {
        tag: z.string().optional().describe("Optional tag to filter notes (e.g., pricing, follow-up, general)"),
      },
    },
    ({ tag }) => {
      const filterInstruction = tag
        ? `Focus specifically on notes tagged "${tag}".`
        : "Include all accounts and tags.";

      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: `Please review my Stockroom account notes using the list_notes tool (and any attached note:// resources) and prepare a concise weekly manager summary. ${filterInstruction} Group key updates by account and list clear next-step action items.`,
            },
          },
        ],
      };
    },
  );

  return server;
}

