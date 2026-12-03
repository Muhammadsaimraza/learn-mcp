https://learn-mcp-step-02.saimraza-mcp.workers.dev/mcp

I learned how action-oriented tool descriptions, strict Zod schemas, MCP annotations (`readOnlyHint`, `destructiveHint`), and structured outputs (`structuredContent` with `isError: true`) determine whether an LLM reliably calls tools and recovers from missing records.
At first, both Claude and ChatGPT drafted notes in chat instead of calling `create_note`, and passing the per-request Workers `Env` binding caused TypeScript friction, which I fixed by sharpening the tool descriptions, standardizing `note:${id}` KV keys, and creating the MCP handler inside `fetch`.
Next, I want to build on this foundation by exploring MCP resources, prompt templates, richer database storage, and authentication in the upcoming steps.