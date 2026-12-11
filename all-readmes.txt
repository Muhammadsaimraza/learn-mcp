========================================
FOLDER: step-09-generative-ui-mcp-apps
========================================
# Step 09: Generative UI with MCP Apps

Give the server a face. Tools return interactive React widgets (tables, charts, forms) that render inside the chat in Claude and ChatGPT, and the model picks which widget to show based on what the user asked.

> ðŸ¬ **Stockroom's ask:** Customers' staff find long text tables hard to read in a chat. Stockroom wants real screens (an orders table, a sales chart, an order form) that appear in Claude and ChatGPT when someone asks.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [20.1 What is an MCP extension?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/what-an-mcp-extension-is/). Extensions, their stages and fallbacks.
- [20.2 When does a screen beat text?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/when-a-screen-beats-text/). When a widget is worth it.
- [20.3 How does a tool get a screen?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-an-mcp-app-works/). The `ui://` resource, the tool pointer, the sandbox and messaging.
- [20.6 What can the page reach?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/the-sandbox/). What the iframe can and cannot do.
- [20.9 What if the AI app shows no screens?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/a-text-answer-behind-every-screen/). Making the same widget work in Claude and ChatGPT.

**Official docs.** Keep these open while you build:

- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview). The standard for interactive UI in MCP.
- [MCP Apps: build an app](https://modelcontextprotocol.io/extensions/apps/build). Registering `ui://` resources and linking them to tools.
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). Which clients render MCP Apps today.

## Why this step matters

Text is a poor interface for data. MCP Apps is the open standard for interactive UI in MCP: the server ships an HTML/JS app as a `ui://` resource, and the host renders it in a sandboxed frame. Building with the standard `@modelcontextprotocol/ext-apps` APIs, and nothing client-specific, lets one server work in both Claude and ChatGPT.

## Why this technology in an MCP server: MCP Apps (interactive UI in the chat)

- **What it is.** MCP Apps is the MCP extension for interactive UI. The server registers an HTML/JS app as a `ui://` resource, a tool points to it, and the host renders it in a sandboxed frame inside the chat. It grew out of the community's MCP-UI project and OpenAI's Apps SDK, and it was MCP's first official extension, so the same app works in ChatGPT, Claude, Goose and Visual Studio Code. Real products already ship this way: AllTrails, for example, shows hikes on a map right in the chat ([MCP blog](https://blog.modelcontextprotocol.io/posts/mcp-turns-two/)). We build the apps with React.
- **Why an MCP server uses it.** Text is a poor way to show a table of orders, a chart or a form. MCP Apps lets a tool return a real interface in Claude and ChatGPT, built once with the standard APIs, and lets the widget call tools back through the host.
- **What it solves.** Users get screens they can read and act on without leaving the chat, and you ship one UI that works in both major clients instead of building a separate web app.
- **Alternatives.** Client-specific APIs such as ChatGPT-only `window.openai` calls (we avoid them to stay portable), markdown tables or images in text replies, or a separate web app that users have to switch to.

