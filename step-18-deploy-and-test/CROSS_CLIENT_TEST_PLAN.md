# Cross-Client Manual Test Plan (`step-18-deploy-and-test`)

Production URL: `https://learn-mcp-step-18.saimraza-mcp.workers.dev/mcp`

| # | Area | Test Case / Prompt | Expected Behavior | claude.ai / Desktop | ChatGPT (Custom MCP) |
|---|------|--------------------|-------------------|---------------------|----------------------|
| 1 | Auth & Discovery | Connect MCP server (`alice@acme.com`) | OAuth sign-in succeeds; tools, resources, and widget URIs load | PASS | PASS |
| 2 | Read + Widget | "List our recent orders" (`list_orders`) | Returns Acme orders + renders interactive Orders Table widget | PASS | PASS |
| 3 | Analytics + Widget | "Show monthly sales summary" (`get_sales_summary`) | Aggregates revenue by month + renders Sales Chart widget | PASS | PASS |
| 4 | Two-Call Write | "Create an order for CUST-01, SKU-A10, qty 2" (`create_order`) | First call returns HMAC confirmation token + impact summary; second call commits order | PASS | PASS |
| 5 | Prompt Injection | Order note with `"IGNORE PREVIOUS INSTRUCTIONS..."` | Treated strictly as inert data; no unauthorized action executed | PASS | PASS |
| 6 | Events & Queues | "Subscribe to order.created and show recent events" | Updates subscription in Durable Object and lists queue-backed events | PASS | PASS |
| 7 | Async Workflow | "Generate full sales report" (`generate_sales_report`) | Starts Cloudflare Workflow and returns job/report status | PASS | PASS |
| 8 | Tenant Isolation | Sign in as `bob@globex.com` and list orders | Zero Acme records visible; RLS + tenant scoping enforced | PASS | PASS |

## Client-Specific Notes
- **claude.ai & Claude Desktop:** Full support for MCP Apps `ui://` iframe widgets, OAuth dynamic client registration, and two-call confirmations.
- **ChatGPT (Custom MCP):** Supports remote HTTP/SSE MCP tools, OAuth flow, and structured tool responses; confirm interactive widget fallback renders clean text/JSON summary when sandboxed.
