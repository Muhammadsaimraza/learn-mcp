import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { AuthContext } from "./auth";

interface NoteRecord {
  id: string;
  orgId: string;
  userId: string;
  account: string;
  content: string;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export function buildUserNotePrefix(orgId: string, userId: string): string {
  return `org:${orgId}:user:${userId}:note:`;
}

export function buildUserNoteKey(orgId: string, userId: string, noteId: string): string {
  return `${buildUserNotePrefix(orgId, userId)}${noteId}`;
}

export function createServer(env: Env, auth: AuthContext): McpServer {
  const server = new McpServer({
    name: "learn-mcp-step-04",
    version: "0.0.1",
  });

  const userPrefix = buildUserNotePrefix(auth.orgId, auth.userId);

  async function notifyNotesChanged() {
    try {
      await server.sendResourceListChanged();
    } catch {
      // Ignore on stateless requests without an open SSE stream
    }
  }

  server.registerTool(
    "list_notes",
    {
      title: "List Notes",
      description: "Returns notes belonging to the signed-in user in their active company.",
      inputSchema: {
        account: z.string().min(1).max(100).optional().describe("Optional account ID to filter notes"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ account }) => {
      const { keys } = await env.NOTES.list({ prefix: userPrefix });
      const notesData: NoteRecord[] = [];

      for (const key of keys) {
        const note = (await env.NOTES.get(key.name, "json")) as NoteRecord | null;
        if (
          note &&
          note.orgId === auth.orgId &&
          note.userId === auth.userId &&
          (!account || account.toLowerCase() === note.account.toLowerCase())
        ) {
          notesData.push(note);
        }
      }

      const textSummary = notesData.length
        ? `Found ${notesData.length} note(s):\n` +
          notesData
            .map((n) => `- [${n.id}] ${n.account} (${(n.tags || []).join(", ") || "general"}): ${n.content}`)
            .join("\n")
        : "Found 0 notes.";

      return {
        content: [{ type: "text" as const, text: textSummary }],
        structuredContent: { notes: notesData, count: notesData.length, account: account || "all" },
      };
    },
  );

  server.registerTool(
    "get_note",
    {
      title: "Get Note",
      description: "Returns a specific note by its ID if owned by the signed-in user in their active company.",
      inputSchema: {
        id: z.string().min(1).max(100).describe("The note ID"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id }) => {
      const note = (await env.NOTES.get(buildUserNoteKey(auth.orgId, auth.userId, id), "json")) as NoteRecord | null;

      if (!note || note.orgId !== auth.orgId || note.userId !== auth.userId) {
        return {
          isError: true,
          content: [{ type: "text" as const, text: `Error: Note '${id}' not found.` }],
          structuredContent: { error: "note_not_found", id },
        };
      }

      return {
        content: [{ type: "text" as const, text: `Note ${id}: ${note.content}` }],
        structuredContent: { note },
      };
    },
  );

  server.registerTool(
    "create_note",
    {
      title: "Create Note",
      description: "Save a new persistent account note scoped to the signed-in user and active company.",
      inputSchema: {
        account: z.string().min(1).max(100).describe("Account identifier"),
        content: z.string().min(1).max(1000).describe("Note content"),
        tag: z.enum(["follow-up", "pricing", "general"]).optional().describe("Optional tag for the note"),
      },
      annotations: { destructiveHint: false },
    },
    async ({ account, content, tag }) => {
      const now = new Date().toISOString();
      const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const note: NoteRecord = {
        id: noteId,
        orgId: auth.orgId,
        userId: auth.userId,
        account,
        content,
        tags: tag ? [tag] : [],
        created_at: now,
        updated_at: now,
      };

      await env.NOTES.put(buildUserNoteKey(auth.orgId, auth.userId, note.id), JSON.stringify(note));
      await notifyNotesChanged();

      return {
        content: [{ type: "text" as const, text: `Note created successfully (ID: ${note.id})` }],
        structuredContent: { note },
      };
    },
  );

  server.registerTool(
    "delete_note",
    {
      title: "Delete Note",
      description: "Deletes a note by its ID if owned by the signed-in user in their active company.",
      inputSchema: {
        id: z.string().min(1).max(100).describe("The note ID"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ id }) => {
      const key = buildUserNoteKey(auth.orgId, auth.userId, id);
      const existing = (await env.NOTES.get(key, "json")) as NoteRecord | null;

      if (!existing || existing.orgId !== auth.orgId || existing.userId !== auth.userId) {
        return {
          isError: true,
          content: [{ type: "text" as const, text: `Error: Note '${id}' not found.` }],
          structuredContent: { error: "note_not_found", id },
        };
      }

      await env.NOTES.delete(key);
      await notifyNotesChanged();

      return {
        content: [{ type: "text" as const, text: `Note ${id} deleted successfully` }],
        structuredContent: { success: true, noteId: id },
      };
    },
  );

  server.registerTool(
    "list_company_members",
    {
      title: "List Company Members",
      description: "Admin-only tool that lists members in the signed-in user's active company.",
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async () => {
      if (auth.role !== "admin" && auth.role !== "owner") {
        return {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: `403 Forbidden: Role '${auth.role}' is not authorized to list company members. Admin role required.`,
            },
          ],
          structuredContent: { error: "forbidden", status: 403, requiredRole: "admin", currentRole: auth.role },
        };
      }

      const rows = await env.learn_mcp_step_04_auth
        .prepare(
          "SELECT m.userId, u.email, u.name, m.role, m.createdAt FROM member m JOIN user u ON u.id = m.userId WHERE m.organizationId = ?",
        )
        .bind(auth.orgId)
        .all<{ userId: string; email: string; name: string; role: string; createdAt: string }>();

      const members = rows.results || [];
      return {
        content: [
          {
            type: "text" as const,
            text:
              `Company ${auth.orgId} has ${members.length} member(s):\n` +
              members.map((m) => `- ${m.name} (${m.email}) — role: ${m.role}`).join("\n"),
          },
        ],
        structuredContent: { organizationId: auth.orgId, members },
      };
    },
  );

  server.registerResource(
    "note",
    new ResourceTemplate("note://{id}", {
      list: async () => {
        const { keys } = await env.NOTES.list({ prefix: userPrefix });
        const resources = [];

        for (const key of keys) {
          const note = (await env.NOTES.get(key.name, "json")) as NoteRecord | null;
          if (note && note.orgId === auth.orgId && note.userId === auth.userId) {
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
      description: "Read-only account note owned by the signed-in user.",
      mimeType: "text/plain",
    },
    async (uri, { id }) => {
      const rawId = Array.isArray(id) ? id[0] : id;
      if (!rawId) {
        throw new Error("Note ID is required");
      }
      const note = (await env.NOTES.get(buildUserNoteKey(auth.orgId, auth.userId, rawId), "json")) as NoteRecord | null;

      if (!note || note.orgId !== auth.orgId || note.userId !== auth.userId) {
        throw new Error(`Note '${rawId}' not found`);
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

  server.registerPrompt(
    "summarize_notes",
    {
      title: "Summarize My Notes",
      description: "Generate a concise weekly manager summary of the signed-in user's Stockroom account notes.",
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
              text: `Please review my Stockroom account notes using list_notes and prepare a concise weekly manager summary. ${filterInstruction} Group key updates by account and list clear next-step action items.`,
            },
          },
        ],
      };
    },
  );

  return server;
}
