Live Server URL: https://learn-mcp-step-19.saimraza-mcp.workers.dev/mcp

# Step 19: Generative UI: An Intent-Driven Sales Dashboard

## Overview
Built and verified the intent-driven Generative UI sales dashboard (`learn-mcp-step-19`) where plain-language requests dynamically select and populate composable charts and tables from live Neon data in both Claude and ChatGPT.

## Cross-Client Evaluation

| Client  | Prompt                                                                                                                    | Result                                                                                                                                      | Status |
| ------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Claude  | `Which cities and which categories bring in the most money? Put both on one screen.`                                      | Rendered both bar charts cleanly (`Austin: 5,425`, `Chicago: 5,398`, `Hardware: 10,980` ~48%)                                               | Passed |
| ChatGPT | `Use our Saimraza-mcp Step 19 connector to show which cities and which categories bring in the most money. Put both on one screen using the sales dashboard tool.` | Rendered full sales dashboard (`Total: 22,917`), both bar charts, detailed breakdown tables, and business insights (`Hardware: 47.9%`)      | Passed |

*(Note: ChatGPT needed an explicit connector/tool prompt on the first turn; once called directly, both clients returned identical figures from the same live database.)*

## Screenshots
- `claude.png` — Claude rendering both `Revenue by city` and `Revenue by category` bar charts on one screen
- `chatgpt.png` — ChatGPT rendering the combined sales dashboard with KPIs, bar charts, breakdown tables, and insights

## Reflection
- **What I learned:** How intent-driven Generative UI lets Claude and ChatGPT compose the right visual layout from plain-language business questions while keeping queries read-only and tenant-scoped.
- **What was hard and how I got past it:** ChatGPT initially failed to connect on an open-ended prompt (`How did we do last quarter?`), and Claude flagged that the forecast tool only covers next quarter; using a direct dashboard prompt confirmed consistent live rendering across both clients.
- **What I will learn next:** Moving on to the final steps and recording the pending **Step 11** and **Step 18** demo/defence videos to complete my submission.
