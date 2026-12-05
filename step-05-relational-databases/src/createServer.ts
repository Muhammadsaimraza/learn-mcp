import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  BUSINESS_QUESTIONS,
  COMPARE_QUESTIONS,
  compareDesigns,
  getSchemaDescription,
  runBusinessQuestion,
} from "./salesQueries.js";

export interface ServerAuthContext {
  userId?: string;
  orgId: string;
  scopes?: string[];
}

export interface CreateServerOptions {
  databaseUrl: string;
  auth: ServerAuthContext;
}

export function createServer(options: CreateServerOptions): McpServer {
  const { databaseUrl, auth } = options;

  if (!auth?.orgId || auth.orgId.trim().length === 0) {
    throw new Error("Missing authenticated orgId in MCP context.");
  }

  const orgId = auth.orgId.trim();
  const server = new McpServer({
    name: "learn-mcp-step-05-relational-db",
    version: "1.0.0",
  });

  server.registerTool(
    "describe_schema",
    {
      title: "Describe 3NF Sales Schema",
      description:
        "Read-only tool describing the 3NF PostgreSQL sales schema, composite org_id keys/foreign keys, constraints, and intentional order_items.unit_price copy.",
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
      },
    },
    async () => {
      const schema = getSchemaDescription();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ orgId, ...schema }, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    "answer_business_question",
    {
      title: "Answer Business Question",
      description:
        "Read-only tool running one of 10 approved parameterized SQL analytics queries scoped strictly to the caller's authenticated org_id.",
      inputSchema: {
        question: z.enum(BUSINESS_QUESTIONS),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ question }) => {
      const result = await runBusinessQuestion(databaseUrl, orgId, question);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    "compare_designs",
    {
      title: "Compare 3NF vs Flat Staging Design",
      description:
        "Read-only tool comparing normalized 3NF query output against staging.flat_sales and highlighting update and 1NF anomalies.",
      inputSchema: {
        question: z.enum(COMPARE_QUESTIONS).default("monthly_revenue"),
      },
      annotations: {
        readOnlyHint: true,
      },
    },
    async ({ question }) => {
      const comparison = await compareDesigns(databaseUrl, orgId, question);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(comparison, null, 2),
          },
        ],
      };
    },
  );

  return server;
}

export const createSalesMcpServer = createServer;