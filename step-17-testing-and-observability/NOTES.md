Live Server URL: https://learn-mcp-step-17.saimraza-mcp.workers.dev/mcp

# Step 17: Testing, Evals and Observability

## Overview
Added automated testing (unit, integration, and cross-tenant isolation tests in the Workers runtime with Vitest), an `evals/` suite with 30 realistic prompts, structured JSON logging and custom tracing spans on Cloudflare (`OBSERVABILITY.md`), and a CI workflow to verify every push.

## Client Eval Verification

| Client  | Prompt                                                                                         | Tool Called          | Result                                                          | Status |
| ------- | ---------------------------------------------------------------------------------------------- | -------------------- | --------------------------------------------------------------- | ------ |
| Claude  | `Anything new in Stockroom? Check our recent business events and summarize what happened.`     | `list_recent_events` | Empty event list (`org_23e793328cbe459c`), no errors            | Passed |
| ChatGPT | `Anything new in Stockroom? Check our recent business events using list_recent_events and summarize what happened.` | `list_recent_events` | `0` events returned (limit `20`), authenticated, no PII exposed | Passed |

*(Note: ChatGPT initially couldn't fetch data for the vague inactive-customers prompt, so the explicit `list_recent_events` check was used to confirm live connectivity and clean response handling.)*

## Screenshots
- `claude.png` — Claude calling `list_recent_events` and summarizing the empty event state
- `chatgpt.png` — ChatGPT calling `list_recent_events` (limit 20) with authenticated company context and clean summary

## Reflection
- **What I learned:** How to pair automated Vitest/CI checks with realistic client evals across Claude and ChatGPT, plus structured logging and tracing in Cloudflare to monitor tool calls.
- **What was hard and how I got past it:** ChatGPT didn't return a usable response on an open-ended inactive-customers prompt; switching to a clear `list_recent_events` prompt confirmed both authentication and response formatting were working cleanly.
- **What I will learn next:** Moving on to Step 18 (Deploying and Testing on claude.ai, Claude Desktop and ChatGPT) for the final end-to-end polish.
