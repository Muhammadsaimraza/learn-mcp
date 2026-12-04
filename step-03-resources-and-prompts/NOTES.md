https://learn-mcp-step-03.saimraza-mcp.workers.dev/mcp

## The Three MCP Primitives & Control
- **Tools (`list_notes`, `get_note`, `create_note`, `delete_note`):** Model-controlled. The LLM decides when to call a tool based on user intent and passes structured arguments.
- **Resources (`note://{id}`):** App/user-controlled read-only context exposed at a stable URI via `resources/list` and `resources/read`.
- **Prompts (`summarize_notes`):** User-controlled reusable message templates selected directly by the person from a menu or slash command.

## Why List-Changed Notifications Only Reach Active Streams
- When `create_note` or `delete_note` runs, the server calls `server.sendResourceListChanged()`. In MCP over HTTP, notifications are pushed over an open SSE/streamable HTTP session on that specific Worker instance. Because Cloudflare Workers handle stateless HTTP requests without long-lived shared memory across isolates, clients without an active stream simply refresh via `resources/list` on their next request—which is expected and safe for this architecture.

## Why MCP Prompts Are Rarely Used Today vs. Skills over MCP (Step 10)
- Prompts are static templates that the **user** has to remember and pick manually, and client support varies across hosts.
- In contrast, **MCP Skills** (Step 10, served via `skill://` resources) are loaded dynamically by the **model** only when a task matches the skill's description, making reusable workflows automatic and portable across clients.

## Tool vs. Resource vs. Prompt Audit
- `create_note` & `delete_note` → **Tools** (they mutate state in Workers KV, so the model must invoke them explicitly).
- `list_notes` & `get_note` → **Tools** (useful when the model needs to search/filter notes autonomously during reasoning).
- `note://{id}` → **Resource Template** (ideal for read-only account notes that a user or host app wants to attach directly to conversation context).
- `summarize_notes` → **Prompt** (fits a recurring manager summary workflow triggered on demand, though in production a `skill://` resource would scale better across clients).

## Client Observations (Claude & ChatGPT)
- **Claude (`claude.ai`):** Exposes both tools and the `Summarize My Notes` prompt directly in the Plugins/Connectors menu (`summarize_notes_text`), allowing one-click weekly summaries.
- **ChatGPT (Custom MCP Connector):** Connects cleanly and executes the underlying KV tools (`list_notes`, etc.) to build the manager summary, though ChatGPT's custom connector UI does not yet expose separate resource (`note://`) or prompt pickers.

## Reflection
I learned how tools, resources, and prompts divide control between the model, the host app, and the user, and how `ResourceTemplate` exposes dynamic KV records cleanly at `note://{id}` URIs.
The trickiest part was getting Claude Code to finish editing `src/createServer.ts` and making `list_notes` return full note details in plain text so `summarize_notes` could summarize every account accurately, which I solved by updating `createServer.ts` directly and redeploying to Workers.
Next, I want to learn how MCP apps, widgets (`ui://`), and `skill://` resources build on top of this resource layer in the upcoming steps.
