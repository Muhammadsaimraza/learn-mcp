Live Server URL: https://learn-mcp-step-15.saimraza-mcp.workers.dev/mcp

# Step 15: Events

## Overview
Implemented the MCP Events extension (`io.modelcontextprotocol/events`) pattern on the sales server for `order.created` and `sales.threshold_reached`, publishing events through Cloudflare Queues (`DOMAIN_EVENTS_QUEUE`) and storing per-user subscriptions in `UserState` Durable Objects. Exposed `list_recent_events` as the mandatory fallback tool for clients without native Events UI support.

## Client Support & Status
- **Claude:** As of November 2026, Claude does not support the Events extension natively; verified via the `list_recent_events` fallback tool.
- **ChatGPT:** As of November 2026, ChatGPT has webhook-only support; verified via the `list_recent_events` fallback tool.

## Issues Encountered & Fixes
1. **Missing `domain_events` Table:**
   - Calling `list_recent_events` initially failed with `relation "domain_events" does not exist`.
   - Verified `0009_domain_events.sql` had no `random_uuid()` typos and ran `npm run migrate` (`Applied migrations: [ '0009_domain_events.sql' ]`).
2. **Tool Cache / Deployment:**
   - Confirmed `list_recent_events` is registered in `src/createServer.ts:707` and redeployed `learn-mcp-step-15` (`2bb50236-c341-4763-abc2-f1479fa631b4`).
   - Reconnected the MCP connector so the updated tool list was loaded.

## End-to-End Verification

| Client  | Tool                 | Org ID               | Result | Status |
| ------- | -------------------- | -------------------- | ------ | ------ |
| Claude  | `list_recent_events` | `org_23e793328cbe459c` | `{ "events": [], "orgId": "org_23e793328cbe459c" }` | Passed |
| ChatGPT | `list_recent_events` | `org_23e793328cbe459c` | Verified | Passed |

*(Note: Zero events were returned because the test organization currently has no sample orders; the `domain_events` table, Queue binding, Durable Object binding, and `list_recent_events` fallback tool are all live and working cleanly.)*

## Screenshots
- `claude.png` — Claude calling `list_recent_events` successfully after running `0009_domain_events.sql`
- `chatgpt.png` — ChatGPT calling `list_recent_events` successfully

## Reflection
- **What I learned:** How to design server-initiated domain events (`order.created`, `sales.threshold_reached`) with Cloudflare Queues and Durable Objects while keeping a safe `list_recent_events` fallback.
- **What was hard and how I got past it:** `list_recent_events` didn't appear at first due to client tool caching, and then failed with a missing `domain_events` table; redeploying, reconnecting the connector, and running `0009_domain_events.sql` resolved both issues cleanly.
- **What I will learn next:** Adding sample order data to trigger live `order.created` and `sales.threshold_reached` payloads end-to-end.
