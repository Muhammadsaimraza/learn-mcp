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
    name: "learn-mcp-step-08",
    version: "1.0.0",
  });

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

  // ---------- read-only: list_orders ----------
  server.registerTool(
    "list_orders",
    {
      title: "List Orders",
      description:
        "Read-only tool listing orders for the authenticated company. Supports filters (date range, customer, product) and cursor pagination. Returns a compact summary per order.",
      inputSchema: ListOrdersFiltersSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await listOrders(env, ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- read-only: get_sales_summary ----------
  server.registerTool(
    "get_sales_summary",
    {
      title: "Get Sales Summary",
      description:
        "Read-only tool returning sales totals grouped by month, product, or customer for the authenticated company.",
      inputSchema: z.object({ groupBy: z.enum(["month", "product", "customer"]) }),
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      const result = await getSalesSummary(env, ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  // ---------- write: create_order ----------
  server.registerTool(
    "create_order",
    {
      title: "Create Order",
      description:
        "Create a new order for the authenticated company. Inserts the order and its line items in one transaction, copying each product's catalog_price into order_items.unit_price at order time.",
      inputSchema: CreateOrderSchema.shape,
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    },
    async (input) => {
      const result = await createOrder(env, ctx, input);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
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
      return searchSalesPolicy({ question }, ctx, connectionString, env);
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
      return runFindProducts({ query }, ctx, connectionString, env);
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
      return runAddPolicyDocument({ document_id, title, content }, ctx, connectionString, env);
    }
  );

  return server;
}