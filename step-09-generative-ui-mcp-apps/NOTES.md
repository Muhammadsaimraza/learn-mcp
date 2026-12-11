# Step 09: Generative UI (MCP Apps)

## Overview
Added interactive UI widgets (`OrdersTable`, `SalesChart`, `OrderForm`) rendered directly inside Claude and ChatGPT chats using the MCP Apps specification (`text/html;profile=mcp-app`).

## Live Deployment
- **Worker URL:** `https://learn-mcp-step-09.saimraza-mcp.workers.dev/mcp`
- **Test Workspace:** `org-demo-stockroom` (24 seeded orders in Neon PostgreSQL)

## Key Implementation Details
1. **UI Resources (`ui://`):**
   - Registered self-contained HTML/JS widgets (`ui://orders-table`, `ui://sales-chart`, `ui://order-form`) with `mimeType: "text/html;profile=mcp-app"` and `_meta.ui.csp`.
2. **Tool-to-UI Linking:**
   - Linked `list_orders`, `get_sales_summary`, `create_order`, and `open_order_form` to their respective `ui://` resources via `_meta: { ui: { resourceUri }, "ui/resourceUri" }`.
   - Added read-only `open_order_form` tool so clients open the interactive order form immediately without prompting for text inputs first.
3. **Host-Widget Communication (`postMessage`):**
   - Widgets handle MCP Apps JSON-RPC notifications (`ui/initialize`, `ui/notifications/tool-result`) to render live tool data and send `tools/call` (`create_order`) back to the host on form submission.
4. **Zod Bundling & Multi-Tenant Auth:**
   - Deduplicated `zod@4.3.6` with top-level namespace import (`_zodInit`) to prevent Cloudflare Workers esbuild `Class2 is not a constructor` runtime errors.
   - Mapped D1 Better Auth membership to `org-demo-stockroom` so RLS-scoped queries return the seeded 24 orders.

## Verification
- All 20 Vitest tests passing (including Step 06 RLS structural verification).
- Verified live widget rendering in Claude (`screenshots/claude.png`) and ChatGPT (`screenshots/chatgpt.png`).
