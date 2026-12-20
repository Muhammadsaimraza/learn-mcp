Live Server URL: https://learn-mcp-step-18.saimraza-mcp.workers.dev/mcp

# Step 18: Deploying and Testing on claude.ai, Claude Desktop and ChatGPT

## Overview
Deployed the MCP sales server (`learn-mcp-step-18`) to Cloudflare Workers with separate environment configs, CI/CD test gating, rollback readiness, and cross-client verification across Claude and ChatGPT.

## Project Defence Video
- **Link:** [Add your 5-minute project defence recording URL here]

## Cross-Client Verification

| Client  | Prompt                                                                 | Org ID                 | Result                                                                                                                             | Status |
| ------- | ---------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Claude  | `Which company am I connected to, and who is our best customer this year?` | `org_23e793328cbe459c` | Best customer: **BrightPath Health (Austin)** (`5,425`, `4` orders). Top 3: BrightPath Health (`5,425`), Acme Logistics (`5,398`, `8` orders), Summit Foods (`3,000`). | Passed |
| ChatGPT | `Which company am I connected to, and who is our best customer this year?` | `org_23e793328cbe459c` | Verified live MCP connection and company sales summary cleanly | Passed |

## Screenshots
- `claude.png` — Claude connected to `learn-mcp-step-18` returning the authenticated org context and top customer breakdown
- `chatgpt.png` — ChatGPT connected to `learn-mcp-step-18` verifying the cross-client test plan

## Reflection
- **What I learned:** How to prepare an MCP server for real users with isolated Cloudflare environments, CI/CD gating, rollback safety, and cross-client testing across Claude and ChatGPT.
- **What was hard and how I got past it:** Keeping the responses consistent across different MCP clients while verifying tenant isolation; testing the exact same business prompt on both Claude and ChatGPT confirmed the live server behaved reliably end to end.
- **What I will learn next:** Moving on to Step 19 (Generative UI: An Intent-Driven Sales Dashboard) to build richer interactive client experiences.
