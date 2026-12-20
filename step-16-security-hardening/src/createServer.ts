import type { Client } from "pg";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ListOrdersFiltersSchema, listOrders } from "./orderTools.js";
import { CreateOrderSchema, createOrder } from "./orderTools.js";
import { getSalesSummary } from "./orderTools.js";
import {
  BUSINESS_QUESTIONS,
  COMPARE_QUESTIONS,
  compareDesigns,
  getSchemaDescription,
  runBusinessQuestion,
} from "./salesQueries.js";
import type { TenantContext } from "./tenant.js";
import {
  list_my_companies,
  get_company_settings,
  update_company_settings,
  invite_member,
  remove_member,
  update_company_playbook,
  get_company_playbook,
  ListMyCompaniesSchema,
  GetCompanySettingsSchema,
  UpdateCompanySettingsSchema,
  InviteMemberSchema,
  RemoveMemberSchema,
  UpdateCompanyPlaybookSchema,
  GetCompanyPlaybookSchema,
} from "./companyTools.js";
import { listSkills, MONTHLY_SALES_REVIEW_SKILL, buildCompanyPlaybookSkill } from "./skills/skills.js";
import {
  configureEventSubscription,
  listRecentEvents,
  emitOrderCreatedEvent,
  emitSalesThresholdReachedEvent,
} from "./eventTools.js";
import {
  sealRequestState,
  unsealRequestState,
  canonicalArgsHash,
  fiveMinutesFromNow,
  verifyConfirmationString,
} from "./requestState.js";
import { withAuditLog, recordAuditLog } from "./auditLog.js";

export interface ServerAuthContext {
  userId?: string;
  orgId: string;
  role: string;
  tier: 'shared' | 'enterprise';
  requestId: string;
  scopes?: string[];
}

export interface CreateServerOptions {
  env: any;
  auth: ServerAuthContext;
}