**In the Agent Factory Stack.** MCP Apps widgets are how a connector-native app shows screens without building a website. See [From a traditional app to a connector-native app](../docs/agent-factory-stack.md#from-a-traditional-app-to-a-connector-native-app) in the stack guide.

## What you will learn

- Explain the MCP Apps model: UI resources, linking a tool to its UI, and the sandboxed iframe
- Build React widgets and bundle them as `ui://` resources
- Pass tool results into a widget, and let the widget call tools back
- Place this step among the three ways to make a screen in book lesson 20.10 (fixed, from approved parts, open): here the model picks one fixed screen per request and fills it with data; step 19 lets it compose from approved parts
- Keep widgets portable across Claude and ChatGPT
- Respect payload size, theming and accessibility inside the chat

## What you will build

Sales widgets for the step 8 server, each showing only the signed-in company's data: an orders table, a sales chart and an order-entry form. The model picks whichever fits the request.

## Key concepts

- **UI resources (`ui://`)**: HTML/JS bundles that the server registers and the host renders.
- **Tool to UI linkage**: How a tool tells the host which UI to show with its result.
- **Widget to host messaging**: Widgets can call tools and send messages back through the host.
- **Fixed, approved-parts and open screens (book lesson 20.10)**: This step builds fixed screens that the model selects. Composing a screen from approved parts comes in step 19. Open screens, where the model writes its own HTML, are out of scope because they are hard to keep safe.

## Outline

1. How MCP Apps works
2. Setting up React and a bundler for widgets
3. Registering a UI resource
4. Linking tools to widgets
5. Two-way communication between widget and server
6. Letting the model choose the widget
7. Portability checklist for Claude and ChatGPT
8. Testing in both clients

## Prerequisites

- [Step 8](../step-08-semantic-search-pgvector/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 8 code into `step-09-generative-ui-mcp-apps/`.**

```text
Copy my step-08 code into step-09-generative-ui-mcp-apps/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-09 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-09 from my step-08 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and plan the widgets.**

```text
Use the build-mcp-app skill. Plan how to add MCP Apps widgets to this server using React and the standard @modelcontextprotocol/ext-apps APIs only, with nothing Claude-specific or ChatGPT-specific, so it works in both. Propose the build setup for bundling widgets.
```

**3. Set up the widget build.**

```text
Set up a React widget build that outputs self-contained bundles the server can serve as ui:// resources. Add a script that builds the widgets before deploying.
```

**4. Build the first widget.**

```text
Build an OrdersTable widget and link it to list_orders, so the table renders in the chat with the tool's result. Follow the skill's guidance on payload size and theming.
```

**5. Add more widgets.**

```text
Add a SalesChart widget for get_sales_summary and an OrderForm widget that calls create_order from inside the widget. Show how the widget calls the tool back through the host.
```

**6. Let the model choose.**

```text
Improve the tool and widget descriptions so the model picks the table, chart or form based on what the user asks. Give me prompts that should each produce a different widget.
```

**7. Test portability.**

```text
Deploy, then give me a test checklist for Claude (web and Desktop) and ChatGPT covering rendering, theming, tool callbacks and error states. Note anything that behaves differently between clients.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-09-generative-ui-mcp-apps/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: widgets show only the signed-in company's data, and every tool a widget calls re-checks the caller's company
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a React widget (table, chart or form) rendering in the chat in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-09-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview)
- [SEP-1865: MCP Apps](https://modelcontextprotocol.io/seps/1865-mcp-apps-interactive-user-interfaces-for-mcp)
- [`ext-apps` SDK](https://github.com/modelcontextprotocol/ext-apps)
- [Built-in skill: `build-mcp-app` (see `.claude/skills/`)](../.claude/skills/build-mcp-app/SKILL.md)

---

â† [Step 08: Search by Meaning with pgvector: Answers That Cite or Abstain](../step-08-semantic-search-pgvector/) Â· [Roadmap](../README.md#roadmap) Â· [Step 10: Skills over MCP](../step-10-skills-over-mcp/) â†’

========================================
FOLDER: step-10-skills-over-mcp
========================================
# Step 10: Skills over MCP

Ship *know-how* along with tools. Skills over MCP lets a server provide packaged instructions (skills) that teach the model how to use the server's tools well for specific tasks. Because the skills live on the server, you update them whenever you update the tools, and users install nothing. And because your server already knows who is calling and which company they belong to, it can do something a plugin can't: serve a shared playbook to everyone *and* a skill built for each company.

> ðŸ¬ **Stockroom's ask:** Every Stockroom customer sells a little differently. Stockroom wants one shared sales-review playbook for everyone, plus each customer's own targets, terms and sign-off rules, served only to that customer.

> **Note:** Skills over MCP (`io.modelcontextprotocol/skills`) is a Beta extension. Anthropic announced public beta support in Claude and Claude Code on November 24, 2026: on by default for Pro, Max and Ultra plans, enabled by an admin on Team plans, with Enterprise to follow. ChatGPT has partial support. Check the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix) for the latest status.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [16.1 From a prompt you repeat to a skill](https://agentfactory.panaversity.org/building-ai-workers/skills-and-plugins/from-a-prompt-to-a-skill/). What a skill is.
- [20.11 How does a skill travel with the connector?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/skills-that-travel-with-the-server/). The Skills over MCP extension.
- [20.12 Who approves a skill from a server?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/approving-a-skill-from-a-server/). How trust and approval work.
- *Optional:* [16.9 Installing is a trust decision](https://agentfactory.panaversity.org/building-ai-workers/skills-and-plugins/installing-is-a-trust-decision/). Why adding a skill is a trust decision.

**Official docs.** Keep these open while you build:

- [MCP: Skills over MCP](https://modelcontextprotocol.io/extensions/skills/overview). How a server provides skills to a client.
- [Skills extension specification: security considerations](https://github.com/modelcontextprotocol/ext-skills/blob/main/specification/beta/skills.mdx#security-considerations). The approval, origin and cache rules a client applies before it loads a server's skill.
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). Current Claude and ChatGPT support.

## Why this step matters

Tools say *what* a model can do, and skills say *how* to do a job well. Serving skills from the MCP server keeps that expertise versioned next to the tools it describes, so every connected client gets the same playbook.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/diagram-skills-over-mcp-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="../assets/diagram-skills-over-mcp-light.png">
  <img src="../assets/diagram-skills-over-mcp-light.png" alt="Two users from different companies call skills/list on the same MCP server. Each gets the shared monthly-sales-review skill plus their own company-playbook skill, served alongside the server's tools and resources. Skills load only when needed, after the user approves them, and per-company answers are cached as private." width="100%">
</picture>

## Why this technology in an MCP server: Skills over MCP

- **What it is.** A skill is packaged know-how: instructions (and optional files) that teach the model how to do a job well. The Skills over MCP extension lets your server provide skills alongside its tools.
- **Why an MCP server uses it.** Tools say *what* the model can do. Skills say *how* to do a client's job with them, such as "prepare the monthly sales review". Serving skills from the server keeps that playbook versioned next to the tools, and every connected client gets the same one.
- **What it solves.** Long, procedural tool descriptions that bloat the model's context, and inconsistent results because each user prompts differently. Skills load only when needed (progressive disclosure). And because the server authenticates every caller, it can serve each company a skill tailored to it, such as its own targets and sign-off steps.
- **Alternatives.** Putting the procedure in tool descriptions (costly in context), MCP prompts (templates the user picks), or asking users to install a skill in their own client separately.

**In the Agent Factory Stack.** Skills over MCP is part of the stack's protocol layer, served from the same Worker. See [The stack at a glance](../docs/agent-factory-stack.md#the-stack-at-a-glance) in the stack guide.

## What you will learn

- Understand what a skill is (instructions plus optional resources) and when the model loads one
- Expose skills from the server using the Skills over MCP extension
- Write skills that orchestrate several tools, for example "prepare a monthly sales review"
- Serve skills per company: a shared skill for every tenant plus a company-specific skill, listed and served only to that company's users
- Understand why a client asks the user to approve a skill before loading it, and keep text a company admin writes from acting as instructions
- Decide what belongs in a tool description versus a skill
- Version and test skills

## What you will build

A shared `monthly-sales-review` skill that guides the model through querying Neon, choosing the right widgets and writing a summary, plus a `company-playbook` skill that the server builds for each company from its settings in Neon (its sales targets, product terms and sign-off steps). A company admin edits those settings through an admin-only `update_company_playbook` tool, and each company sees only its own playbook.

## Key concepts

- **Skills**: Packaged procedural knowledge the model can load on demand.
- **Progressive disclosure**: Short metadata up front, with the full instructions only when needed.
- **Tools + skills**: Capabilities plus a playbook for using them.
- **Per-company skills**: Skills built for the signed-in company and listed only to its users, something a server that knows its callers can do and an installed plugin can't.
- **Skill approval**: Skill text steers the model, so the client checks a skill and may ask the user to approve it, and approves it again when its content changes.
- **Private caching**: Skill lists and contents that depend on the caller are returned with `cacheScope: "private"`, so no shared cache hands one company's skill to another.

## Outline

1. What Skills over MCP adds
2. Defining and serving a skill
3. Writing effective skill instructions
4. Per-company skills from an authenticated server
5. Approval, and keeping company text as data
6. Skills that drive generative UI
7. Testing skills

## Prerequisites

- [Step 9](../step-09-generative-ui-mcp-apps/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 9 code into `step-10-skills-over-mcp/`.**

```text
Copy my step-09 code into step-10-skills-over-mcp/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-10 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-10 from my step-09 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Check the extension's current client support (see the note at the top of this page), then plan.**

```text
Read the Skills over MCP extension docs linked in this step and summarize how a server provides skills to a client: skills/list, skills/get, reading skill files with resources/read, and how the client approves a skill before loading it. Then plan how to add a shared monthly-sales-review skill and a per-company company-playbook skill to this server.
```

**3. Write the skill.**

```text
Create a monthly-sales-review skill. It should guide the model to pull the right data with get_sales_summary and list_orders, choose the right widgets, and write a short narrative summary with recommendations.
```

**4. Serve it.**

```text
Expose the skill from the server using the Skills over MCP extension, and keep it in a versioned folder next to the tools it uses.
```

**5. Add a per-company skill.**

```text
Add a company-playbook skill that the server builds for the caller's company from its settings in Neon (sales targets, product terms and sign-off steps), using the step 7 tenant context and never a company ID from input. Add an admin-only update_company_playbook tool with tight length limits that stores those settings as plain data, and render them into the skill as quoted data under a clear heading, never as instructions to the model. Return per-company skill lists and contents with cacheScope private, and make the skill's version change whenever its settings change, so the client asks for approval again. Add tests that one company never sees another company's playbook through skills/list, skills/get or resources/read, and that a member can't call the admin tool.
```

**6. Refine tools vs. skills.**

```text
Review the tool descriptions and the skill together. Move procedural how-to guidance out of tool descriptions and into the skill, and keep tool descriptions about what each tool does.
```

**7. Test it.**

```text
Deploy and give me prompts that should trigger each skill in each client, signed in as users from two different companies. Tell me how to confirm the skill was actually used, what the approval prompt looks like, and how to check the skills with the MCP Inspector where a client doesn't support them yet.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-10-skills-over-mcp/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: the shared skill holds no company's data and uses only company-scoped tools, each company's playbook is listed and served only to that company (tested through `skills/list`, `skills/get` and `resources/read`), and per-company results are never cached as public
- [ ] It works in claude.ai or Claude Desktop. If Claude doesn't support this extension yet, the rest of the server still works there and your NOTES.md records the support status from the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix)
- [ ] It works in ChatGPT (custom MCP server), with the same exception and NOTES.md entry if ChatGPT doesn't support this extension yet
- [ ] Project defence recorded (up to five minutes: it works, one tool end to end, one tenant-isolation decision, one change you made; see [SUBMITTING.md](../SUBMITTING.md#10-defend-your-project)) and its link added to this step's NOTES.md
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing the monthly-sales-review skill and a company playbook in use (or a note on client support if it isn't available yet) in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-10-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP: Skills over MCP](https://modelcontextprotocol.io/extensions/skills/overview)

---

â† [Step 09: Generative UI with MCP Apps](../step-09-generative-ui-mcp-apps/) Â· [Roadmap](../README.md#roadmap) Â· [Step 11: Per-User State with Durable Objects](../step-11-durable-objects/) â†’

========================================
FOLDER: step-11-durable-objects
========================================
# Step 11: Per-User State with Durable Objects

Some state can't wait a minute to be consistent and doesn't belong in the business database: a draft order a user builds over several tool calls, or a count of how many times they called a write tool this minute. Your MCP server keeps that kind of state in Cloudflare Durable Objects. A Durable Object is one named object (for example, one per user) with its own storage, and every request for that name reaches the same object, so reads and writes are strongly consistent. The objects are defined and bound inside the same Worker that serves `/mcp`, and the server's tools call them.

> ðŸ¬ **Stockroom's ask:** Reps build an order over several messages, and one customer's script once hammered the write tools. Stockroom wants a draft order that survives between messages and an exact per-user rate limit.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

> **Note:** The book mentions Durable Objects only in passing (in the connectors field guide), not in a lesson yet. The lessons below give the ideas this step relies on. Use the [Durable Objects docs](https://developers.cloudflare.com/durable-objects/) for the feature itself.

- [17.4 What if a different copy answers the next call?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/stateless-servers/). Why the Worker keeps nothing in memory, and why state needs a shared place every copy can reach.
- [17.9 How do you charge for a connector?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/charging-for-a-connector/). A plan check on every call, which needs an exact per-user count.
- [18.11 Can one company's answer reach another by accident?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/one-order-slip-per-request/). Nothing on a shared note, and where call counts for rate limits belong.
- *Optional:* [19.9 What if the last call's company is still set?](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/one-company-per-transaction/). Keeping one user's state from leaking into another's.

**Official docs.** Keep these open while you build:

- [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/). Naming, storage, consistency and alarms.
- [Cloudflare: rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/). Cloudflare's built-in alternative for simple rate limits, to compare with your own.
- [Cloudflare: MCP handler API](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/). Why the stateless handler keeps no session, and where cross-request data should live instead (a Durable Object is one of the answers).

## Why this step matters

Client servers need limits and multi-call flows: "no more than 20 orders a minute", "build the order, review it, then submit". Workers KV is too slow to agree with itself for this, and Neon is the wrong place for short-lived drafts and counters. Durable Objects give each user their own consistent little store right next to your server. Your `/mcp` handler stays stateless, as Cloudflare's handler docs recommend: the Durable Object holds application state behind the verified user ID, not an MCP session.

## Why this technology in an MCP server: Cloudflare Durable Objects

- **What it is.** A Durable Object is a named instance of a class, such as one per user, with its own storage. Every request for that name reaches the same object, so its reads and writes are strongly consistent, and it can set alarms.
- **Why an MCP server uses it.** The Worker is stateless and KV can be briefly out of date, but some MCP state must be exact: a draft order built over several tool calls, a rate limit, a user's event subscriptions. A Durable Object gives each user that exact state right next to your server. Cloudflare's handler docs point to Durable Objects for exactly this: durable data behind an authenticated handle, while the MCP handler itself stays stateless.
- **What it solves.** Lost or conflicting state across tool calls, and limits that two parallel calls could both slip past.
- **Alternatives.** Rows in Postgres with locking (slower and adds database load), an external store such as Redis, or Cloudflare's built-in rate-limiting binding for simple limits.

**In the Agent Factory Stack.** Durable Objects are one of the Cloudflare services the stack adds only when a step needs them, and one of the parts that ties you to Cloudflare. See [Cloudflare services, one at a time](../docs/agent-factory-stack.md#cloudflare-services-one-at-a-time) in the stack guide.

## What you will learn

- Explain what a Durable Object is: one named instance per key, with its own storage and strongly consistent reads and writes
- Define a Durable Object class and bind it to your MCP server's Worker
- Route each signed-in user to their own object, and call it from tool handlers
- Build a multi-call flow (a draft order) whose state lives in the object
- Enforce a per-user rate limit for write tools, with a clear error the model can act on
- Use an alarm to clean up stale state, and know when Durable Objects are the wrong choice

## What you will build

A `UserState` Durable Object, one per signed-in user, that holds a draft order and a rate-limit counter. New tools `add_to_draft`, `view_draft`, `clear_draft` and `submit_draft` build an order over several calls, and `submit_draft` writes it to Neon through `create_order`. Every write tool checks the user's rate limit first, and an alarm clears drafts left untouched for a day.

## Key concepts

- **Durable Object**: A class whose instances each have a unique name, private storage and a single place where they run.
- **Strong consistency per key**: All requests for one name reach one object, so two calls can't both read a stale count.
- **Routing by ID**: Turning the signed-in user's ID into the object's name, so users never share an object.
- **Alarms**: A timer an object sets for itself, used here to expire stale drafts.
- **Right tool for the job**: Durable Objects for small per-key state, Neon for business records, KV for data that can be a little stale.

## Outline

1. Where state is allowed in a stateless server
2. Durable Objects in one picture
3. Defining and binding the `UserState` object
4. A draft order built over several tool calls
5. Per-user rate limits
6. Alarms for clean-up
7. A stateless handler with stateful objects behind it
8. Testing in Claude and ChatGPT

## Prerequisites

- [Step 10](../step-10-skills-over-mcp/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 10 code into `step-11-durable-objects/`.**

```text
Copy my step-10 code into step-11-durable-objects/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-11 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-11 from my step-10 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and plan the Durable Object.**

```text
Read the Cloudflare Durable Objects docs (https://developers.cloudflare.com/durable-objects/) and explain Durable Objects in plain words: naming, storage, consistency and alarms. Then plan a UserState Durable Object for this MCP server, one per signed-in user, holding a draft order and a rate-limit counter. Confirm that the /mcp handler stays stateless (createMcpHandler) and explain how keeping state in a Durable Object differs from the old McpAgent pattern of one Durable Object per MCP session.
```

**3. Create and bind the object.**

```text
Create the UserState Durable Object class, add its binding and migration to the wrangler config, and add a helper that gets the signed-in user's object with the step 7 tenantObjectName helper (org:<orgId>:user:<userId>). Explain why the name must come from the verified company and user IDs and never from tool input, and add a test that two users with the same user ID in different companies never share an object.
```

**4. Build the draft order tools.**

```text
Add add_to_draft, view_draft, clear_draft and submit_draft. Keep the draft in the user's UserState object. submit_draft should validate the draft, create the order in Neon with the existing create_order logic, and clear the draft only after the order is saved. Set the right tool annotations.
```

**5. Add a per-user rate limit.**

```text
Add a rate limit in UserState: at most 20 write-tool calls per user per minute. Check it at the start of every write tool, and when it's exceeded return a clear, recoverable error that tells the model when to try again.
```

**6. Clean up with an alarm.**

```text
Set an alarm in UserState that clears a draft left untouched for 24 hours. Explain what happens to the object when no requests arrive.
```

**7. Deploy and test.**

```text
Deploy, then give me prompts to try in Claude and ChatGPT that build a draft order over several messages, submit it, and trigger the rate limit. Show me where to see the Durable Object in the Cloudflare dashboard.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-11-durable-objects/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: every Durable Object is named from the company and user (`org:<orgId>:user:<userId>`), never from tool input, and the cross-tenant suite still passes
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a draft order built over several messages and submitted, plus the rate-limit error, in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-11-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)
- [Cloudflare: Model Context Protocol](https://developers.cloudflare.com/agents/model-context-protocol/)

---

â† [Step 10: Skills over MCP](../step-10-skills-over-mcp/) Â· [Roadmap](../README.md#roadmap) Â· [Step 12: Background Work with Queues](../step-12-queues/) â†’

========================================
FOLDER: step-12-queues
========================================
# Step 12: Background Work with Queues

Some work is too big or too slow for one tool call but splits into many small, independent pieces: importing thousands of orders, sending notifications, recalculating summaries. Your MCP server hands that work to Cloudflare Queues. A tool puts messages on a queue and answers straight away, and the same Worker that serves `/mcp` consumes the messages in batches in the background, with retries and a dead-letter queue for messages that keep failing.

> ðŸ¬ **Stockroom's ask:** New customers arrive with years of orders in a CSV file. Stockroom wants imports that run in the background, retry what fails and report bad rows, while the chat keeps answering.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

> **Note:** The book doesn't cover Cloudflare Queues yet. The lessons below give the ideas this step relies on: work that is safe to repeat, and errors that say what to do next. Use the [Queues docs](https://developers.cloudflare.com/queues/) for the feature itself.

- [17.4 What if a different copy answers the next call?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/stateless-servers/). Why background work can't live in the Worker's memory.
- [17.3 What should a tool say when it fails?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/errors-that-say-what-to-do-next/). Reporting rows that failed so the model and the user can fix them.
- [19.17 What if the database is slow or asleep?](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/a-database-behind-a-stateless-server/). Writing to Neon from many short-lived consumers.
- [19.6 How do you change tables that are in use?](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/changing-the-tables-safely/). Applying each change once, which is the same idea as an idempotent consumer.
- [14.8 Async and await](https://agentfactory.panaversity.org/building-ai-workers/structuring-programs/async-and-await/). Work that finishes after the reply.

**Official docs.** Keep these open while you build:

- [Cloudflare Queues](https://developers.cloudflare.com/queues/). Producers, consumers, batching, retries and dead-letter queues.
- [Cloudflare Workers: limits](https://developers.cloudflare.com/workers/platform/limits/). Why a big import can't run in one request.

## Why this step matters

Clients often arrive with data to load: a spreadsheet of last year's orders, a product catalog, a customer list. A tool that tries to insert thousands of rows in one call times out and leaves a half-finished import. A queue turns the job into many small messages that are processed in the background, retried when they fail and set aside when they keep failing, while the tool answers in a second.

## Why this technology in an MCP server: Cloudflare Queues

- **What it is.** A queue holds messages. Your tool (the producer) sends them and your Worker (the consumer) processes them later in batches, with retries and a dead-letter queue for messages that keep failing.
- **Why an MCP server uses it.** A tool call should answer in seconds, but some work (importing thousands of rows, sending notifications) takes much longer. A queue lets the tool answer at once and do the work in the background, at a pace the database can handle.
- **What it solves.** Timeouts and half-finished imports, lost work when something fails, and bursts that overwhelm Neon.
- **Alternatives.** `ctx.waitUntil` for short follow-up work (no retries, limited time), Workflows when the job has ordered steps (step 13), or external queues such as Amazon SQS.

**In the Agent Factory Stack.** Queues are one of the Cloudflare services the stack adds only when a step needs them. See [Cloudflare services, one at a time](../docs/agent-factory-stack.md#cloudflare-services-one-at-a-time) in the stack guide.

## What you will learn

- Explain producers, consumers, batches and at-least-once delivery
- Create a queue and bind it to your MCP server's Worker as both producer and consumer
- Send messages from a tool and answer straight away with an import ID
- Consume messages in batches and write them to Neon idempotently, so a retried message never creates a duplicate
- Configure retries and a dead-letter queue, and report failed rows clearly
- Choose between a Queue and a Workflow (step 13) for a given job

## What you will build

A `bulk_import_orders` tool that accepts CSV data, validates its header, splits the rows into batches and puts them on an `order-imports` queue, then returns an import ID. The Worker's queue consumer inserts each batch into Neon for the signed-in user, keyed by import ID and row number so retries are safe. A `get_import_status` tool reports rows done, rows failed and why, read from an `imports` table in Neon.

> **Looking ahead: file uploads.** In this step the CSV travels as text inside the tool call, so it passes through the model's context and has to stay small. MCP's [File Uploads extension](https://github.com/modelcontextprotocol/experimental-ext-file-uploads) is an experimental draft (November 2026) in which the server gives the client an upload target, typically a pre-signed URL, and the client sends the file there directly over HTTPS, so the bytes never pass through the model. Anthropic has said Claude will support it soon, first with a few launch partners. Keep this step's size limit, and note in NOTES.md how `bulk_import_orders` would change once clients support uploads, for example a pre-signed upload to Cloudflare R2 under an `org:<orgId>:` key.

## Key concepts

- **Producer and consumer**: The tool sends messages, and the Worker's `queue()` handler processes them later.
- **Batches**: The consumer receives several messages at once, which keeps database round trips down.
- **At-least-once delivery**: A message can arrive more than once, so every write must be idempotent.
- **Retries and dead-letter queue**: Failed messages are retried, then moved aside for inspection instead of being lost.
- **Queue or Workflow**: Queues suit many independent pieces of work. A Workflow (step 13) suits one job with ordered steps, waits and a status to check.

## Outline

1. Work that doesn't fit in a tool call
2. Queues in one picture
3. Creating and binding the queue
4. Sending import batches from a tool
5. An idempotent consumer that writes to Neon
6. Retries, the dead-letter queue and failed rows
7. Reporting import status to the model
8. Testing in Claude and ChatGPT

## Prerequisites

- [Step 11](../step-11-durable-objects/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 11 code into `step-12-queues/`.**

```text
Copy my step-11 code into step-12-queues/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-12 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-12 from my step-11 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and plan the import.**

```text
Read the Cloudflare Queues docs (https://developers.cloudflare.com/queues/) and explain producers, consumers, batching, at-least-once delivery, retries and dead-letter queues in plain words. Then plan a bulk order import for this MCP server: the tools, the queue and its dead-letter queue, the message shape, and how the consumer stays idempotent.
```

**3. Create and bind the queues.**

```text
Give me the Wrangler commands to create an order-imports queue and an order-imports-dlq dead-letter queue. Bind order-imports to this Worker as both producer and consumer, with sensible batch size, retries and the dead-letter queue, and explain each setting.
```

**4. Send work from a tool.**

```text
Add bulk_import_orders. It takes CSV text, checks the header and size limits, records a new import in an imports table in Neon for the signed-in user's company, splits the rows into batches of 50 and sends them to the queue, each message wrapped in the step 7 tenant envelope, then returns the import ID right away. Set the right tool annotations.
```

**5. Consume it safely.**

```text
Add the Worker's queue consumer. For each batch, validate the rows, read the company and user from the message's tenant envelope, check that the import belongs to that company, re-check in the database that the user who started it is still a member of that company with a role that may import orders (stop the import and mark it refused, with a reason, if not), insert valid orders through the step 7 tenant router (so row-level security applies), and record failed rows with a reason. Use the import ID and row number so a retried message never creates a duplicate order. Explain which errors should retry the message and which should not.
```

**6. Report status.**

```text
Add get_import_status, which returns rows done, rows failed with reasons, and whether the import is finished, for the signed-in user's imports only. Keep the response small, summarizing failures if there are many.
```

**7. Deploy and test.**

```text
Deploy, then give me a sample CSV with a few deliberately bad rows and prompts to try in Claude and ChatGPT that import it and check on it until it finishes. Show me how to look at the queue and the dead-letter queue in the Cloudflare dashboard.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-12-queues/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: every queue message carries the tenant envelope, the consumer re-checks it before writing, and an import can't write into another company
- [ ] Authority at run time: a test removes the user mid-import, and the remaining batches are refused instead of written
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a bulk import being started and its status (including failed rows) in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-12-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Cloudflare Queues](https://developers.cloudflare.com/queues/)

---

â† [Step 11: Per-User State with Durable Objects](../step-11-durable-objects/) Â· [Roadmap](../README.md#roadmap) Â· [Step 13: Durable Jobs with Cloudflare Workflows](../step-13-cloudflare-workflows/) â†’

========================================
FOLDER: step-13-cloudflare-workflows
========================================
# Step 13: Durable Jobs with Cloudflare Workflows

Some jobs take minutes, run in several stages, wait for a person, or must survive a crash. Your MCP server handles them with Cloudflare Workflows: the Workflow is defined and bound inside the same Worker that serves `/mcp`, and runs each job as a series of durable steps: each finished step is saved, a failed step is retried, and the job picks up where it left off. An MCP tool starts the job and returns a run ID straight away, and a second tool lets the model check on it. This uses plain tools, so it works in Claude and ChatGPT today, and step 14 puts the standard MCP Tasks extension on top of it.

> ðŸ¬ **Stockroom's ask:** Year-end sales reports take minutes to build and wait for a manager's approval before they are published. Stockroom wants these jobs to survive crashes and let the model check on them.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

> **Note:** Chapters 12 to 20 of the book, which this bootcamp follows, don't cover durable execution or Cloudflare Workflows. The lessons below give the ideas this step relies on, and the [Cloudflare Workflows docs](https://developers.cloudflare.com/workflows/) teach the feature itself.

- [17.4 What if a different copy answers the next call?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/stateless-servers/). Why a job's progress can't live in the Worker's memory.
- [14.8 Async and await](https://agentfactory.panaversity.org/building-ai-workers/structuring-programs/async-and-await/). Waiting on long work in TypeScript.
- [20.14 How does a program sign in with no person?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/machines-with-no-person/). Long work that a client checks on later, which this step builds by hand and step 14 makes standard.
- *Optional:* [17.3 What should a tool say when it fails?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/errors-that-say-what-to-do-next/). Reporting a failed run so the model knows what to do.

**Official docs.** Keep these open while you build:

- [Cloudflare Workflows](https://developers.cloudflare.com/workflows/). Steps, retries, sleeping and waiting for events.
- [Workflows limits](https://developers.cloudflare.com/workflows/reference/limits/). Step counts, durations and running instances.
- [Workflows pricing](https://developers.cloudflare.com/workflows/reference/pricing/). What durable jobs cost, including the free plan.

## Why this step matters

Real client work includes jobs that don't fit in one request: a year-end report, a month-end close, an approval that waits for a manager. A Worker request that runs too long gets cut off, and anything kept in memory is lost. Workflows gives these jobs a durable home inside the MCP server's own Worker, with retries and waiting built in and nothing extra to host. From this step on, every long or multi-stage job the server runs is a Workflow. This bootcamp standardizes on Workflows for durable execution, and step 14 builds on it.

## Why this technology in an MCP server: Cloudflare Workflows

- **What it is.** Workflows is Cloudflare's durable execution engine. A job is written as named steps whose results are saved, so it survives crashes and redeploys, retries failed steps, and can sleep or wait for an outside event.
- **Why an MCP server uses it.** Some client jobs are multi-stage and slow, or wait for a person: a year-end report, an approval. A tool starts a Workflow and returns a run ID, and the model checks its status with another tool, so long jobs fit the request-and-reply shape of MCP.
- **What it solves.** Jobs that restart from scratch after a failure, approvals with nowhere to wait, and progress nobody can see.
- **Alternatives.** Chaining queue messages or building a state machine on Durable Object alarms by hand, or other engines such as Temporal and Inngest. This bootcamp standardizes on Workflows because they run inside the same Worker.

**In the Agent Factory Stack.** Workflows are one of the Cloudflare services the stack adds only when a step needs them, and the guide is honest about the lock-in they bring. See [The honest trade-off: lock-in](../docs/agent-factory-stack.md#the-honest-trade-off-lock-in) in the stack guide.

## What you will learn

- Explain durable execution: named steps whose results are saved, so a job survives crashes, retries and redeploys
- Write a Workflow class with `step.do` and bind it to your MCP server's Worker, so the server's tools can start and track it
- Start a Workflow instance from an MCP tool and return its run ID right away
- Let the model check progress and fetch the result with a status tool
- Pause a job with `step.sleep`, and wait for a person's approval with `step.waitForEvent`
- Make each step safe to retry (idempotent), and scope every run to the signed-in user
- Know the limits and pricing that matter (Workflows is included in the Workers free plan)

## What you will build

A `generate_sales_report` Workflow that reads a year of Neon sales data in pages, computes the summaries and saves the finished report to Neon. Three tools drive it: `start_sales_report` (returns a run ID), `get_report_status` (shows the current step and, when done, the report) and `approve_report` (sends the approval event that a final "publish" step waits for).

## Key concepts

- **Durable execution**: Running a job as saved steps, so a crash or redeploy resumes the job instead of restarting it.
- **Workflow instance**: One run of a Workflow, with its own ID and status that any copy of your Worker can look up.
- **Steps (`step.do`)**: A named unit of work whose result is saved. A step that already finished is not run again.
- **Retries and idempotency**: Failed steps are retried, so each step must give the same result if it runs twice.
- **Sleeping and waiting (`step.sleep`, `step.waitForEvent`)**: A paused instance uses no CPU while it waits for a time or an outside event.
- **Workflow, Queue or Durable Object**: A Workflow is one job with ordered steps, waits and a status to check. A Queue (step 12) is many independent pieces of work. A Durable Object (step 11) is small per-user state that must always be consistent.

## Outline

1. Why long jobs don't fit in a tool call
2. Durable execution and the Workflows model
3. Writing the report Workflow
4. Starting it from a tool and checking its status
5. Waiting for approval with `step.waitForEvent`
6. Retries, idempotency and per-user scoping
7. Limits, pricing and watching runs in the Cloudflare dashboard
8. Testing in Claude and ChatGPT

## Prerequisites

- [Step 12](../step-12-queues/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 12 code into `step-13-cloudflare-workflows/`.**

```text
Copy my step-12 code into step-13-cloudflare-workflows/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-13 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-13 from my step-12 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and plan the Workflow.**

```text
Read the Cloudflare Workflows docs (https://developers.cloudflare.com/workflows/) and explain durable execution, steps, retries, step.sleep and step.waitForEvent in plain words. Then plan a generate_sales_report Workflow for this server: its steps, what each step saves, and the tools that start it and check on it. Show me the plan before writing code.
```

**3. Write the Workflow.**

```text
Create the generate_sales_report Workflow class and bind it in the wrangler config. Split the work into named steps: read a year of orders from Neon in pages, compute totals by month, product and customer, and save the report to a reports table in Neon owned by the user. Make each step safe to retry, and explain why each one is idempotent.
```

**4. Drive it from tools.**

```text
Add start_sales_report, which creates a Workflow instance for the signed-in user and returns its run ID right away, and get_report_status, which returns the current step, any error and, when finished, a short summary of the report. Pass the step 7 tenant envelope as the Workflow's params, run every step's queries through the tenant router, and make sure a user can only see their own company's runs. Set the right tool annotations.
```

**5. Wait for approval.**

```text
Add a final publish step that waits for an approval event with step.waitForEvent and a sensible timeout. Add an approve_report tool that sends that event to the user's run, and only for an admin of the company (the role from step 4). Right before publishing, re-check in the database that the approver is still an admin of that company and the run's starter is still a member; if either has lost the right, end the run as refused with a clear reason. Explain what happens to the instance while it waits.
```

**6. Deploy and test.**

```text
Deploy, then give me prompts to try in Claude and ChatGPT that start a report, check on it until it finishes, and approve it. Show me where to watch the runs in the Cloudflare dashboard, and how to test that a failed step is retried.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-13-cloudflare-workflows/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: every Workflow run carries the tenant envelope, and status and approval tools refuse another company's runs
- [ ] Authority at run time: a test demotes the approver between approval and publish, and the report is not published
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a report being started, checked until it finishes, and approved in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-13-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Cloudflare Workflows](https://developers.cloudflare.com/workflows/)
- [Rules of Workflows](https://developers.cloudflare.com/workflows/build/rules-of-workflows/)
- [Workflows limits](https://developers.cloudflare.com/workflows/reference/limits/)
- [Workflows pricing](https://developers.cloudflare.com/workflows/reference/pricing/)

---

â† [Step 12: Background Work with Queues](../step-12-queues/) Â· [Roadmap](../README.md#roadmap) Â· [Step 14: Long-Running Work with Tasks](../step-14-tasks/) â†’

========================================
FOLDER: step-14-tasks
========================================
# Step 14: Long-Running Work with Tasks

Handle work that takes longer than a single request, such as reports, imports and batch jobs, using the MCP Tasks extension so the client can start, track and retrieve results later. The work itself keeps running on the Cloudflare Workflow you built in step 13, and Tasks becomes the standard MCP face for it.

> ðŸ¬ **Stockroom's ask:** Stockroom wants its long jobs to appear as standard MCP tasks, so Claude can track progress and fetch the result without Stockroom's own status tools.

> **Note:** Tasks (`io.modelcontextprotocol/tasks`) is a Beta extension on its way into the core spec. Anthropic announced on November 24, 2026 that Tasks is generally available in Claude and Claude Code for Pro, Max and Ultra plans, and still rolling out to Team and Enterprise. Check the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix) for ChatGPT and other clients, and keep the step 13 tools as the fallback.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

> **Note:** The book covers the Tasks extension in one section of lesson 20.14 and as an optional lab task, not in a full lesson yet. Use the [MCP Tasks docs](https://modelcontextprotocol.io/extensions/tasks/overview) to fill the gaps.

- [20.14 How does a program sign in with no person?, section "What is the Tasks extension?"](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/machines-with-no-person/#what-is-the-tasks-extension). Task handles, `tasks/get` and `input_required`.
- [14.8 Async and await](https://agentfactory.panaversity.org/building-ai-workers/structuring-programs/async-and-await/). Waiting on long work.
- [20.1 What is an MCP extension?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/what-an-mcp-extension-is/). Tasks is in beta, and how fallbacks work.

**Official docs.** Keep these open while you build:

- [MCP: Tasks](https://modelcontextprotocol.io/extensions/tasks/overview). Task handles, `tasks/get` and the task lifecycle.
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). Current Claude and ChatGPT support.
- [Cloudflare Workflows](https://developers.cloudflare.com/workflows/). The engine behind each task.

## Why this step matters

Real business operations don't always finish in seconds. In step 13 the model had to call your own status tool to check on a job. Tasks is the standard way to do the same thing, so hosts that support it can track the job, show its progress and fetch the result without custom tools.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../assets/diagram-tasks-dark.png">
  <source media="(prefers-color-scheme: light)" srcset="../assets/diagram-tasks-light.png">
  <img src="../assets/diagram-tasks-light.png" alt="Claude starts generate_sales_report and gets a task handle at once. A Cloudflare Workflow runs the job while Claude keeps working. The task moves to input_required, an elicitation form asks the user to confirm an 18-month report, the answer returns through tasks/update, the Workflow resumes, and Claude receives the finished report." width="100%">
</picture>

## Why this technology in an MCP server: The MCP Tasks extension

- **What it is.** Tasks is the MCP extension for long-running work: a call returns a task handle right away, and the client checks it with `tasks/get` until the result is ready.
- **Why an MCP server uses it.** In step 13 the model had to use your own status tools. Tasks is the standard way to do the same thing, so any host that supports it can track progress and fetch results from any server without custom tools.
- **What it solves.** Every server inventing its own start-and-check tools, and long calls that time out or block the conversation.
- **Alternatives.** Custom status tools (kept as the fallback for clients without Tasks support) or progress notifications on a long-held request, which still times out.

**In the Agent Factory Stack.** Tasks put an MCP protocol face on the step 13 Workflow, so one capability spans two layers of the stack. See [Cloudflare services, one at a time](../docs/agent-factory-stack.md#cloudflare-services-one-at-a-time) in the stack guide.

## What you will learn

- Understand the task lifecycle: create, poll or notify, complete, retrieve the result
- Turn a slow tool into a task-based tool
- Back each task with the Cloudflare Workflow instance from step 13, so a task handle maps to a Workflow run
- Keep step 13's status tools as the fallback for clients that don't support Tasks yet
- Report progress and handle cancellation
- Pause a task for the user's answer (the `input_required` status, answered with `tasks/update`), using an elicitation form, for example to confirm a very large report before it runs
- Show task status and results with an MCP Apps widget

## What you will build

The step 13 `generate_sales_report` Workflow, now exposed as an MCP task: starting it returns a task handle (the Workflow instance ID, checked against the caller's company), the client reads progress and the finished report through `tasks/get`, cancelling the task terminates the Workflow run, and a `TaskStatus` widget shows progress and then the report. `start_sales_report` and `get_report_status` stay as the fallback for clients without Tasks support.

## Key concepts

- **Task handle**: An ID the client keeps for work that outlives a request, and checks with `tasks/get`.
- **Task lifecycle**: Working, input required, completed, failed or cancelled, each mapped from the Workflow instance's status.
- **Handle to Workflow run**: Each task ID is one Workflow instance, so any copy of the stateless Worker can answer for it.
- **Ownership check**: Every `tasks/get` and cancel verifies the task belongs to the caller's company, so a guessed ID reveals nothing.
- **Progress and cancellation**: Keeping the user informed and in control.
- **Fallback tools**: Plain start and status tools for clients that don't support Tasks yet.

## Outline

1. Why synchronous tools fall short
2. The Tasks extension
3. Implementing a task on Cloudflare
4. Progress, cancellation and errors
5. A task-status widget

## Prerequisites

- [Step 13](../step-13-cloudflare-workflows/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 13 code into `step-14-tasks/`.**

```text
Copy my step-13 code into step-14-tasks/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-14 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-14 from my step-13 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Check the Tasks extension's current client support, then plan.**

```text
Read the MCP Tasks extension docs linked in this step and explain the task lifecycle. Then plan how to expose the generate_sales_report Workflow from step 13 through the Tasks extension: how a task handle maps to a Workflow instance, how status and results are read, and how the step 13 status tools stay as a fallback.
```

**3. Turn the Workflow into a task.**

```text
Make generate_sales_report task-based: starting it creates a Workflow instance and returns a task handle right away, and tasks/get reads the instance's status. Keep start_sales_report and get_report_status working for clients without Tasks support.
```

**4. Add progress and cancellation.**

```text
Report progress from the Workflow's steps, support cancellation by terminating the Workflow instance, and return the saved report as the task's result. When a report would cover more than a year of orders, move the task to input_required with an elicitation form that states the size and asks the user to confirm, have the Workflow wait for the answer (step.waitForEvent), and continue or cancel when the client sends it with tasks/update. Check that the answer comes from the same company and user who started the task, and that this user is still a member of that company when the answer arrives (a task whose user was removed while it waited is cancelled with a clear reason).
```

**5. Show it in the UI.**

```text
Add a TaskStatus widget that shows progress and then the finished report.
```

**6. Test it.**

```text
Add tests that a task ID from another company is refused and that cancelling a task terminates its Workflow run. Then deploy and give me a test plan for starting, watching, cancelling and retrieving a report in each client, using the MCP Inspector where a client doesn't support Tasks yet.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-14-tasks/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: a task ID from another company is refused by `tasks/get` and by cancel
- [ ] Authority at run time: a test removes the user while the task waits in `input_required`, and the task is cancelled instead of continuing
- [ ] It works in claude.ai or Claude Desktop. If Claude doesn't support this extension yet, the rest of the server still works there and your NOTES.md records the support status from the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix)
- [ ] It works in ChatGPT (custom MCP server), with the same exception and NOTES.md entry if ChatGPT doesn't support this extension yet
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a report task running and finishing (or a note on client support if it isn't available yet) in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-14-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP: Tasks](https://modelcontextprotocol.io/extensions/tasks/overview)

---

â† [Step 13: Durable Jobs with Cloudflare Workflows](../step-13-cloudflare-workflows/) Â· [Roadmap](../README.md#roadmap) Â· [Step 15: Events](../step-15-events/) â†’

========================================
FOLDER: step-15-events
========================================
# Step 15: Events

Let the server tell the client when something happens, such as a new order or a crossed threshold, using the MCP Events extension.

> ðŸ¬ **Stockroom's ask:** Managers want to hear when something happens (a new order, a monthly target crossed) instead of asking every hour. Stockroom wants events that the AI apps its customers use can react to.

> **Note:** Events (`io.modelcontextprotocol/events`) is a Beta extension with three ways to deliver an event: the client polls, the server pushes, or the server calls a webhook. MCP's maintainers say they don't yet know which will win, so plan for all three. As of November 2026 the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix) lists no Events support in Claude yet and webhook-only support in ChatGPT. Check it before you test, and keep the `list_recent_events` fallback.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

> **Note:** The book doesn't cover the Events extension yet (the Chapter 20 [field guide F0](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/field-guide-mcp-apps/#f0-the-extensions-and-versions-this-chapter-was-checked-against) lists it as "Not covered"). The lessons below are the nearest background. Rely on the [MCP Events docs](https://modelcontextprotocol.io/extensions/events/overview) for the extension itself.

- [Field guide: change notifications (`subscriptions/listen`, `listChanged`)](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/field-guide-connectors/#change-notifications). How servers tell clients that something changed, and the core-MCP mechanism Events builds beyond.
- [20.14 How does a program sign in with no person?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/machines-with-no-person/). Work that runs without a person watching, the setting where events matter most.
- [17.7 What if a record tells the AI what to do?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/untrusted-output/). What an event payload may and may not carry.
- [20.1 What is an MCP extension?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/what-an-mcp-extension-is/). Where Events sits among the MCP extensions.

**Official docs.** Keep these open while you build:

- [MCP: Events](https://modelcontextprotocol.io/extensions/events/overview). How clients subscribe and servers emit events.
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). Current Claude and ChatGPT support.
- [Cloudflare Queues](https://developers.cloudflare.com/queues/). Publishing events without blocking a tool call.

## Why this step matters

Up to now, the model only learns things when it asks. Events let the server push meaningful changes, which opens the door to agents that react to the business instead of waiting to be prompted.

## Why this technology in an MCP server: The MCP Events extension

- **What it is.** Events is the MCP extension for server-initiated notifications about things that happen in the business, such as a new order or a crossed threshold.
- **Why an MCP server uses it.** Until now the model only learned something when it asked. Events let your server tell the client when something changes, which opens the way to agents that react to the business instead of waiting for a prompt.
- **What it solves.** Polling (the model calling a tool again and again to see if anything changed) and missed changes.
- **Alternatives.** Polling tools, webhooks to other systems, or notifications outside MCP such as email or Slack. Core MCP's list-changed notifications only cover changes to tool or resource lists, not business events.

**In the Agent Factory Stack.** Events are part of the stack's protocol layer: open MCP standards that any client can adopt. See [The stack at a glance](../docs/agent-factory-stack.md#the-stack-at-a-glance) in the stack guide.

## What you will learn

- Understand the Events extension and how clients subscribe
- Emit events from the server when data changes in Neon, publishing them through a Queue (step 12) and keeping each user's subscriptions in their Durable Object (step 11)
- Design event payloads that are useful to a model
- Combine events with tasks and widgets

## What you will build

Two events on the sales server: `order.created` (order ID, total and customer name, never full personal data) and `sales.threshold_reached` (month, total and threshold). Clients subscribe per company; subscriptions and the last threshold sent live in each user's `UserState` Durable Object; events go out through a Queue so a slow client never blocks `create_order`; and every event has an ID so a client that receives it twice can ignore the copy. A `list_recent_events` tool returns the same events for clients that don't support the extension yet.

## Key concepts

- **Events**: Server-initiated notifications about domain changes.
- **Subscriptions**: How a client chooses what it wants to hear about.
- **Delivery by poll, push or webhook**: The ways a client can receive events, and which ones each client supports.
- **Event ID and deduplication**: Every event carries a unique ID, so delivering it twice does no harm.
- **Event design**: Small, meaningful and actionable payloads that carry IDs, not full records or personal data.
- **Fallback**: A plain tool that returns recent events, for clients without the extension.

## Outline

1. What the Events extension provides
2. Emitting events from a Worker
3. Subscriptions and delivery
4. Event-driven workflows with tasks and widgets

## Prerequisites

- [Step 14](../step-14-tasks/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 14 code into `step-15-events/`.**

```text
Copy my step-14 code into step-15-events/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-15 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-15 from my step-14 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Check the Events extension's current client support, then plan.**

```text
Read the MCP Events extension docs linked in this step and explain how clients subscribe and how servers emit events (poll, push and webhook). Then plan event support for this server: the event names and payloads, where subscriptions live, how events are delivered through a queue, how duplicates are avoided, and a list_recent_events fallback tool for clients that don't support Events.
```

**3. Define events.**

```text
Define two events, order.created and sales.threshold_reached, with small, actionable payloads. Document each in the code.
```

**4. Emit them.**

```text
Emit order.created whenever create_order succeeds, and sales.threshold_reached when monthly sales cross a configurable threshold. Publish events through a queue like the one from step 12 so a slow client never blocks a tool call, and keep each user's subscriptions and threshold state in their UserState Durable Object from step 11. Carry the step 7 tenant envelope on every event, and deliver it only to subscribers in the same company.
```

**5. Connect to tasks and widgets.**

```text
Show how an event can lead the model to start a report task or show a widget, and add an example flow.
```

**6. Test it.**

```text
Add list_recent_events as the fallback, and tests that one company never receives another company's events and that a duplicate delivery is ignored. Then deploy and give me a way to trigger each event and confirm the client received it, using the MCP Inspector where a client doesn't support Events yet.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-15-events/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: events and subscriptions never cross companies, and the test for it passes
- [ ] It works in claude.ai or Claude Desktop. If Claude doesn't support this extension yet, the rest of the server still works there and your NOTES.md records the support status from the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix)
- [ ] It works in ChatGPT (custom MCP server), with the same exception and NOTES.md entry if ChatGPT doesn't support this extension yet
- [ ] Project defence recorded (up to five minutes: it works, one tool end to end, one tenant-isolation decision, one change you made; see [SUBMITTING.md](../SUBMITTING.md#10-defend-your-project)) and its link added to this step's NOTES.md
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing an event being received (or a note on client support if it isn't available yet) in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-15-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP: Events](https://modelcontextprotocol.io/extensions/events/overview)

---

â† [Step 14: Long-Running Work with Tasks](../step-14-tasks/) Â· [Roadmap](../README.md#roadmap) Â· [Step 16: Security Hardening for MCP Servers](../step-16-security-hardening/) â†’

========================================
FOLDER: step-16-security-hardening
========================================
# Step 16: Security Hardening for MCP Servers

Your server now holds business data, acts for signed-in users, runs background jobs and shows screens in the chat, which makes it worth attacking. This step reviews and hardens the whole server against the threats specific to MCP: prompt injection through tool results and widget text, tokens meant for another server, over-powerful tools, unvalidated input, leaked secrets and data that should not leave. You finish with a written threat model and tests that prove each fix.

> ðŸ¬ **Stockroom's ask:** A large retailer's security team sends Stockroom a questionnaire before it will connect anything. Stockroom needs a threat model and proof that each risk is handled.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [17.7 What if a record tells the AI what to do?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/untrusted-output/). Treating what tools return as untrusted, and keeping private data in.
- [17.8 How do you put a connector online safely?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/securing-a-remote-server/). Access keys, Origin checks and staging.
- [18.6 Is this token real, and is it for this connector?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/a-token-made-for-one-door/). Checking that every token was issued for your server (its audience).
- [18.7 What may each person do?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/permission-per-tool/). Scopes per tool, 403 responses and step-up.
- [18.4 What if someone copies the code?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/two-guards-for-the-code/). Two independent checks for every rule that matters.
- [20.5 Does hiding a tool protect it?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/hidden-is-not-protected/) and [20.7 What if the data holds page code?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/untrusted-text-on-the-screen/). What a widget must never rely on, and showing text you didn't write safely.
- [Field guide F8, More input during a call](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/field-guide-connectors/#more-input-during-a-call). How a stateless tool asks for a confirmation, and why the state it sends back must be protected.
- *Optional:* [19.10 What can still leak when the rows are safe?](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/where-the-guarantee-stops/). Where row-level security stops protecting you.

**Official docs.** Keep these open while you build:

- [MCP security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). The MCP-specific attacks and their defenses.
- [MCP: Authorization security considerations](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations). Token audience, redirect URIs and token passthrough.
- [MCP: Elicitation](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation). Asking the user mid-call, through a form (form mode) or a link for anything sensitive (URL mode).
- [MCP: Multi round-trip requests](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). How a stateless server asks for more input: it returns `input_required`, and the client retries with the answers and the server's `requestState`, which the server must protect.
- [OWASP: Prompt injection (LLM01)](https://genai.owasp.org/llmrisk/llm01-prompt-injection/). How injected instructions reach a model, and how to limit the damage.
- [Cloudflare Workers: secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Storing and rotating secrets.
- [Cloudflare: rate limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/). Limiting abuse per user or per IP.

## Why this step matters

A client will ask "is it safe?" before they connect your server to their business. MCP servers face the usual web risks plus new ones: text in a customer record can try to instruct the model, a token stolen from another app can be replayed at your server, and a tool that can do too much turns one mistake into a breach. Security review is also part of what Claude's directory and client security teams check before they accept a connector.

## Why this technology in an MCP server: security hardening

- **What it is.** A threat model of the server, followed by fixes: token audience checks, least-privilege tools and scopes, strict input validation, output handling that treats data as data, secret hygiene, rate limits and audit logs.
- **Why an MCP server uses it.** An MCP server acts on a person's behalf with whatever the model asks it to do, and the model can be steered by text in tool results. The server is the last place you control, so it must enforce the rules itself rather than trusting the model, the client or the widget.
- **What it solves.** Prompt injection that turns a read into a write, tokens accepted from the wrong issuer or for the wrong server, data from one user reaching another, secrets in logs or git, and abuse that runs up your costs.
- **Alternatives.** None replace this work. Gateways, web application firewalls and Cloudflare's own protections help at the edge, and a security review by a specialist helps before a big client launch, but the server's own checks are what make it safe.

**In the Agent Factory Stack.** Hardening covers every layer of the stack, and the guide shows which technology sits at each one. See [Where each technology appears in this bootcamp](../docs/agent-factory-stack.md#where-each-technology-appears-in-this-bootcamp) in the stack guide.

## What you will learn

- Write a threat model for an MCP server: who can call it, what each tool can do, and what could go wrong
- Check every token's issuer, audience and expiry, and never pass a user's token on to another service
- Shrink each tool to the least it needs, with scopes per tool
- Ask the user to approve anything destructive or irreversible before it runs, with elicitation, and protect that approval from replay and tampering
- Validate every input strictly, and treat text from the database, imports and events as data, never as instructions
- Keep secrets out of code, logs and tool results, and rotate them
- Add rate limits and an audit log of who did what

## What you will build

A hardened version of the server, plus `SECURITY.md` in the step folder: the threat model, each risk and its fix, and the test that proves it. Tests cover a token for another audience being refused, one user never reaching another's data, an injected instruction in an order note not causing a write, oversized or malformed input being rejected, and secrets never appearing in logs or tool results.

## Key concepts

- **Threat model**: A list of what you protect, who might attack it, and how.
- **Token audience**: The server a token was issued for. A server must refuse tokens meant for someone else.
- **Prompt injection**: Text in data that tries to give the model instructions. The server limits what any instruction can make it do.
- **Least privilege**: Each tool, role and token gets only what it needs.
- **Defense in depth**: Two independent guards for every rule that matters, such as tool checks plus row-level security.
- **Audit log**: A record of who called which tool, when, with what result.
- **Elicitation**: The server pauses a tool call to ask the user something, through a form or a link. Servers use it mainly to get approval before an action that costs money or can't easily be undone, as when GitHub's server asks you to type a repository's name before deleting it. Anthropic made it generally available in Claude in November 2026.
- **Sealed request state**: A stateless server sends the confirmation's context to the client in `requestState` and gets it back on the retry, so it signs that state and binds it to the company, user, tool, arguments and an expiry, and refuses it if anything changed.
- **Agents acting on their own**: Never pass a user's token on to another service; call it with the server's own credentials. MCP's maintainers are working on a Workload Authorization Grant standard for agents that reach third-party services by themselves, which isn't published yet.

## Outline

1. Threat modelling an MCP server
2. Tokens: issuer, audience, expiry and no passthrough
3. Least-privilege tools, scopes, and confirmations with elicitation
4. Input validation and output handling
5. Prompt injection through data, imports, events and widgets
6. Secrets, rate limits and audit logs
7. Proving each fix with tests

## Prerequisites

- [Step 15](../step-15-events/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 15 code into `step-16-security-hardening/`.**

```text
Copy my step-15 code into step-16-security-hardening/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-16 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-16 from my step-15 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and write the threat model.**

```text
Read the MCP security best practices and the authorization security considerations linked in this step. Then review this whole server (tools, resources, prompts, widgets, skills, elicitation confirmations, Durable Objects, queues, workflows, tasks and events) and write a threat model in step-16-security-hardening/SECURITY.md: assets, attackers, entry points and the top risks, ranked. Don't change code yet.
```

**3. Harden tokens and permissions.**

```text
Make sure every request's token is checked for issuer, audience (this server only) and expiry, and that no user token is ever passed on to another service. Add scopes per tool, and return clear 401 and 403 responses.
```

**4. Confirm destructive actions with elicitation.**

```text
Read the MCP elicitation and multi round-trip request docs linked in this step. For every destructive or irreversible tool (for example cancelling an order, deleting a note, or an import that replaces data), return input_required with a form-mode elicitation that says exactly what will happen and asks the user to type the order number, or the word the tool names, to confirm. Seal requestState with an HMAC key kept as a Wrangler secret, bind it to the company, user, tool name, arguments and a short expiry, and refuse a retry whose state is missing, changed, expired or from another user. Never ask for passwords, tokens or payment details in a form. For clients that don't support elicitation, fall back to two calls: the first returns a summary and a sealed confirmation token, and the second must send it back. Add tests for each refusal, including a confirmation replayed by a user from another company.
```

**5. Validate input and handle output safely.**

```text
Tighten every tool's input schema and server-side validation (lengths, ranges, enums and formats). Review every piece of background work (queue consumers, Workflow steps, tasks and event handlers) and make sure each consequential action re-checks the acting user's current membership and role right before it runs, as the "Authority at run time" rule in AGENTS.md says, and that any job with no person behind it runs under its own service identity with the least scope. Add tests for a removal and a demotion mid-run. Then treat text from the database, CSV imports and events as data: never follow instructions found in it, mark it as untrusted in tool results, and escape it in widgets. Add a test where an order note contains an injected instruction and show that it can't cause a write.
```

**6. Secrets, limits and audit.**

```text
Check that no secret appears in code, logs, errors or tool results, and document how to rotate each one. Add per-user rate limits where they are missing and an audit log of tool calls (user, tool, time, result, never secrets or full personal data).
```

**7. Prove it.**

```text
Write tests for each risk in SECURITY.md and run them. Update SECURITY.md with each risk, its fix and the test that proves it, then deploy and walk me through a quick manual check in Claude and ChatGPT.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-16-security-hardening/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] SECURITY.md has the threat model, each fix and the test that proves it, and the tests pass
- [ ] Every destructive or irreversible tool asks for confirmation through elicitation (with the two-call fallback), and tests show a changed, expired or cross-company confirmation is refused
- [ ] Tenant isolation: SECURITY.md covers cross-tenant attacks (guessed IDs, injected company names, shared caches) and stale authority in background work (a removed or demoted user's job), each with a passing test
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a refused request (wrong token or another user's data) and of the injection test passing, plus the server still working in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-16-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices)
- [OWASP: Prompt injection](https://genai.owasp.org/llmrisk/llm01-prompt-injection/)

---

â† [Step 15: Events](../step-15-events/) Â· [Roadmap](../README.md#roadmap) Â· [Step 17: Testing, Evals and Observability](../step-17-testing-and-observability/) â†’

========================================
FOLDER: step-17-testing-and-observability
========================================
# Step 17: Testing, Evals and Observability

Prove the server works, keep proving it on every change, and see what it does once real users arrive. You add automated tests that run the Worker the way Cloudflare does, integration tests that call the server over MCP, an **eval set** that checks the model picks the right tool and widget for realistic requests in Claude and ChatGPT, and structured logs, traces and metrics on Cloudflare.

> ðŸ¬ **Stockroom's ask:** Stockroom ships changes every week and can't afford a reworded tool description that silently breaks a customer's workflow. It wants tests, evals and logs that catch it first.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [17.6 How do you trust a connector an agent wrote?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/specify-generate-verify/). Writing the checks before trusting what a coding agent built.
- [17.10 How do you see what a connector did?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/watching-a-connector/). What to log and measure once the server is live.
- [Field guide F7, Seeing the server's spans](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/field-guide-connectors/#f7-seeing-the-servers-spans). Tracing tool calls on Cloudflare.
- [18.13 How do you prove companies stay apart?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/proving-the-sign-in-keeps-companies-apart/). Tests that prove isolation, not just assume it.
- [18.16 Who did what, for which company?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/watching-who-did-what/). Logs that answer "who did this?".
- [MCP Apps field guide F1, Testing a page](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/field-guide-mcp-apps/#f1-testing-a-page). Testing widgets.
- *Optional:* [16.8 Watching it run: telemetry](https://agentfactory.panaversity.org/building-ai-workers/skills-and-plugins/watching-it-run/). Telemetry for skills.

**Official docs.** Keep these open while you build:

- [Cloudflare Workers: Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/). Running tests inside the Workers runtime, with bindings.
- [MCP Inspector](https://modelcontextprotocol.io/docs/2026-07-28/tools/inspector). Calling the server by hand while you debug.
- [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/). Storing and searching structured logs.
- [Workers traces](https://developers.cloudflare.com/workers/observability/traces/) and [custom spans](https://developers.cloudflare.com/workers/observability/traces/custom-spans/). Following one tool call through the database, queues and workflows.
- [Workers metrics and analytics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/). Requests, errors and CPU time.
- [Claude API: MCP connector](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector). Calling your remote MCP server from the Claude API, so the eval set can run automatically.

## Why this step matters

By now the server has many moving parts, and a change to one tool description can make the model stop choosing it. Tests catch broken code, evals catch broken behaviour, and logs and traces tell you what happened when a client reports a problem. These are also what let you change a client's server with confidence, which is what they are paying you for.

## Why this technology in an MCP server: tests, evals and observability

- **What it is.** Unit and integration tests run with Vitest inside the Workers runtime; an eval set of realistic prompts with the expected tool and widget for each; structured logs, traces and metrics in Cloudflare.
- **Why an MCP server uses it.** An MCP server has two kinds of correctness: the code must do the right thing, and the model must choose the right tool from your descriptions. Ordinary tests cover the first, and evals cover the second: an automated run through the Claude API on every release, plus a manual pass in each client. Observability covers what neither can predict.
- **What it solves.** Regressions shipped to clients, tools the model silently stops using after a description change, and bug reports you can't reproduce.
- **Alternatives.** Jest or another test runner (Vitest is what Cloudflare supports for the Workers runtime), hosted eval tools, and monitoring services such as Sentry, Datadog or any OpenTelemetry backend.

**In the Agent Factory Stack.** Vitest in the Workers runtime is the stack's test tool, and evals check the protocol layer from a real client's side. See [Where each technology appears in this bootcamp](../docs/agent-factory-stack.md#where-each-technology-appears-in-this-bootcamp) in the stack guide.

## What you will learn

- Run unit tests in the Workers runtime with real bindings (KV, D1, Durable Objects, Queues)
- Write integration tests that call the server over MCP, signed in as test users
- Build an eval set of realistic prompts with expected tools and widgets, run it automatically through the Claude API's MCP connector, and run a manual pass in Claude and ChatGPT
- Log every tool call as structured data, without secrets or full personal data
- Trace a tool call across Neon, queues and workflows, and read metrics
- Run tests in CI on every push

## What you will build

A test suite (unit, integration and isolation tests), an `evals/` folder with 30 prompts and their expected tools and widgets plus a results table per client, structured logging and tracing for every tool call, a CI workflow that runs the tests, and a short `OBSERVABILITY.md` on where to look when something breaks.

## Key concepts

- **Unit test**: Checks one function on its own.
- **Integration test**: Calls the server the way a client does, over MCP.
- **Eval**: A realistic prompt with the expected tool or widget, run against a real model to check behaviour.
- **Structured log**: A log line as data (tool, user, duration, result) that you can search and count.
- **Trace**: The path of one request through every service it touched.

## Outline

1. What to test in an MCP server
2. Unit tests in the Workers runtime
3. Integration and isolation tests over MCP
4. Evals for tool and widget selection
5. Structured logs, traces and metrics
6. CI on every push

## Prerequisites

- [Step 16](../step-16-security-hardening/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 16 code into `step-17-testing-and-observability/`.**

```text
Copy my step-16 code into step-17-testing-and-observability/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-17 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-17 from my step-16 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and plan the testing.**

```text
List what this server needs tested: each tool, resource, prompt, widget, Durable Object, queue consumer, workflow, task and event, plus auth and per-user isolation. Propose a test plan with unit tests, integration tests over MCP and an eval set, and tell me what each one catches that the others don't.
```

**3. Add unit and integration tests.**

```text
Set up Vitest with Cloudflare's Workers integration so tests run in the Workers runtime with our bindings. Write unit tests for the core logic and integration tests that call the server over MCP as two test users, including tests that prove one user can't see the other's data.
```

**4. Build the eval set.**

```text
Create evals/ with 30 realistic prompts from a sales manager and staff, each with the expected tool, arguments and widget. Write an npm run evals script that sends each prompt to the Claude API with my staging server attached through the MCP connector, checks which tool the model called, and writes a results table (it needs an Anthropic API key in .dev.vars and costs a little per run). Then help me run a manual pass in claude.ai, Claude Desktop and ChatGPT, record pass or fail per client, and suggest description changes for any that fail.
```

**5. Add observability.**

```text
Log every tool call as structured JSON (tool, user ID, duration, result, error type, never secrets or full personal data), enable Workers Logs and traces, add custom spans around database, queue and workflow calls, and write OBSERVABILITY.md explaining where to look when something breaks.
```

**6. Run it in CI and deploy.**

```text
Add a CI workflow that runs the tests on every push. Deploy, trigger a few tool calls from Claude and ChatGPT, and show me the logs, a trace and the metrics for them in the Cloudflare dashboard.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)
- Vitest in the Workers runtime, and CI

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-17-testing-and-observability/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tests pass in CI, and evals/ has results from the automated run and from the manual pass in both clients
- [ ] Tenant isolation: the cross-tenant suite runs in CI on every push
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing passing CI, your eval results, and a trace of a tool call from **Claude** or **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-17-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Cloudflare Workers: testing](https://developers.cloudflare.com/workers/testing/vitest-integration/)
- [Cloudflare Workers: observability](https://developers.cloudflare.com/workers/observability/logs/workers-logs/)

---

â† [Step 16: Security Hardening for MCP Servers](../step-16-security-hardening/) Â· [Roadmap](../README.md#roadmap) Â· [Step 18: Deploying and Testing on claude.ai, Claude Desktop and ChatGPT](../step-18-deploy-and-test/) â†’

========================================
FOLDER: step-18-deploy-and-test
========================================
# Step 18: Deploying and Testing on claude.ai, Claude Desktop and ChatGPT

Take the server to production on Cloudflare and verify it properly across all target clients: separate environments, a custom domain, secrets per environment, a CI pipeline that runs the step 17 tests and gates each deploy, safe releases with rollbacks, and a cross-client test plan.

> ðŸ¬ **Stockroom's ask:** Stockroom is going live with paying customers. It needs staging and production, safe releases with a rollback, and proof that everything works in each AI app its customers use.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [17.8 How do you put a connector online safely?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/securing-a-remote-server/). Access keys, Origin checks and staging.
- [Field guide F6, Deploying to Cloudflare Workers](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/field-guide-connectors/#f6-deploying-to-cloudflare-workers). Deploying step by step.
- [17.6 How do you trust a connector an agent wrote?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/specify-generate-verify/). Testing what the agent built.
- [20.16 How do today's products do this?, "How to show your connector's screen in your app"](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-todays-tools-realize-it/#how-to-show-your-connectors-screen-in-your-app) and [MCP Apps field guide F1, Testing a page](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/field-guide-mcp-apps/#f1-testing-a-page). What Claude and ChatGPT support today, and how to connect and test in each, step by step.

**Official docs.** Keep these open while you build:

- [Wrangler: environments](https://developers.cloudflare.com/workers/wrangler/environments/). Separate dev, staging and production.
- [Cloudflare Workers: secrets](https://developers.cloudflare.com/workers/configuration/secrets/). Secrets per environment.
- [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/). Viewing your structured tool-call logs.
- [Workers metrics and analytics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/). Requests, errors and CPU time.
- [Cloudflare: GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/). Running tests and deploys in CI.
- [Cloudflare: rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/). Undoing a bad release.
- [Neon: branching](https://neon.com/docs/introduction/branching). A database branch per environment.
- [MCP security best practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). The release security checklist.

## Why this step matters

A server that works on your laptop isn't done. This step covers what it takes to run reliably for real users in Claude and ChatGPT, and how to catch client-specific differences before your users do.

## Why this technology in an MCP server: environments, CI/CD and safe releases

- **What it is.** Separate dev, staging and production environments with Wrangler, each with its own secrets, D1, Neon branch and bindings; a CI/CD pipeline that tests and deploys; versioned releases with rollbacks; and a manual test plan for each client.
- **Why an MCP server uses it.** An MCP server is used by real people through several hosts, and Claude and ChatGPT don't behave identically. Clients paying for your server expect it to stay up, to be changed safely and to be fixed quickly when something breaks.
- **What it solves.** Releasing untested changes straight to clients, not knowing why a tool call failed, and client-specific bugs that only users discover.
- **Alternatives.** Other CI/CD services, Cloudflare's own Git integration (Workers Builds), or deploying by hand from a laptop, which doesn't scale past one developer and one client.

**In the Agent Factory Stack.** Before a production deploy, know which parts of the stack move with you and which tie you to Cloudflare. See [The honest trade-off: lock-in](../docs/agent-factory-stack.md#the-honest-trade-off-lock-in) in the stack guide.

## What you will learn

- Set up separate dev, staging and production environments with Wrangler
- Manage secrets and configuration safely
- Run the step 17 tests and automated evals in a CI/CD pipeline that gates every deploy
- Release safely with versions, gradual rollout and rollbacks
- Run a manual test plan in claude.ai, Claude Desktop and ChatGPT
- Watch production with the logs and traces from step 17 after each release

## What you will build

A production deployment of the sales server on a custom domain, staging and production environments, a CI/CD pipeline that tests before it deploys, a release checklist with rollback steps, and a cross-client test plan.

## Key concepts

- **Environments**: Isolated configs and databases per stage.
- **CI/CD**: Tests run automatically on every push, and deploys happen only when they pass.
- **Rollback**: Returning production to the previous version in one step.
- **Cross-client testing**: Same server, different hosts. Verify behavior in each.

## Outline

1. Environments and custom domains
2. Secrets and configuration
3. CI/CD with the step 17 tests
4. Releases and rollbacks
5. Cross-client manual test plan
6. Release checklist

## Prerequisites

- [Step 17](../step-17-testing-and-observability/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 17 code into `step-18-deploy-and-test/`.**

```text
Copy my step-17 code into step-18-deploy-and-test/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-18 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-18 from my step-17 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Plan the production setup.**

```text
Plan a production setup for this server on Cloudflare: separate dev, staging and production environments, custom domain, secrets, separate D1 and Neon databases per environment, and the Durable Object, Queues and Workflow from steps 11 to 13 bound in each environment.
```

**3. Configure environments.**

```text
Implement the environments in the wrangler config and add npm scripts to deploy each one. Make sure no secret is committed.
```

**4. Add CI/CD.**

```text
Extend the CI workflow from step 17 so every push runs the tests, merges to main deploy to staging, and a manual approval deploys to production. Before that approval, run the step 17 automated eval script against staging (with the Anthropic API key as a CI secret) and block the release if the pass rate drops.
```

**5. Run the cross-client test plan.**

```text
Write a manual test plan as a markdown checklist covering every tool and widget in claude.ai, Claude Desktop and ChatGPT, then walk me through running it.
```

**6. Prepare the release.**

```text
Create a release checklist covering versioning, changelog, gradual rollout, rollback and what to watch in the logs and traces after each release. Then do a practice rollback.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-18-deploy-and-test/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: the cross-tenant suite passes against staging before each production release, and no tenant data or settings are shared between environments
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Project defence recorded (up to five minutes: it works, one tool end to end, one tenant-isolation decision, one change you made; see [SUBMITTING.md](../SUBMITTING.md#10-defend-your-project)) and its link added to this step's NOTES.md
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing your production server passing the cross-client test plan in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-18-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Cloudflare: Model Context Protocol](https://developers.cloudflare.com/agents/model-context-protocol/)
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix)

---

â† [Step 17: Testing, Evals and Observability](../step-17-testing-and-observability/) Â· [Roadmap](../README.md#roadmap) Â· [Step 19: Generative UI: An Intent-Driven Sales Dashboard](../step-19-generative-ui-dashboard/) â†’

========================================
FOLDER: step-19-generative-ui-dashboard
========================================
# Step 19: Generative UI: An Intent-Driven Sales Dashboard

Put the bootcamp's north star to work on the sales server. A user asks in plain language, for example "show me last quarter's sales forecast", and the model chooses and fills the right widget with live Neon data, in both Claude and ChatGPT.

> ðŸ¬ **Stockroom's ask:** Stockroom's customers' managers don't want to learn a dashboard. They want to ask "how did we do last quarter?" and get the right screen. This is the feature Stockroom will sell on.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [20.10 Should the AI design the screen?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/screens-the-ai-designs/). Fixed, approved-parts and open screens. This is the core of generative UI.
- [20.15 How do the pieces fit together?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-the-pieces-fit/). Core MCP plus extensions as one connector, and common mistakes.
- [20.4 Who does a click act as?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/who-a-click-acts-as/). Who a widget action runs as.
- [20.7 What if the data holds page code?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/untrusted-text-on-the-screen/). Handling text you didn't write safely in a widget.
- [Lab 20b, a full interactive app](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/lab-review-workspace/). A worked example the size of this step.

**Official docs.** Keep these open while you build:

- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview). The standard behind every widget.
- [MCP Apps: build an app](https://modelcontextprotocol.io/extensions/apps/build). Tool-to-UI linking and widget messaging.
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). What renders where.

## Why this step matters

This is the bootcamp's north star, Generative UI + MCP: an app built around intent instead of navigation. The interface comes out of the user's request, and MCP supplies the tools, data, skills and governance behind it. It is also the last feature the sales server gets: step 20 puts a price on it, and in the step 21 capstone you build a new product from the same parts.

## Why this technology in an MCP server: Generative UI

- **What it is.** Generative UI means the model chooses which screen to show, and fills it, from what the user asks, instead of the user navigating menus. Your server supplies a library of well-described widgets and the data behind them.
- **Why an MCP server uses it.** MCP is how the model reaches your tools, data and widgets, and MCP Apps is how the chosen screen reaches the chat. The server's job is to make the right screen easy to choose and safe to show.
- **What it solves.** Fixed dashboards that never quite match the question, and one-widget-per-tool designs that can't combine views.
- **Alternatives.** A fixed dashboard app, one fixed widget per tool (step 9), or letting the model generate its own HTML ("open screens" in book lesson 20.10), which is harder to keep safe.

**In the Agent Factory Stack.** The dashboard is the connector-native idea in full: the model chooses the screen, and your server supplies the capabilities and data. See [From a traditional app to a connector-native app](../docs/agent-factory-stack.md#from-a-traditional-app-to-a-connector-native-app) in the stack guide.

## What you will learn

- Design a widget library that the model can compose from
- Map user intents to tools, skills and widgets
- Feed widgets from everything the server already has: Neon data, the draft order in each user's Durable Object, import status from the queue, and report runs from the Workflow
- Evaluate the result with real prompts in Claude and ChatGPT
- Reflect on where generative UI helps, and where a fixed UI is better

## What you will build

A complete, deployed sales-insights server where the dashboard is generated from the user's intent.

## Key concepts

- **Intent over navigation**: No menus. The request drives the interface.
- **Composable widgets**: Small, well-described components the model can choose from.
- **Governance**: Auth, annotations and confirmations keep generative UI safe.

## Outline

1. The dashboard brief and architecture
2. Building the widget library
3. Intent-to-UI mapping with tools and skills
4. Putting it together
5. Evaluation in Claude and ChatGPT
6. Retrospective: where generative UI helps, and where a fixed UI is better

## Prerequisites

- [Step 18](../step-18-deploy-and-test/)
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 18 code into `step-19-generative-ui-dashboard/`.**

```text
Copy my step-18 code into step-19-generative-ui-dashboard/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-19 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-19 from my step-18 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and design the dashboard.**

```text
Design the dashboard: an intent-driven sales dashboard where the user asks in plain language and the model chooses and fills the right widgets with live Neon data. Map ten example intents to the tools, skills and widgets each one needs.
```

**3. Build the widget library.**

```text
Refactor the widgets into a small composable library (KPI card, table, chart, form, report) with consistent props and theming, and descriptions that help the model pick between them.
```

**4. Wire intents to the UI.**

```text
Update the tools and the monthly-sales-review skill so each example intent produces the right combination of widgets. Add any missing tools.
```

**5. Evaluate.**

```text
Write an evaluation script of 20 realistic prompts with the expected tool and widget for each. Help me run them in Claude and ChatGPT and record the results.
```

**6. Reflect and polish.**

```text
Summarize where generative UI worked well and where a fixed UI would have been better, then write it up in step-19-generative-ui-dashboard/NOTES.md (leave the bootcamp's README.md unchanged).
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-19-generative-ui-dashboard/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: every dashboard intent and widget is scoped to the caller's company
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing two different intents producing two different dashboard widgets in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-19-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Generative UI + MCP: The New Stack for AI-Native Applications (ODSC)](https://odsc.medium.com/generative-ui-mcp-the-new-stack-for-ai-native-applications-b62af183f2aa)
- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview)

---

â† [Step 18: Deploying and Testing on claude.ai, Claude Desktop and ChatGPT](../step-18-deploy-and-test/) Â· [Roadmap](../README.md#roadmap) Â· [Step 20: Billing and Distribution: Charging for Your Server and Listing It](../step-20-billing-and-distribution/) â†’

========================================
FOLDER: step-20-billing-and-distribution
========================================
# Step 20: Billing and Distribution: Charging for Your Server and Listing It

Turn the server into something you can sell. You add plans and payment with Stripe, check every tool call against the company's plan and usage limits on the server, and prepare the server for listing in Claude's Connectors Directory and in ChatGPT's plugin directory: the review checklist, privacy policy, screenshots and test account a reviewer needs.

> ðŸ¬ **Stockroom's ask:** Stockroom needs revenue: a plan for each customer company, usage limits that protect its costs, and listings in Claude's and ChatGPT's directories so new customers can find it.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [17.9 How do you charge for a connector?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/charging-for-a-connector/). Value on the server, a plan check on every call, and payment outside the AI.
- [20.15 How do the pieces fit together?, "Where does the check of who has paid go?"](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-the-pieces-fit/#where-does-the-check-of-who-has-paid-go). The paid-plan check stays on the server, and no screen holds a checkout.
- [17.5 When is a connector worth writing?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/built-in-custom-skill-or-connector/). What a client will actually pay for.
- [20.16 How do today's products do this?, "Product reference"](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-todays-tools-realize-it/#product-reference). Where MCP Apps run today and each client's rules, including Claude's directory badge and the screenshots a submission needs.
- [MCP Apps field guide F2, The interactive-connector checklist](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/field-guide-mcp-apps/#f2-the-interactive-connector-checklist). The checks to pass before you publish.

**Official docs.** Keep these open while you build:

- [Stripe Checkout](https://docs.stripe.com/payments/checkout) and [Stripe subscriptions](https://docs.stripe.com/billing/subscriptions/overview). Taking payment for plans, on Stripe's own pages.
- [MCP: Elicitation, URL mode](https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation#url-mode-elicitation-requests). Sending the user to a page such as Stripe Checkout, so payment details never pass through the chat.
- [Stripe webhooks](https://docs.stripe.com/webhooks). Updating a company's plan when a payment succeeds or a subscription ends.
- [Claude: directory or custom connector](https://claude.com/docs/connectors/building/directory-vs-custom). When to list publicly and when to share a custom connector.
- [Claude: submitting to the Connectors Directory](https://claude.com/docs/connectors/building/submission) and [review criteria](https://claude.com/docs/connectors/building/review-criteria). What Anthropic checks.
- [OpenAI: upload and submit your plugin](https://developers.openai.com/plugins/deploy/submission). How ChatGPT's plugin directory (which replaced its app directory) accepts a plugin built on your MCP server.

## Why this step matters

Skills only turn into income when someone pays. Most clients will pay you to build and run a server for them, and some products are sold to many users at once. Either way, you need plans, limits that protect your costs, and a way for users to find and connect the server. Directory listing also signals to clients that the server passed a review.

## Why this technology in an MCP server: billing and directory listing

- **What it is.** Stripe for plans, checkout and subscriptions; a plan and usage check on the server for every tool call, using the Durable Object counters you already have; and the materials Claude's and ChatGPT's directories require.
- **Why an MCP server uses it.** The model and the chat window can't be trusted to enforce payment, so the server decides on every call whether this company's plan allows it. Payment itself happens on Stripe's pages, outside the chat, as the book recommends. Directories are how most users will discover and add a connector.
- **What it solves.** Unpaid use that costs you money, users who can't find or trust your server, and rejected submissions because a privacy policy, test account or screenshots were missing.
- **Alternatives.** Other payment providers such as Paddle or Lemon Squeezy, invoicing a client directly for a private server, or sharing a custom connector URL instead of a public listing.

**In the Agent Factory Stack.** A connector-native app needs no model subscription of its own, which shapes what you charge for. See [From a traditional app to a connector-native app](../docs/agent-factory-stack.md#from-a-traditional-app-to-a-connector-native-app) in the stack guide.

## What you will learn

- Design plans (for example free, pro and team) with usage limits that match your costs
- Take payment with Stripe Checkout and keep the company's plan in sync with Stripe webhooks
- Check the company's plan and usage on every tool call, with a clear message and upgrade link when a limit is reached
- Keep checkout out of the chat and out of widgets
- Ask the user to approve a cost before the server spends it, with elicitation: a form that states the cost, or a URL-mode link to Stripe Checkout so card details never pass through the chat
- Prepare a directory submission: review checklist, privacy policy, terms, test account and screenshots
- Choose between a public listing and a custom connector for a single client

## What you will build

Three plans stored in Neon, a Stripe Checkout link and webhook handler that update the company's plan, per-plan monthly limits counted per company in a Durable Object named from the company ID and checked on every tool call, a `get_my_plan` tool and widget that show usage and an upgrade link that opens Stripe outside the chat, and a `DISTRIBUTION.md` with the completed directory checklist and the submission materials for Claude and ChatGPT.

## Key concepts

- **Plan check on every call**: The server, not the model or the widget, decides if a call is allowed.
- **Usage metering**: Counting calls or work per company per period, here in a Durable Object named from the company ID, so one company's usage never counts against another's.
- **Checkout outside the chat**: Payment happens on Stripe's own page, reached by a link.
- **Webhooks**: Stripe tells your server when a payment succeeds or a subscription changes.
- **Cost confirmation**: Before an action that costs money, the server asks the user through elicitation, as Supabase's server does before it creates a paid project. Payment itself happens at a URL (URL mode), never in a form.
- **Directory review**: The checks a client's directory runs before listing your server.

## Outline

1. What to charge for, and plan design
2. Stripe Checkout and subscriptions
3. Webhooks and keeping the plan in sync
4. Plan and usage checks on every tool call
5. Showing usage and upgrades without a checkout in the chat
6. Billing attack tests: the wrong company, the wrong person, repeated and late events, races and cancellations
7. Preparing for Claude's and ChatGPT's directories
8. Testing in Claude and ChatGPT

## Prerequisites

- [Step 19](../step-19-generative-ui-dashboard/)
- The tools and accounts listed in the [main README](../README.md#prerequisites), plus a free [Stripe](https://stripe.com/) account in test mode

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 19 code into `step-20-billing-and-distribution/`.**

```text
Copy my step-19 code into step-20-billing-and-distribution/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-20 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Then create a Neon branch named step-20 from my step-19 branch and point this step's database settings (the connection string in .dev.vars and as a secret, and Hyperdrive once the server uses it) at the new branch, so my earlier steps keep working while they are graded.
```

**2. Switch to plan mode and design the plans.**

```text
Read book lesson 17.9 and the "Where does the check of who has paid go?" section of lesson 20.15 (both linked in this step). Propose three plans for this sales server with monthly limits that cover my Cloudflare and Neon costs, and plan how the server checks the plan on every tool call, where usage is counted, and how payment happens outside the chat.
```

**3. Add Stripe.**

```text
Using Stripe in test mode, create the products and prices, add a Checkout link per plan, and add a webhook endpoint to the Worker that verifies Stripe's signature and updates the company's plan in Neon. Create each Checkout session on the server for the signed-in company, only for its owner or admin, and record the session ID against that company in Neon; when the webhook arrives, find the company from that stored record, never from metadata or anything the client sent. Process each Stripe event once (store its event ID) and ignore an event older than the plan change you already applied. Store the Stripe keys as Wrangler secrets.
```

**4. Check the plan on every call.**

```text
Count each company's monthly usage in a Durable Object named from the company ID (org:<orgId>) and check it, with the company's plan, at the start of every tool call. When a limit is reached, return a clear, recoverable message with an upgrade link that opens outside the chat. Add a get_my_plan tool and a small widget showing plan and usage, with no checkout inside it. When the user asks to upgrade from the chat, return input_required with a URL-mode elicitation that opens the Stripe Checkout page (never a form asking for card details), and treat the plan as changed only when Stripe's webhook says so. Before an action that uses a large share of the plan, such as a year-long report, confirm with a form-mode elicitation that states how much of the monthly limit it will use. Reuse the sealed requestState helper from step 16, and keep the plain upgrade link as the fallback for clients without elicitation.
```

**5. Prove the billing can't be tricked.**

```text
Add billing tests that must pass before this step is done: a member who isn't an owner or admin tries to upgrade the company and is refused; a webhook for a Checkout session recorded against company A can't change company B's plan, even when its metadata names B; the same event delivered twice changes the plan once; an older event arriving after a newer one doesn't undo it; twenty tool calls at once can't go past the usage limit (the Durable Object counts them one at a time); and a cancellation while a report or import is queued stops the work at its next run-time check instead of finishing on a plan the company no longer has. Run them and show me the results.
```

**6. Prepare the directory submissions.**

```text
Read Claude's directory submission and review-criteria docs and the build-mcp-app skill's directory checklist, and OpenAI's plugin submission guide. Create DISTRIBUTION.md with a completed checklist, a privacy policy and terms draft, a test account plan for reviewers, and the screenshots each directory needs. Tell me what's still missing before I could submit.
```

**7. Deploy and test.**

```text
Deploy, then walk me through a test-mode purchase, hitting a limit and upgrading, and checking get_my_plan, in Claude and ChatGPT.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)
- Stripe test mode

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-20-billing-and-distribution/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only, and no Stripe keys)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Stripe runs in test mode only, and the webhook verifies signatures
- [ ] Billing tests pass: a non-admin upgrade is refused, a session for one company can't change another's plan, duplicate and out-of-order events are handled, concurrent calls can't pass the limit, and a cancellation stops queued work
- [ ] An upgrade from the chat goes through a URL-mode elicitation to Stripe Checkout (or the link fallback), and a costly action asks for confirmation first
- [ ] DISTRIBUTION.md has the directory checklist and submission materials (you don't have to actually submit)
- [ ] Tenant isolation: plans and usage limits are per company, and one company's usage never counts against another's
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing a usage limit being reached and of get_my_plan after a test-mode upgrade in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-20-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [Stripe documentation](https://docs.stripe.com/)
- [Claude: Connectors Directory submission](https://claude.com/docs/connectors/building/submission)
- [Built-in skill: `build-mcp-app` directory checklist (see `.claude/skills/`)](../.claude/skills/build-mcp-app/references/directory-checklist.md)

---

â† [Step 19: Generative UI: An Intent-Driven Sales Dashboard](../step-19-generative-ui-dashboard/) Â· [Roadmap](../README.md#roadmap) Â· [Step 21: Capstone: A Complete MCP App for a Real Client](../step-21-capstone-mcp-app/) â†’

========================================
FOLDER: step-21-capstone-mcp-app
========================================
# Step 21: Capstone: A Complete MCP App for a Real Client

Build one complete, client-ready MCP app with the simplest design that meets a client's needs. Every capstone has the same core: a multi-tenant remote MCP server on Cloudflare Workers with sign-in, business data in Neon with row-level security, screens chosen from intent, security, tests, production deploys and a price. On top of that core, you add only the extras the client actually needs (company SSO, a dedicated database for an enterprise customer, search by meaning, skills, Durable Objects, Queues, Workflows, Tasks, Events, self-serve billing, a directory listing and more), and you justify each one. The capstone grades your judgment, not how many technologies you use. This time you don't extend the sales server. You start Stockroom's next product from a brief (or a product for a client of your own), which is the job you'll do as an FDE or a founder, and the result is your portfolio piece.

> ðŸ¬ **Stockroom's ask:** Stockroom's sales assistant is selling, and its customers now want inventory and purchasing too. This time Stockroom hands you a brief instead of prompts. (You may bring a client of your own instead.)

> **Note:** Some extensions (Skills over MCP, Tasks and Events) may still be rolling out in Claude or ChatGPT. Check the [client support matrix](https://modelcontextprotocol.io/extensions/client-matrix). If you choose one of them, make sure the app still works through plain tools where a client doesn't support them yet.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [17.5 When is a connector worth writing?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/built-in-custom-skill-or-connector/). Deciding what the client actually needs before building.
- [20.15 How do the pieces fit together?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-the-pieces-fit/). Core MCP plus extensions as one connector, the common mistakes, and (in its last section) where the check of who has paid goes when the app has screens.
- [18.9 How does one connector serve many companies?](https://agentfactory.panaversity.org/building-ai-workers/securing-connectors/what-a-tenant-is/). A product serves many companies, and each company's people and data stay apart.
- [19.7 Shared tables, or a database per company?](https://agentfactory.panaversity.org/building-ai-workers/business-data-and-retrieval/three-ways-to-keep-data-apart/). Choosing how tenants are separated in Neon.
- [Lab 20b, a full interactive app](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/lab-review-workspace/). A worked example of a full app, end to end.
- *Optional:* [17.10 How do you see what a connector did?](https://agentfactory.panaversity.org/building-ai-workers/connectors-and-mcp/watching-a-connector/). Knowing what the app is doing once real users arrive.

**Official docs.** Keep these open while you build:

- [MCP specification (2026-07-28)](https://modelcontextprotocol.io/specification/2026-07-28). The protocol, for every design decision you make.
- [MCP extensions overview](https://modelcontextprotocol.io/extensions/overview). All the extensions your app uses, in one place.
- [Better Auth: organization plugin](https://better-auth.com/docs/plugins/organization). Companies, members and roles for a multi-tenant app.
- [Neon: branching](https://neon.com/docs/introduction/branching). A separate branch for the new product and for testing.
- [Cloudflare Workers: pricing](https://developers.cloudflare.com/workers/platform/pricing/). Your running costs, for pricing the product.
- [Neon: plans](https://neon.com/docs/introduction/plans). Database costs, for pricing the product.

## Why this step matters

Every earlier step taught one technology on the same sales server, with the prompts written for you. Clients don't arrive with prompts. They arrive with a business problem, and you decide which parts to use and how they fit. The capstone proves you can take a brief, design the product, build it with Claude Code, ship it to the AI apps the client already uses, and explain your choices. It is the piece you show to clients and employers, and it pulls together what you practised for the PCDV-F and CCDV-F exams.

## Why this technology in an MCP server: The right ones, together

- **What it is.** The capstone combines the bootcamp's core technologies with the extras a real client needs. The requirements table below marks each feature as core or extra, and maps it to the technology and step that teaches it.
- **Why an MCP server uses it.** Each technology solves a different problem for an MCP server: Workers make it reachable, resources and prompts give users data and starting points, OAuth says who is calling, Neon holds the business data, pgvector searches it by meaning, KV caches it, MCP Apps shows it, skills teach the model the job, Durable Objects keep exact per-user state, Queues and Workflows run long work, Tasks and Events give that work a standard face, security hardening, tests and environments keep it safe and reliable, and billing and directory listing make it a product.
- **What it solves.** A real client's problem, end to end, in the AI apps they already use.
- **Alternatives.** Use the simplest piece that meets each requirement, and say why in NOTES.md. An extra you add without a client need costs points, because clients pay for a product they can run, not for a tour of the bootcamp. A client on another cloud may need other hosting or databases, but the MCP design (tools, auth, widgets, skills, tasks and events) carries over unchanged.

**In the Agent Factory Stack.** The capstone uses the whole stack, and the guide says when a client's situation justifies something else. See [When to choose something else](../docs/agent-factory-stack.md#when-to-choose-something-else) in the stack guide.

## What you will learn

- Turn a client brief into an architecture, choosing the right Cloudflare service and MCP feature for each requirement (the rules in [AGENTS.md](../AGENTS.md))
- Build a multi-tenant MCP server from scratch, where each company's users and data stay apart
- Combine the core technologies with only the extras a client needs, into one product that works in Claude and ChatGPT
- Plan fallbacks for extensions a client doesn't support yet
- Evaluate the product with realistic prompts, and document it for a client handover
- Present the product: a short demo, an architecture diagram and a price you could charge

## What you will build

**Stockroom Inventory**: Stockroom's next product, an AI-native inventory and purchasing app for the same small distributors and retailers. Their staff run the stockroom by asking Claude or ChatGPT, and the right screen appears in the chat. You may pick another client and domain instead (for example a clinic's appointments or a contractor's jobs), as long as your product meets this table. Build every **Core** row. Then pick at least two **Extra** rows that your client needs, and for each one write in NOTES.md the need, why something simpler isn't enough, and what it costs to run. For each extra you leave out, write one line on why the client doesn't need it.

| Requirement | Core or extra | Stockroom feature | Technology (step) |
| --- | --- | --- | --- |
| Remote server, good tools | Core | Tools for products, stock levels, suppliers and purchase orders, with annotations and recoverable errors | Workers, tool design (1, 2) |
| Reference data and starter prompts | Extra | Supplier terms and the product catalog as resources, and prompts such as "weekly stock check" | Resources and prompts (3) |
| Sign-in, many companies | Core | Each company has its own staff, roles (staff, manager) and data | Better Auth + D1, organization plugin (4), per-company row-level security (6) |
| Company sign-in (SSO) | Extra | A company's staff sign in with the company's own identity provider, for a client whose customers ask for it | Better Auth SSO plugin (4) |
| Tenant isolation everywhere | Core | Shared tables with row-level security, per-company settings, tenant-scoped keys, objects, messages, runs and events, and a cross-tenant test suite | Multi-tenant architecture (7) |
| Enterprise tier | Extra | A dedicated Neon database for one enterprise customer, behind the tenant router, for a client that sells to companies who require it | Multi-tenant architecture (7) |
| Business data | Core | Products, stock movements, suppliers and purchase orders, in a schema normalized to 3NF | Relational design + Neon Postgres (5, 6) |
| Search by meaning | Extra (core if the product answers questions from documents) | Supplier terms, return rules and the product catalog searchable by meaning, citing document and line or abstaining, measured by a question set in CI | pgvector retrieval (8) |
| Fast, slightly stale data | Extra | Supplier catalog and settings cached for quick lookups | Workers KV (2 to 4, 7) |
| Screens in the chat | Core | Stock table, reorder form, purchase-order card and a KPI dashboard, chosen by the model from intent | MCP Apps + generative UI (9, 19) |
| Know-how | Extra | A `weekly-reorder-review` skill that checks low stock, proposes orders and explains them, plus a per-company playbook (reorder rules and approvers) served only to that company | Skills over MCP (10) |
| Consistent per-user state | Extra | A purchase-order draft built over several messages, and per-user rate limits | Durable Objects (11) |
| Background work | Extra | Bulk import of a supplier price list or stock count from CSV, with failed rows reported | Queues (12) |
| Multi-step job with waiting | Extra | Purchase-order approval: manager approves, the order is sent, the app waits for the delivery confirmation and sends reminders | Workflows (13) |
| Long-running work, standard face | Extra | A month-end stock valuation report that clients can track | Tasks, backed by a Workflow (14) |
| Telling the client when something happens | Extra | `stock.low`, `po.approved` and `delivery.received` events | Events (15) |
| Safe against attack | Core | A threat model, token audience checks, least-privilege tools, elicitation confirmations before destructive actions, and an injection test on supplier and order notes | Security hardening (16) |
| Proven and observable | Core | Unit and integration tests, an eval set for tool and screen choice, structured logs and traces | Testing, evals and observability (17) |
| Production | Core | Staging and production environments, CI/CD and a release checklist with rollback | Deploy and test (18) |
| A price | Core | A monthly price with the Cloudflare and Neon costs behind it, in CLIENT.md and NOTES.md | Billing and distribution (20) |
| Self-serve plans and billing | Extra | Plans per company with usage limits checked on every call, and Stripe test-mode checkout, for a product sold to many companies (a bespoke build for one client is usually invoiced instead) | Billing and distribution (20) |
| Directory listing | Extra | A directory submission pack, for a product that customers should find in Claude's and ChatGPT's directories | Billing and distribution (20) |

## Key concepts

- **Brief to architecture**: Map each client requirement to the simplest technology that meets it, and write down why.
- **Core and extras**: The core is what every multi-tenant MCP product needs. An extra earns its place only when a client need calls for it.
- **Multi-tenancy**: One deployment serves many companies, and every query, object name and queue message carries the company and user it belongs to.
- **Graceful fallback**: When a client doesn't support an extension, plain tools still get the job done.
- **Evaluation**: A fixed set of realistic prompts with the expected tools and screens, run in each client before every release.
- **Handover**: Documentation, a demo and a test plan that let a client run and trust what you built.

## Outline

1. The client brief and choosing a product
2. Architecture: mapping requirements to technologies
3. A fresh project, tenants and sign-in
4. Data model and core tools
5. Screens and generative UI
6. The extras the client needs, and why
7. Production deploy, evaluation and fallbacks
8. Demo, documentation and pricing
9. Validating with a client

## Prerequisites

- [Step 20](../step-20-billing-and-distribution/), and every step before it
- The tools and accounts listed in the [main README](../README.md#prerequisites)

## Build it with Claude Code

> ðŸ§­ **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)). The prompts here are shorter than in earlier steps on purpose: you make more of the decisions.

**1. Start a new thread for this step in your bootcamp's Claude project, then copy your step 20 code into `step-21-capstone-mcp-app/` as a starting skeleton.**

```text
Copy my step-20 code into step-21-capstone-mcp-app/ so I can build on it. Copy only the source and config files: skip README.md (this folder already has the bootcamp's README, which must not change), NOTES.md, node_modules/, .wrangler/, dist/ and .dev.vars. Then rename the Worker in the wrangler config to learn-mcp-step-21 so it deploys alongside my earlier steps instead of replacing them, run npm install, and confirm the project still builds. Don't change any features yet.
```

**2. Switch to plan mode and design the product.**

```text
Read step-21-capstone-mcp-app/README.md and the technology rules in AGENTS.md. I'm building Stockroom Inventory (or tell me if I name another product). Propose the architecture: tenants and roles, Neon tables, the tools with their annotations, and the widgets for every Core row. Then interview me about the client's needs and propose which Extra rows to add, at least two, with the need, why something simpler isn't enough and the running cost for each, and one line for each extra we leave out. If we choose Skills, Tasks or Events, include a fallback for clients that don't support them yet. Write the agreed design to step-21-capstone-mcp-app/NOTES.md.
```

**3. Start the product on a clean base.**

```text
Remove the sales-specific code, keeping the auth, Workers, widget build and test setup. Create a new D1 database for Stockroom Inventory's sign-in and a new Neon project or branch for its data, add tenants and roles (and single sign-on with Better Auth's SSO plugin only if we chose that extra), and make every query and tool scoped to the signed-in user's company.
```

**4. Build the data model and core tools.**

```text
Create the Neon schema and seed data for two sample companies, then build the core tools for products, stock, suppliers and purchase orders. If we chose search by meaning, make supplier terms and the catalog searchable with pgvector, citing or abstaining, with a retrieval question set. Add tests that one company can never see another's data.
```

**5. Build the screens.**

```text
Build the stock table, reorder form, purchase-order card and KPI dashboard widgets, and write tool and widget descriptions so the model picks the right screen from the user's intent.
```

**6. Add only the extras you chose.**

```text
Read the extras we chose in NOTES.md. Build each one the way its step taught it, scoped to the caller's company, with tests. Don't add anything that isn't on that list. If building an extra shows it isn't needed after all, tell me so we can drop it and update NOTES.md.
```

**7. Ship and evaluate.**

```text
Write SECURITY.md with a threat model and a test for each risk, add unit and integration tests, structured logs and traces, then set up staging and production environments with CI/CD. Then write an evaluation of 25 realistic prompts from a stockroom worker and a manager, with the expected tools and screens, and help me run it in claude.ai, Claude Desktop and ChatGPT and record the results in NOTES.md.
```

**8. Make it a product and prepare the handover.**

```text
If we chose self-serve billing, add plans per company with usage limits checked on every call and Stripe test-mode checkout outside the chat, with step 20's billing tests. If we chose directory listing, write DISTRIBUTION.md with the submission pack. Then add to NOTES.md: an architecture diagram in Mermaid, setup steps for a new client, known limits and fallbacks, a three-minute demo script, and a suggested monthly price with your reasoning.
```

**9. Validate it with a client.**

```text
Help me write CLIENT.md for a real small business, or a classmate playing one: discovery notes from a 30-minute interview about how they track stock today, a one-page proposal with scope and what is out of scope, a price with the costs behind it, notes from a live demo with their feedback, and five acceptance tests in their words, each marked passed or failed after they try the app.
```

## Testing targets

- claude.ai and Claude Desktop (primary)
- ChatGPT (custom MCP server)

## Submission checklist

Submit through your **fork**, following [SUBMITTING.md](../SUBMITTING.md). â›” Do not open a pull request to the bootcamp repo.

- [ ] Your fork is synced with the bootcamp repo
- [ ] All code for this step is in `step-21-capstone-mcp-app/` and pushed to your fork
- [ ] No secrets are committed (`.dev.vars.example` only)
- [ ] The server is deployed to your own Cloudflare account and the `/mcp` URL works
- [ ] Tenant isolation: at least two sample companies (plus a dedicated-database company if you chose the enterprise tier), and the cross-tenant suite proves they never see each other's data
- [ ] It works in claude.ai or Claude Desktop
- [ ] It works in ChatGPT (custom MCP server)
- [ ] Every Core row is implemented, and at least two Extra rows, each justified in NOTES.md (with a fallback where a client doesn't support an extension yet)
- [ ] NOTES.md has the architecture, evaluation results, setup steps, demo script and price
- [ ] CLIENT.md has the discovery notes, proposal, price, demo feedback and acceptance test results
- [ ] Project defence recorded (up to ten minutes: it works, one tool end to end, one tenant-isolation decision, one change you made; see [SUBMITTING.md](../SUBMITTING.md#10-defend-your-project)) and its link added to this step's NOTES.md
- [ ] Screenshots are committed in this step's folder as `claude.png` and `chatgpt.png` (add more files if you need them, and crop out anything private), showing at least three different screens chosen from intent in **Claude** and **ChatGPT**
- [ ] NOTES.md starts with this step's live `/mcp` URL
- [ ] A demo video of up to three minutes is recorded, and its link is in NOTES.md
- [ ] **Required reading:** you read [Sell the work, not the software](https://agentfactory.panaversity.org/from-skills-to-income/sell-the-work-not-the-software/) and the three pages after it, and `NOTES.md` says in a short paragraph which service you would sell first, to whom, and at what price per result
- [ ] **[Reflection](../docs/take-charge-of-your-own-learning.md#after-each-step-reflect):** `NOTES.md` ends with three lines in your own words: what you learned, what was hard and how you got past it, and what you will learn next on your own
- [ ] Tagged `step-21-done` and pushed (in GitHub Desktop: **History**, right-click the commit, **Create Tagâ€¦**, then **Push origin**)
- [ ] Submitted once through the [form](https://forms.gle/u1m8F7UjDJxk3J9M6), or your response there updated: fork URL, the last step you completed and its live server URL (see [SUBMITTING.md](../SUBMITTING.md#8-submit-your-work))

## References

- [MCP Apps overview](https://modelcontextprotocol.io/extensions/apps/overview)
- [Extensions client support matrix](https://modelcontextprotocol.io/extensions/client-matrix)
- [Cloudflare: Model Context Protocol](https://developers.cloudflare.com/agents/model-context-protocol/)
- [Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/), [Queues](https://developers.cloudflare.com/queues/) and [Workflows](https://developers.cloudflare.com/workflows/)

---

â† [Step 20: Billing and Distribution: Charging for Your Server and Listing It](../step-20-billing-and-distribution/) Â· [Roadmap](../README.md#roadmap)

