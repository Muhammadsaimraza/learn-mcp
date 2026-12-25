# Step 21 — Stockroom Capstone MCP App

## Deployment Details
- **Worker:** `learn-mcp-step-21-dev`
- **Endpoint:** `https://learn-mcp-step-21-dev.saimraza-mcp.workers.dev/mcp`
- **Stack:** Cloudflare Workers + D1 (`learn_mcp_step_21_auth`) + Hyperdrive + Neon PostgreSQL (`neondb`) + Durable Objects (`USER_STATE`, `ORG_BILLING`) + OAuth
- **MCP Server Name:** `Saimraza-mcp` / `step_21_saimraza_mcp`
# https://youtu.be/gL7e4ClWy-0

## End-to-End Verification

### Claude (Full CRUD Verified)
- **`create_product`**: Added `PEX-ELB-050` (`PEX elbow 1/2 inch`, cost `0.85`, retail `1.50`, stock `8`, min `10`) with human-in-the-loop confirmation flow (`CONFIRM`).
- **`reorder_recommendations`**: Verified threshold `10` flags `PEX-ELB-050` as low stock (`8` in stock, shortfall `2`, estimated cost `1.70`).
- **`list_suppliers`**: Returned existing supplier `Acme Packaging` (`orders@acmepackaging.test`).
- **`create_supplier`**: Created `Apex Plumbing Supply` (`orders@apexplumbing.com`).
- **`create_purchase_order`**: Created draft PO `56853064-dc78-4cea-9bea-63ea0c75f15e` (`12 × PEX-ELB-050` at `0.85`, total `10.20`, status `draft`).
- **`list_purchase_orders`**: Verified after fixing the missing `listPurchaseOrders` import; returned the `10.20` draft PO.

### ChatGPT (OAuth + Read Verification)
- **Verified**: OAuth authorization flow (`/oauth/authorize`, `/oauth/token`) and `reorder_recommendations` (threshold `10`) returned accurate data with a clean UI card for `PEX-ELB-050`.
- **Known Client Quirk**: `list_suppliers` and `list_purchase_orders` execute with `status: "success"` in Cloudflare Worker logs (`1541ms`), though ChatGPT's MCP client intermittently reports execution interruption on those two list calls.

## Fixes Applied
- Fixed missing `listPurchaseOrders` import in `src/createServer.ts`.
- Removed embedded `resource` blocks and `_meta` UI widget links from `list_suppliers` and `list_purchase_orders` in `src/createServer.ts` for broader client compatibility.
- Skipped blocking `billingCheck` warning in `list_suppliers` / `list_purchase_orders` to reduce latency.
- Suppressed benign Hyperdrive/Neon `socket has been closed` console error in `src/db.ts`.

## What We're Building Next: GTM & CRM MCP App (Sell the Work, Not the Software)
Beyond the Stockroom inventory capstone, we are actively working on a **GTM & CRM Model Context Protocol (MCP) app** that runs directly inside AI agents like Claude and Cursor:
- **What it does:** Helps teams define Ideal Customer Profiles (ICPs), enrich and score leads, deduplicate contacts, draft personalized outbound outreach, and sync approved drafts directly into CRMs like HubSpot and Attio.
- **First service to sell:** Automated outbound pipeline prep — turning raw target criteria into enriched, deduplicated, CRM-synced leads with ready-to-send outreach drafts.
- **Who it is for:** B2B SaaS founders, automation agencies, and lean sales teams who want pipeline outcomes without living inside a CRM dashboard.
- **Pricing per result:** Usage-based pricing tied to verified outcomes (e.g., per qualified, deduplicated, CRM-synced lead or per outreach-ready account batch), rather than selling another seat-based SaaS tool.

## Reflection
- **What I learned:** How to build, deploy, and debug a multi-tenant remote MCP server on Cloudflare Workers with Hyperdrive, Neon PostgreSQL, OAuth, and real client testing across both Claude and ChatGPT.
- **What was hard and how I got past it:** ChatGPT repeatedly interrupted `list_suppliers` and `list_purchase_orders` even though Cloudflare Worker logs returned `status: "success"`. By tracing live logs with `wrangler tail`, fixing the missing `listPurchaseOrders` import, removing embedded `resource`/`_meta` blocks, and isolating the client-side behavior, I verified the backend end-to-end.
- **What I will learn next on my own:** Multi-tool chaining, pre-sync CRM deduplication, and two-way syncing with HubSpot/Attio while applying these exact MCP architecture patterns to our GTM & CRM app.

## Evidence Screenshots
- `evidance/claude-01-create-product.png`
- `evidance/claude-02-reorder-recommendations.png`
- `evidance/claude-03-list-suppliers.png`
- `evidance/claude-04-supplier-po-flow.png`
- `evidance/chatgpt-01-reorder-recommendations.png`
