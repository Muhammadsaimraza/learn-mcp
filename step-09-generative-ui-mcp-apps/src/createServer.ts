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
  ListMyCompaniesSchema,
  GetCompanySettingsSchema,
  UpdateCompanySettingsSchema,
  InviteMemberSchema,
  RemoveMemberSchema
} from "./companyTools.js";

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
    name: "learn-mcp-step-09",
    version: "1.0.0",
  });

  // ============================================================
  // MCP Apps UI Resources
  // Register self-contained HTML/JS bundles as ui:// resources
  // ============================================================

  // OrdersTable widget - linked to list_orders
  server.registerResource(
    "ui://orders-table",
    {
      title: "Orders Table",
      description: "Interactive table showing orders for the authenticated company.",
      mimeType: "text/html",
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
    // Widget renders when host sends data via postMessage
    window.addEventListener('message', (event) => {
      if (event.data?.type === 'mcp:widget:data' && event.data.resource === 'ui://orders-table') {
        renderOrdersTable(event.data.payload);
      }
    });
  </script>
</body>
</html>`;
      return { contents: [{ uri: "ui://orders-table", mimeType: "text/html", text: html }] };
    }
  );

  // SalesChart widget - linked to get_sales_summary
  server.registerResource(
    "ui://sales-chart",
    {
      title: "Sales Chart",
      description: "Interactive chart showing sales totals grouped by month, product, or customer.",
      mimeType: "text/html",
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
    window.addEventListener('message', (event) => {
      if (event.data?.type === 'mcp:widget:data' && event.data.resource === 'ui://sales-chart') {
        renderSalesChart(event.data.payload);
      }
    });
  </script>
</body>
</html>`;
      return { contents: [{ uri: "ui://sales-chart", mimeType: "text/html", text: html }] };
    }
  );

  // OrderForm widget - linked to create_order
  server.registerResource(
    "ui://order-form",
    {
      title: "Order Form",
      description: "Interactive form to create a new order.",
      mimeType: "text/html",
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
      return { contents: [{ uri: "ui://order-form", mimeType: "text/html", text: html }] };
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
      ui: "ui://orders-table",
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
      ui: "ui://sales-chart",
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
      ui: "ui://order-form",
    },
    async (input) => {
      const result = await createOrder(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
          // Structured content for the widget
          {
            type: "resource",
            resource: {
              uri: "ui://order-form",
              mimeType: "application/json",
              text: JSON.stringify(result),
            },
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

  // ---------- write: remove_member (admin only) ----------
  server.registerTool(
    "remove_member",
    {
      title: "Remove Member",
      description: "Remove a user from the organization. Admin-only.",
      inputSchema: RemoveMemberSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await remove_member(ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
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

  return server;
}