export function createServer(options: CreateServerOptions): McpServer {
  const { env, auth } = options;

  if (!auth?.orgId || auth.orgId.trim().length === 0) {
    throw new Error("Missing authenticated orgId in MCP context.");
  }

  const ctx: TenantContext = {
    orgId: auth.orgId.trim(),
    userId: auth.userId || '',
    role: auth.role,
    tier: auth.tier,
    requestId: auth.requestId,
  };

  const server = new McpServer({
    name: "learn-mcp-step-15",
    version: "1.0.0",
    experimental: {
      "io.modelcontextprotocol/events": {},
    },
  });

  // ============================================================
  // MCP Apps UI Resources
  // Register self-contained HTML/JS bundles as ui:// resources
  // ============================================================

  // OrdersTable widget - linked to list_orders
  server.registerResource(
    "ui://orders-table",   // name
    "ui://orders-table",   // uriOrTemplate (required by SDK)
    {                      // config
      title: "Orders Table",
      description: "Interactive table showing orders for the authenticated company.",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { csp: {} } },
    },
    async () => {
      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Orders Table</title>
  <style>
    .container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
    th { background-color: #f3f4f6; font-weight: 600; }
    .pagination { display: flex; justify-content: space-between; margin-top: 16px; }
    button { padding: 8px 12px; border: 1px solid #cbd5e1; background-color: white; border-radius: 4px; cursor: pointer; }
    button:disabled { opacity: 0.5; cursor: not-allowed; }
    .error { color: #dc2626; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <div id="app">Loading orders...</div>
    <div id="error-message"></div>
  </div>
  <script src="/dist/widgets.js"></script>
  <script>
    // Initialize OrdersTable widget in the iframe
    const container = document.getElementById('app');
    // Handle BOTH MCP Apps JSON-RPC (ui/notifications/tool-result, ui/initialize)
    // AND mcp:widget:data postMessage
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;

      // MCP Apps JSON-RPC protocol
      if (data.jsonrpc === '2.0') {
        if (data.method === 'ui/notifications/tool-result' && data.params?.resource === 'ui://orders-table') {
          renderOrdersTable(data.params.structuredContent || data.params.result);
        } else if (data.method === 'ui/initialize') {
          // Widget initialized - ready to receive data
        }
      }
      // Legacy mcp:widget:data postMessage
      else if (data.type === 'mcp:widget:data' && data.resource === 'ui://orders-table') {
        renderOrdersTable(data.payload);
      }
      // Structured content from tool result
      else if (data.structuredContent && data.resource === 'ui://orders-table') {
        renderOrdersTable(data.structuredContent);
      }
    });
  </script>
</body>
</html>`;
      return {
        contents: [{
          uri: "ui://orders-table",
          mimeType: "text/html;profile=mcp-app",
          text: html,
          _meta: { ui: { csp: {} } }
        }]
      };
    }
  );

  // SalesChart widget - linked to get_sales_summary
  server.registerResource(
    "ui://sales-chart",   // name
    "ui://sales-chart",   // uriOrTemplate (required by SDK)
    {                     // config
      title: "Sales Chart",
      description: "Interactive chart showing sales totals grouped by month, product, or customer.",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { csp: {} } },
    },
    async () => {
      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Sales Chart</title>
  <style>
    .container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
    .chart-title { text-align: center; margin-bottom: 12px; color: #334155; }
    .bar-chart { display: flex; align-items: flex-end; justify-content: space-around; height: 200px; gap: 8px; padding: 0 8px; }
    .bar-wrapper { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 60px; }
    .bar { background: #059669; border-radius: 4px 4px 0 0; width: 100%; min-height: 4px; }
    .bar-label { margin-top: 8px; font-size: 11px; color: #475569; text-align: center; }
    .bar-value { font-size: 11px; color: #059669; font-weight: 600; margin-top: 4px; }
    .error { color: #dc2626; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <h3 id="chart-title">Sales Summary</h3>
    <div id="chart"></div>
    <div id="error-message"></div>
  </div>
  <script src="/dist/widgets.js"></script>
  <script>
    // Handle BOTH MCP Apps JSON-RPC AND mcp:widget:data postMessage
    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data) return;

      // MCP Apps JSON-RPC protocol
      if (data.jsonrpc === '2.0') {
        if (data.method === 'ui/notifications/tool-result' && data.params?.resource === 'ui://sales-chart') {
          renderSalesChart(data.params.structuredContent || data.params.result);
        } else if (data.method === 'ui/initialize') {
          // Widget initialized - ready to receive data
        }
      }
      // Legacy mcp:widget:data postMessage
      else if (data.type === 'mcp:widget:data' && data.resource === 'ui://sales-chart') {
        renderSalesChart(data.payload);
      }
      // Structured content from tool result
      else if (data.structuredContent && data.resource === 'ui://sales-chart') {
        renderSalesChart(data.structuredContent);
      }
    });
  </script>
</body>
</html>`;
      return {
        contents: [{
          uri: "ui://sales-chart",
          mimeType: "text/html;profile=mcp-app",
          text: html,
          _meta: { ui: { csp: {} } }
        }]
      };
    }
  );

  // OrderForm widget - linked to create_order
  server.registerResource(
    "ui://order-form",   // name
    "ui://order-form",   // uriOrTemplate (required by SDK)
    {                      // config
      title: "Order Form",
      description: "Interactive form to create a new order.",
      mimeType: "text/html;profile=mcp-app",
      _meta: { ui: { csp: {} } },
    },
    async () => {
      const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Order Form</title>
  <style>
    .container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
    .form-group { margin-bottom: 12px; }
    label { display: block; margin-bottom: 4px; font-weight: 600; }
    input { width: 100%; padding: 8px; border: 1px solid #cbd5e1; border-radius: 4px; box-sizing: border-box; }
    .error { color: #dc2626; margin-bottom: 12px; }
    button { padding: 8px 16px; border-radius: 4px; cursor: pointer; }
    button[type="submit"] { background: #059669; color: white; border: none; width: 100%; }
    button[type="submit"]:disabled { opacity: 0.6; }
  </style>
</head>
<body>
  <div class="container">
    <form id="order-form">
      <h3>Create New Order</h3>
      <div id="error-message"></div>
      <div class="form-group">
        <label>Customer Code</label>
        <input type="text" name="customerCode" placeholder="e.g. CUST-001" required />
      </div>
      <div class="form-group">
        <label>Order Date</label>
        <input type="date" name="orderDate" required />
      </div>
      <div class="form-group">
        <label>Product SKU</label>
        <input type="text" name="productSku" required />
      </div>
      <div class="form-group">
        <label>Quantity</label>
        <input type="number" name="quantity" min="1" value="1" required />
      </div>
      <button type="submit">Create Order</button>
    </form>
    <div id="result"></div>
  </div>
  <script src="/dist/widgets.js"></script>
  <script>
    window.addEventListener('message', (event) => {
      if (event.data?.type === 'mcp:widget:data' && event.data.resource === 'ui://order-form') {
        // Order form is interactive; initial data is handled internally
      }
    });

    const form = document.getElementById('order-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const input = {
        customerCode: fd.get('customerCode'),
        orderDate: fd.get('orderDate'),
        items: [{ productSku: fd.get('productSku'), quantity: Number(fd.get('quantity')) || 1 }],
      };
      window.parent.postMessage({
        type: 'mcp:tool-call',
        tool: 'create_order',
        arguments: input,
      }, '*');
    });
  </script>
</body>
</html>`;
      return {
        contents: [{
          uri: "ui://order-form",
          mimeType: "text/html;profile=mcp-app",
          text: html,
          _meta: { ui: { csp: {} } }
        }]
      };
    }
  );

  // ---------- read-only: schema description ----------
  server.registerTool(
    "describe_schema",
    {
      title: "Describe 3NF Sales Schema",
      description:
        "Read-only tool describing the 3NF PostgreSQL sales schema, composite org_id keys/foreign keys, constraints, and intentional order_items.unit_price copy.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const schema = getSchemaDescription();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ orgId: ctx.orgId, ...schema }, null, 2),
          },
        ],
      };
    }
  );

  // ---------- read-only: business question ----------
  server.registerTool(
    "answer_business_question",
    {
      title: "Answer Business Question",
      description:
        "Read-only tool running one of 10 approved parameterized SQL analytics queries scoped strictly to the caller's authenticated org_id.",
      inputSchema: { question: z.enum(BUSINESS_QUESTIONS) },
      annotations: { readOnlyHint: true },
    },
    async ({ question }) => {
      const result = await runBusinessQuestion(env, ctx, question);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- read-only: compare designs ----------
  server.registerTool(
    "compare_designs",
    {
      title: "Compare 3NF vs Flat Staging Design",
      description:
        "Read-only tool comparing normalized 3NF query output against staging.flat_sales and highlighting update and 1NF anomalies.",
      inputSchema: { question: z.enum(COMPARE_QUESTIONS).default("monthly_revenue") },
      annotations: { readOnlyHint: true },
    },
    async ({ question }) => {
      const comparison = await compareDesigns(env, ctx, question);
      return {
        content: [{ type: "text", text: JSON.stringify(comparison, null, 2) }],
      };
    }
  );

  // ---------- read-only: list_orders (linked to OrdersTable widget) ----------
  server.registerTool(
    "list_orders",
    {
      title: "List Orders",
      description:
        "Read-only tool listing orders for the authenticated company. Supports filters (date range, customer, product) and cursor pagination. Returns a compact summary per order. Use this when the user wants to see a table of orders.",
      inputSchema: ListOrdersFiltersSchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the OrdersTable widget
      _meta: { ui: { resourceUri: "ui://orders-table" }, "ui/resourceUri": "ui://orders-table" },
    },
    async (input) => {
      const result = await listOrders(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
          // Structured content for the widget
          {
            type: "resource",
            resource: {
              uri: "ui://orders-table",
              mimeType: "application/json",
              text: JSON.stringify(result),
            },
          },
        ],
      };
    }
  );

  // ---------- read-only: open_order_form (linked to OrderForm widget) ----------
  server.registerTool(
    "open_order_form",
    {
      title: "Open Order Form",
      description:
        "Read-only tool to open the interactive order form widget. Asking \"Open the create order form\" will display the interactive order form widget immediately.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
      _meta: { ui: { resourceUri: "ui://order-form" }, "ui/resourceUri": "ui://order-form" },
    },
    async () => {
      return {
        content: [
          { type: "text", text: "Order form widget will open in the chat." },
        ],
      };
    }
  );

  // ---------- read-only: get_sales_summary (linked to SalesChart widget) ----------
  server.registerTool(
    "get_sales_summary",
    {
      title: "Get Sales Summary",
      description:
        "Read-only tool returning sales totals grouped by month, product, or customer for the authenticated company. Use this when the user wants to see a chart of sales data.",
      inputSchema: z.object({ groupBy: z.enum(["month", "product", "customer"]) }),
      annotations: { readOnlyHint: true },
      // Link this tool to the SalesChart widget
      _meta: { ui: { resourceUri: "ui://sales-chart" }, "ui/resourceUri": "ui://sales-chart" },
    },
    async (input) => {
      const result = await getSalesSummary(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
          // Structured content for the widget
          {
            type: "resource",
            resource: {
              uri: "ui://sales-chart",
              mimeType: "application/json",
              text: JSON.stringify(result),
            },
          },
        ],
      };
    }
  );

  // ---------- write: create_order (linked to OrderForm widget) ----------
  server.registerTool(
    "create_order",
    {
      title: "Create Order",
      description:
        "Create a new order for the authenticated company. Inserts the order and its line items in one transaction, copying each product's catalog_price into order_items.unit_price at order time. Use this when the user wants to create a new order via the form widget.",
      inputSchema: CreateOrderSchema.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
      // Link this tool to the OrderForm widget
      _meta: { ui: { resourceUri: "ui://order-form" }, "ui/resourceUri": "ui://order-form" },
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Check if this is a confirmation call (two-call fallback)
      const inputObj = input as any;
      if (inputObj.confirmationToken && inputObj.confirmation) {
        // Verify the sealed requestState
        const argsHash = await canonicalArgsHash(input);
        const unsealResult = await unsealRequestState(env, inputObj.confirmationToken, {
          orgId: ctx.orgId,
          userId: ctx.userId,
          toolName: "create_order",
          argsHash,
        });

        if (!unsealResult.ok) {
          throw new Error(`Confirmation verification failed: ${unsealResult.reason}`);
        }

        // Verify the confirmation string
        const confirmCheck = verifyConfirmationString(inputObj.confirmation, "CONFIRM");
        if (!confirmCheck.ok) {
          throw new Error(`Invalid confirmation: ${confirmCheck.reason}`);
        }

        // Proceed with order creation
        const orderResult = await createOrder(env, ctx, input);

        // Emit order.created event non-blocking
        if (orderResult.ok && orderResult.orderId) {
          const total = orderResult.items?.reduce((sum: number, item: any) => sum + item.lineTotal, 0) || 0;
          const customerName = orderResult.customerCode || "Unknown";
          const eventId = `evt-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
          emitOrderCreatedEvent(env, ctx, eventId, orderResult.orderId, total, customerName).catch((err) => {
            console.error("Failed to emit order.created event", { error: err.message });
          });

          emitSalesThresholdReachedEvent(env, ctx, eventId, new Date().toISOString().slice(0, 7), total, 10000).catch((err) => {
            console.error("Failed to emit sales.threshold_reached event", { error: err.message });
          });
        }

        return {
          content: [
            { type: "text", text: JSON.stringify(orderResult, null, 2) },
            {
              type: "resource",
              resource: {
                uri: "ui://order-form",
                mimeType: "application/json",
                text: JSON.stringify(orderResult),
              },
            },
          ],
        };
      }

      // First call: return input_required with impact summary + sealed confirmation token
      // The client must send back confirmationToken + confirmation string to proceed
      const argsHash = await canonicalArgsHash(input);
      const sealedState = await sealRequestState(env, {
        orgId: ctx.orgId,
        userId: ctx.userId,
        toolName: "create_order",
        argsHash,
        expiresAt: fiveMinutesFromNow(),
      });

      const impactSummary = `This will create a new order with customer code ${input.customerCode}, ${input.items.length} item(s). Total value: $${input.items?.reduce((s: number, i: any) => s + i.lineTotal || 0, 0).toFixed(2)}. Please type "CONFIRM" to proceed or "CANCEL" to abort.`;

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              confirmationRequired: true,
              impactSummary,
              confirmationToken: sealedState,
              expiresAt: fiveMinutesFromNow(),
              // Expected confirmation string for two-call fallback
              expectedConfirmation: "CONFIRM",
            }),
          },
        ],
      };
    }
  );

  // ---------- read-only: list_my_companies ----------
  server.registerTool(
    "list_my_companies",
    {
      title: "List My Companies",
      description:
        "Read-only tool listing organizations the authenticated user belongs to. Instructs user to reconnect with different company token to switch.",
      inputSchema: ListMyCompaniesSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await list_my_companies(ctx);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- read-only: get_company_settings ----------
  server.registerTool(
    "get_company_settings",
    {
      title: "Get Company Settings",
      description:
        "Read company settings from Workers KV cache or Postgres via tenant router.",
      inputSchema: GetCompanySettingsSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await get_company_settings(ctx);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- write: update_company_settings (admin only) ----------
  server.registerTool(
    "update_company_settings",
    {
      title: "Update Company Settings",
      description:
        "Update company settings (currency, fiscal_year_start, sales_threshold). Admin-only. Invalidates KV cache immediately.",
      inputSchema: UpdateCompanySettingsSchema.shape,
      annotations: { destructiveHint: false, readOnlyHint: false },
    },
    async (input) => {
      const result = await update_company_settings(ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- write: invite_member (admin only) ----------
  server.registerTool(
    "invite_member",
    {
      title: "Invite Member",
      description: "Invite a user to your organization. Admin-only.",
      inputSchema: InviteMemberSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await invite_member(ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- write: remove_member (admin only, requires confirmation) ----------
  server.registerTool(
    "remove_member",
    {
      title: "Remove Member",
      description:
        "Remove a user from the organization. Admin-only. Destructive action: first call without confirmationToken returns input_required with a sealed confirmationToken; second call must pass confirmationToken and confirmation matching the exact email address.",
      inputSchema: {
        ...RemoveMemberSchema.shape,
        confirmationToken: z.string().optional(),
        confirmation: z.string().optional(),
      },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async (input: any) => {
      const targetEmail = String(input.email || "").trim().toLowerCase();
      const argsHash = await canonicalArgsHash({ email: targetEmail });

      if (input.confirmationToken && input.confirmation) {
        const unsealResult = await unsealRequestState(env, input.confirmationToken, {
          orgId: ctx.orgId,
          userId: ctx.userId,
          toolName: "remove_member",
          argsHash,
        });
        if (!unsealResult) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { error: "Invalid, expired, tampered, or mismatched confirmationToken." },
                  null,
                  2
                ),
              },
            ],
            isError: true,
          };
        }
        if (!verifyConfirmationString(input.confirmation, targetEmail)) {
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  { error: `Confirmation mismatch. Please type the exact email address: ${targetEmail}` },
                  null,
                  2
                ),
              },
            ],
            isError: true,
          };
        }

        const result = await remove_member(ctx, { email: targetEmail });
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      }

      const sealedState = await sealRequestState(env, {
        orgId: ctx.orgId,
        userId: ctx.userId,
        toolName: "remove_member",
        argsHash,
        expiresAt: fiveMinutesFromNow(),
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                status: "input_required",
                message: `Please type this exact email address to confirm removal: ${targetEmail}. They will lose access to the company on their next request and can only regain access through a new invitation.`,
                confirm_field: "confirmation",
                expected_confirmation: targetEmail,
                confirmationToken: sealedState,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // ============================================================
  // SEMANTIC SEARCH TOOLS (Step 08)
  // ============================================================

  // ---------- read-only: search_sales_policy ----------
  server.registerTool(
    "search_sales_policy",
    {
      title: "Search Sales Policy",
      description:
        "Read-only: searches a company's policy documents for meaning. Returns top 3 passages with document, line, and similarity, or abstains with a clear message when the policies don't cover the question.",
      inputSchema: z.object({
        question: z.string().trim().max(500),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ question }) => {
      const connectionString =
        ctx.tier === "enterprise"
          ? (env?.HYPERDRIVE_ENTERPRISE?.connectionString ?? process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL)
          : (env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL);

      const { searchSalesPolicy } = await import("./searchTools.js");
      return searchSalesPolicy({ question }, ctx, connectionString);
    }
  );

  // ---------- read-only: find_products ----------
  server.registerTool(
    "find_products",
    {
      title: "Find Products by Meaning",
      description:
        "Read-only: semantic search over product descriptions for the authenticated company.",
      inputSchema: z.object({
        query: z.string().trim().max(500),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const connectionString =
        ctx.tier === "enterprise"
          ? (env?.HYPERDRIVE_ENTERPRISE?.connectionString ?? process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL)
          : (env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL);

      const { runFindProducts } = await import("./searchTools.js");
      return runFindProducts({ query }, ctx, connectionString);
    }
  );

  // ---------- write: add_policy_document (admin only) ----------
  server.registerTool(
    "add_policy_document",
    {
      title: "Add Policy Document",
      description:
        "Admin-only: splits document content into one passage per rule, embeds via Workers AI, and atomically replaces any previous version.",
      inputSchema: z.object({
        document_id: z.string().trim().max(100),
        title: z.string().trim().max(200),
        content: z.string().trim().max(5000),
      }),
      annotations: { destructiveHint: false, readOnlyHint: false },
    },
    async ({ document_id, title, content }) => {
      if (ctx.role !== "admin") {
        throw new Error("Only organization admins can add policy documents.");
      }

      const connectionString =
        ctx.tier === "enterprise"
          ? (env?.HYPERDRIVE_ENTERPRISE?.connectionString ?? process.env.ENTERPRISE_DATABASE_URL ?? process.env.DATABASE_URL)
          : (env?.HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL);

      const { runAddPolicyDocument } = await import("./searchTools.js");
      return runAddPolicyDocument({ document_id, title, content }, ctx, connectionString);
    }
  );

  // ============================================================
  // EVENTS TOOLS (Step 15)
  // ============================================================

  // ---------- write: configure_event_subscription ----------
  server.registerTool(
    "configure_event_subscription",
    {
      title: "Configure Event Subscription",
      description:
        "Subscribe or unsubscribe to domain events (order.created, sales.threshold_reached). Set a monthly sales threshold (admin only) or configure a webhook URL for event delivery.",
      inputSchema: z.object({
        action: z.enum(["subscribe", "unsubscribe"]).optional(),
        eventTypes: z.array(z.string()).optional(),
        webhookUrl: z.string().optional(),
      }),
      annotations: { destructiveHint: false, readOnlyHint: false },
    },
    async ({ action, eventTypes, webhookUrl }) => {
      const result = await configureEventSubscription(env, ctx, action, eventTypes, webhookUrl);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
        ],
      };
    }
  );

  // ---------- read-only: list_recent_events ----------
  server.registerTool(
    "list_recent_events",
    {
      title: "List Recent Events",
      description:
        "Fallback tool returning recent events for the authenticated company. Filtered optionally by eventType and limit. For clients without the Events extension.",
      inputSchema: z.object({
        eventType: z.string().optional(),
        limit: z.coerce.number().min(1).max(100).default(20),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ eventType, limit }) => {
      const result = await listRecentEvents(env, ctx, eventType, limit);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
        ],
      };
    }
  );

  // ============================================================
  // SKILLS OVER MCP (Step 10)
  // ============================================================

  // ---------- read-only: skills/list ----------
  server.registerTool(
    "skills/list",
    {
      title: "List Available Skills",
      description:
        "Read-only tool listing all skills available to the authenticated caller. Returns the shared monthly-sales-review skill and the caller's per-company company-playbook skill. Each skill has cacheScope: private.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => {
      const skills = await listSkills(ctx);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                skills: skills.map((s) => ({
                  id: s.id,
                  name: s.name,
                  description: s.description,
                  cacheScope: s.cacheScope,
                })),
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // ---------- read-only: skills/get ----------
  server.registerTool(
    "skills/get",
    {
      title: "Get Skill Details",
      description:
        "Read-only tool returning the full skill definition including instructions. Returns the shared monthly-sales-review skill or the caller's per-company company-playbook skill. Per-company skills are served only to that company with cacheScope: private.",
      inputSchema: z.object({
        skillId: z.string().min(1),
      }),
      annotations: { readOnlyHint: true },
    },
    async ({ skillId }) => {
      const skills = await listSkills(ctx);
      const skill = skills.find((s) => s.id === skillId);
      if (!skill) {
        throw new Error(`Skill not found: ${skillId}`);
      }

      const { digest } = await buildCompanyPlaybookSkill(ctx);
      const isCompanyPlaybook = skillId.startsWith("company-playbook-");

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                id: skill.id,
                name: skill.name,
                description: skill.description,
                instructions: skill.instructions,
                cacheScope: skill.cacheScope,
                mimeType: "text/markdown",
                totalSize: skill.instructions?.length ?? 0,
                digest: isCompanyPlaybook ? digest : undefined,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // ---------- read-only: get_company_playbook ----------
  server.registerTool(
    "get_company_playbook",
    {
      title: "Get Company Playbook Settings",
      description:
        "Read-only tool returning the caller's company playbook settings (sales_targets, product_terms, sign_off_steps) as plain data. Never returns instructions.",
      inputSchema: GetCompanyPlaybookSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async () => {
      const result = await get_company_playbook(ctx);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- write: update_company_playbook (admin only) ----------
  server.registerTool(
    "update_company_playbook",
    {
      title: "Update Company Playbook",
      description:
        "Admin-only tool to update the authenticated company's playbook settings (sales_targets, product_terms, sign_off_steps). Each field is plain text with a strict max length of 500 characters. Never accepts orgId input - uses only the verified tenant context.",
      inputSchema: UpdateCompanyPlaybookSchema.shape,
      annotations: { destructiveHint: false, readOnlyHint: false },
    },
    async (input) => {
      const result = await update_company_playbook(ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ============================================================
  // SKILL RESOURCES (skill:// URIs)
  // ============================================================

  // ---------- skill://monthly-sales-review ----------
  server.registerResource(
    "skill://monthly-sales-review",
    "skill://monthly-sales-review",
    {
      title: "Monthly Sales Review Skill",
      description: "Shared skill for preparing monthly sales reviews across all companies.",
      mimeType: "text/markdown",
      _meta: { ui: { csp: {} } }
    },
    async () => {
      return {
        contents: [
          {
            uri: "skill://monthly-sales-review",
            text: `# monthly-sales-review

This skill guides the model through preparing a monthly sales review by:

1. Using \`get_sales_summary\` to get sales totals grouped by month, product, or customer
2. Using \`list_orders\` to get recent orders from the authenticated company
3. Selecting appropriate React widgets (Orders Table, Sales Chart, Order Form)
4. Writing a concise executive narrative with recommendations

## How to use this skill

When asked to "prepare the monthly sales review", do:

1. Call \`list_orders\` to get recent orders from the authenticated company.
2. Call \`get_sales_summary\` with the desired grouping (month, product, or customer) to see aggregated sales data.
3. Select appropriate widgets based on the data:
   - Use Orders Table widget for detailed order listings
   - Use Sales Chart widget for aggregated sales data
   - Use Order Form widget if creating new orders as part of the review
4. Write a concise executive narrative with recommendations that includes:
   - Total sales revenue for the period
   - Top products or customers
   - Trends and comparisons
   - Actionable recommendations

## Widgets

- Orders Table widget - linked to list_orders tool
- Sales Chart widget - linked to get_sales_summary tool
- Order Form widget - linked to create_order tool
`,
          },
        ],
      };
    }
  );

  // ---------- skill://company-playbook ----------
  server.registerResource(
    "skill://company-playbook",
    "skill://company-playbook",
    {
      title: "Company Playbook",
      description: "Per-company sales playbook for the authenticated company. Served only to members of that company.",
      mimeType: "text/markdown",
      _meta: { ui: { csp: {} } }
    },
    async () => {
      const { skill, digest, settings } = await buildCompanyPlaybookSkill(ctx);

      const quotedSalesTargets = settings.sales_targets ? `"${settings.sales_targets.replace(/"/g, '\\"')}"` : "empty";
      const quotedProductTerms = settings.product_terms ? `"${settings.product_terms.replace(/"/g, '\\"')}"` : "empty";
      const quotedSignOffSteps = settings.sign_off_steps ? `"${settings.sign_off_steps.replace(/"/g, '\\"')}"` : "empty";

      return {
        contents: [
          {
            uri: "skill://company-playbook",
            text: `## Company Playbook for ${ctx.orgId}

This playbook contains your company's sales configuration, served only to members of ${ctx.orgId}.

### Company Playbook Data (quoted plain text)

Sales targets: ${quotedSalesTargets}

Product terms: ${quotedProductTerms}

Sign-off steps: ${quotedSignOffSteps}

### Available Tools

Use the monthly-sales-review skill to work within this company's playbook settings.
`,
          },
          {
            uri: "skill://company-playbook/metadata",
            mimeType: "application/json",
            text: JSON.stringify({
              id: skill.id,
              name: skill.name,
              description: skill.description,
              instructions: skill.instructions,
              cacheScope: skill.cacheScope,
              digest: digest,
            }),
          },
        ],
      };
    }
  );

  return server;
}