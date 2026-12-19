# Step 19: Generative UI: An Intent-Driven Sales Dashboard

Put the bootcamp's north star to work on the sales server. A user asks in plain language, for example "show me last quarter's sales forecast", and the model chooses and fills the right widget with live Neon data, in both Claude and ChatGPT.

> 🏬 **Stockroom's ask:** Stockroom's customers' managers don't want to learn a dashboard. They want to ask "how did we do last quarter?" and get the right screen. This is the feature Stockroom will sell on.

## Learn first

This bootcamp is the hands-on companion to [The AI Agent Factory](https://agentfactory.panaversity.org/). Study these lessons from the book **before** you start building this step:

- [20.10 Should the AI design the screen?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/screens-the-ai-designs/). Fixed, approved-parts and open screens. This is the core of generative UI.
- [20.15 How do the pieces fit together?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/how-the-pieces-fit/). Core MCP plus extensions as one connector, and common mistakes.
- [20.4 Who does a click act as?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/who-a-click-acts-as/). Who a widget action runs as.
- [20.7 What if the data holds page code?](https://agentfactory.panaversity.org/building-ai-workers/mcp-apps/untrusted-text-on-the-screen/). Handling text you didn't write safely in a widget.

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

> 🧭 **Work with the [Panaversity AI Method](../docs/panaversity-ai-method.md).** Read Stockroom's ask and the submission checklist first, paste the prompts below as your brief, then improve, check and commit with the [end-of-step prompt](../docs/panaversity-ai-method.md#a-prompt-for-the-end-of-each-step).

Every step is built with **Claude in a thread of your bootcamp's Claude project**, working on your local clone (see [How we work](../README.md#how-we-work-local-first-human-in-the-loop)). Follow the instructions in order and paste each prompt into the thread. Read what Claude proposes before you approve it, because understanding the code is the point. Claude never commits or pushes: you review the changes, then commit and push them in GitHub Desktop. The prompts use Anthropic's `build-mcp-server` and `build-mcp-app` skills (see [Built-in skills](../README.md#built-in-skills)).