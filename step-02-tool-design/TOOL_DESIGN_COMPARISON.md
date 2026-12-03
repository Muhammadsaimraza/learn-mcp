# Tool Design Comparison: Good vs Bad

This document compares a well-designed tool (`create_note` in `src/createServer.ts`) with a deliberately poorly designed one (`bad_note_tool` in `src/badToolExample.ts`).

---

## Good Tool: `create_note` (in `src/createServer.ts`)

```typescript
server.registerTool(
  "create_note",
  {
    title: "Create Note",
    description: "Creates a new note for the given account.",
    inputSchema: {
      account: z.string().min(1).max(100).describe("Account identifier"),
      content: z.string().min(1).max(1000).describe("Note content"),
      tag: z.enum(["follow-up", "pricing", "general"]).optional().describe("Optional tag for the note"),
    },
    annotations: { destructiveHint: false },
  },
  async ({ account, content, tag }) => {
    const note = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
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
```

### Why This Design Works

| Design Choice | Benefit |
|---------------|---------|
| **Clear, specific name** (`create_note`) | Model knows exactly what the tool does |
| **Descriptive title** ("Create Note") | Human-readable, confirms tool purpose |
| **Specific description** ("Creates a new note for the given account") | Model understands when to use it |
| **Tight Zod schema** (`z.string().min(1).max(100)`, `z.enum([...])`) | Catches invalid input before it reaches the handler; model sees valid ranges |
| **Field descriptions** (`.describe("...")`) | Model knows what each field expects |
| **Required vs optional clear** (`account`, `content` required; `tag` optional) | Model knows what it must provide |
| **Annotations** (`destructiveHint: false`) | Model knows this is a safe write operation |
| **Structured error responses** (`isError: true` with `structuredContent`) | Model can handle errors programmatically |
| **Structured success responses** with `structuredContent` | Model gets typed data back, not just text |
| **Content length limits** (`max(100)`, `max(1000)`) | Prevents abuse and token bloat |
| **Proper key namespace** (`note:${id}`) | No collisions with other KV data |

---

## Bad Tool: `bad_note_tool` (in `src/badToolExample.ts`)

```typescript
server.registerTool(
  "bad_note_tool",
  {
    title: "Bad Note Tool",
    description: "A poorly designed tool for creating notes",
    inputSchema: z.any(),
    // No annotations
  },
  async ({ account, content }) => {
    const note = { ... };
    // No validation, no error handling, no structured response
    return { ... };
  },
);
```

### Why This Design Fails

| Flaw | Consequence |
|------|-------------|
| **Vague name** (`bad_note_tool`) | Model doesn't know if it creates, reads, updates, or deletes |
| **Weak description** ("A poorly designed tool...") | No guidance on when to use it |
| **Loose schema** (`z.any()`) | Accepts any input; model sends garbage; runtime errors at runtime |
| **No field descriptions** | Model has no clue what fields mean or expect |
| **No required vs optional** | Model guesses and often omits required fields |
| **No annotations** | Model can't infer safety (read-only? destructive?) |
| **No structured responses** | Model gets text blob, not typed data; can't programmatically check success |
| **No validation or error handling** | Silently fails or corrupts data |
| **No length limits** | Token bloat, injection risk |
| **No key namespace** | Collides with other KV data |

---

## Real-World Impact

| Scenario | Good Tool | Bad Tool |
|----------|-----------|----------|
| **Model calls with wrong field name** | Rejected by schema before execution | Executes, corrupts data silently |
| **Model omits required `account`** | Rejected with clear error | Creates orphaned note with no account |
| **Model passes huge `content`** | Rejected at 1000 chars | Token bloat, potential DoS |
| **Model calls for read-only workflow** | `destructiveHint: false` signals safety | Model can't distinguish from destructive tools |
| **Note not found on `get_note`** | Returns `isError: true` with typed error | Throws or returns confusing text |
| **Debugging / logging** | `structuredContent` gives typed JSON | Must parse fragile text strings |

---

## Summary

A well-designed tool is a **contract** between the server and the model:
- **Schema** = "what I accept" (validated at call time)
- **Description** = "when to use me" (guides model selection)
- **Annotations** = "what I do" (safety hints for model)
- **Structured responses** = "what I return" (machine-readable)

The bad tool is a **guessing game** — the model must guess the shape, meaning, and behavior, leading to unreliable calls, silent data corruption, and frustrating debugging.

**Rule of thumb**: If you can't describe a tool's inputs, outputs, and purpose in one sentence each, the tool is not ready for production.