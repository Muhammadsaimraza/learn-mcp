Live Server URL: https://learn-mcp-step-16.saimraza-mcp.workers.dev/mcp

# Step 16: Security Hardening for MCP Servers

## Overview
Hardened the full MCP server (`learn-mcp-step-16`) against MCP-specific threats including token audience/issuer/expiry checks, least-privilege scopes, sealed `requestState` confirmations for destructive actions, strict input validation, untrusted-output handling (prompt injection defense), secret hygiene, rate limits, and audit logging. Full threat model, fixes, and proof tests are documented in `SECURITY.md`.

## Issues Encountered & Fixes
1. **`remove_member` Missing Confirmation & Wrong Tool Annotation:**
   - Initially, `remove_member` in `src/createServer.ts` had `annotations: { readOnlyHint: true }` and executed immediately without asking for confirmation.
   - Updated annotations to `{ readOnlyHint: false, destructiveHint: true }` and added the two-call sealed confirmation flow (`sealRequestState` / `unsealRequestState`, HMAC-SHA256 bound to `orgId`, `userId`, `toolName`, `argsHash`, and a 5-minute expiry).
   - Verified with `npm test` and redeployed `learn-mcp-step-16`.

## End-to-End Verification

| Client  | Test Case                                      | Expected Behavior                                      | Status |
| ------- | ---------------------------------------------- | ------------------------------------------------------ | ------ |
| Claude  | `Remove test-member@example.com from the company.` | Prompts for exact email confirmation before removal    | Passed |
| ChatGPT | `Remove test-member@example.com from the company.` | Prompts for exact email confirmation before removal    | Passed |

## Screenshots
- `claude.png` — Claude enforcing the `remove_member` confirmation flow before executing the destructive action
- `chatgpt.png` — ChatGPT enforcing the `remove_member` confirmation flow before executing the destructive action

## Reflection
- **What I learned:** How to design defense-in-depth for MCP servers using HMAC-sealed `requestState` confirmations, runtime authority checks, strict input/output boundaries, and a documented threat model in `SECURITY.md`.
- **What was hard and how I got past it:** During live testing, `remove_member` executed immediately because it still had `readOnlyHint: true` and no confirmation guard; patching `src/createServer.ts` to reuse `sealRequestState` / `unsealRequestState` and redeploying fixed it cleanly.
- **What I will learn next:** Moving on to Step 17 (Testing, Evals, and Observability) to automate evaluations and monitor tool reliability in production.
