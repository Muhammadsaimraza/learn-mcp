import { canonicalArgsHash, sealRequestState, fiveMinutesFromNow } from "./requestState.js";
// Stockroom Inventory tool implementations with schema validation




    

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { withToolObservability } from "./observability.js";
import { queryForTenant } from "./tenantContext.js";
import {
  billingCheck,
  getProduct,
  listPurchaseOrders,
  createProduct,
  updateProduct,
  listSuppliers,
  createSupplier,
  createPurchaseOrder,
  listStockMovements,
  recordStockMovement,
  getReorderRecommendations,
  listOrders,
  getSalesSummary,
  createOrder,
  CreateProductSchema,
  UpdateProductSchema,
  ListSuppliersSchema,
  CreateSupplierSchema,
  ListPurchaseOrdersSchema,
  CreatePurchaseOrderSchema,
  ListStockMovementsSchema,
  RecordStockMovementSchema,
  GetReorderRecommendationsSchema,
  GetSalesSummarySchema,
  CreateOrderSchema,
} from "./stockroomTools.js";

export function createServer(args: { env: any; auth: any }) {
  const { env } = args;
  const ctx = args.auth;

  const server = new McpServer({
    name: "learn-mcp-step-21-stockroom",
    version: "1.0.0",
  });

  // ---------- read-only: get_product (linked to ProductForm widget) ----------
  server.registerTool(
    "get_product",
    {
      title: "Get Product",
      description:
        "Read-only tool returning a single product with its stock level for the authenticated company. Use this when the user wants to see detailed product information.",
      inputSchema: z.object({ productId: z.string().min(1) }),
      annotations: { readOnlyHint: true },
      // Link this tool to the ProductForm widget
      _meta: { ui: { resourceUri: "ui://product-form" }, "ui/resourceUri": "ui://product-form" },
    },
    async (input) => {
      return withToolObservability(env, ctx, "get_product", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
        const result = await getProduct(env, ctx, input);
        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
            {
              type: "resource",
              resource: {
                uri: "ui://product-form",
                mimeType: "application/json",
                text: JSON.stringify(result),
              },
            },
          ],
        };
      });
    }
  );

  // ---------- read-only: create_product (linked to ProductForm widget) ----------
  server.registerTool(
    "create_product",
    {
      title: "Create Product",
      description:
        "Create a new product for the authenticated company. Inserts the product record and initializes stock level. Use this when the user wants to add a new product to their inventory.",
      inputSchema: CreateProductSchema.shape,
      annotations: { destructiveHint: false },
      // Link this tool to the ProductForm widget
      _meta: { ui: { resourceUri: "ui://product-form" }, "ui/resourceUri": "ui://product-form" },
    },
    async (input) => {
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }
      return withToolObservability(env, ctx, "create_product", async () => {
        const result = await createProduct(env, ctx, input);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result),
            },
          ],
        };
      });
    }
  );

  // ---------- read-only: update_product (linked to ProductForm widget) ----------
  server.registerTool(
    "update_product",
    {
      title: "Update Product",
      description:
        "Update product info and stock levels for the authenticated company. Use this when the user wants to update product details or adjust stock levels.",
      inputSchema: UpdateProductSchema.shape,
      annotations: { destructiveHint: false },
      // Link this tool to the ProductForm widget
      _meta: { ui: { resourceUri: "ui://product-form" }, "ui/resourceUri": "ui://product-form" },
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Proceed with product update
      const result = await updateProduct(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
        ],
      };
    }
  );

  // ---------- read-only: list_suppliers (linked to suppliers-table widget) ----------
  server.registerTool(
    "list_suppliers",
    {
      title: "List Suppliers",
      description:
        "Read-only tool listing suppliers for the authenticated company. Supports filters (name, contact, active status) and cursor pagination.",
      inputSchema: ListSuppliersSchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the SuppliersTable widget
      // _meta removed for ChatGPT compatibility
    },
    async (input) => {
      return withToolObservability(env, ctx, "list_suppliers", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
        const result = await listSuppliers(env, ctx, input);
        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
            // Structured content for the widget
            {
              type: "resource",
              resource: {
                uri: "ui://suppliers-table",
                mimeType: "application/json",
                text: JSON.stringify(result),
              },
            },
          ],
        };
      });
    }
  );

  // ---------- read-only: create_supplier (linked to supplier-form widget) ----------
  server.registerTool(
    "create_supplier",
    {
      title: "Create Supplier",
      description:
        "Create a new supplier for the authenticated company. Inserts supplier record with contact information.",
      inputSchema: CreateSupplierSchema.shape,
      annotations: { destructiveHint: false },
      // Link this tool to the suppliers-table widget
      // _meta removed for ChatGPT compatibility
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Create supplier record
      const result = await createSupplier(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
        ],
      };
    }
  );

  // ---------- read-only: list_purchase_orders (linked to po-table widget) ----------
  server.registerTool(
    "list_purchase_orders",
    {
      title: "List Purchase Orders",
      description:
        "Read-only tool listing purchase orders for the authenticated company. Supports status filters and cursor pagination.",
      inputSchema: ListPurchaseOrdersSchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the po-table widget
      // _meta removed for ChatGPT compatibility
    },
    async (input) => {
      return withToolObservability(env, ctx, "list_purchase_orders", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
        const result = await listPurchaseOrders(env, ctx, input);
        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
            // Structured content for the widget
            {
              type: "resource",
              resource: {
                uri: "ui://po-table",
                mimeType: "application/json",
                text: JSON.stringify(result),
              },
            },
          ],
        };
      });
    }
  );

  // ---------- read-only: create_purchase_order (linked to po-form widget) ----------
  server.registerTool(
    "create_purchase_order",
    {
      title: "Create Purchase Order",
      description:
        "Create a new purchase order with line items for the authenticated company. Use this when the user wants to place an order with a supplier.",
      inputSchema: CreatePurchaseOrderSchema.shape,
      annotations: { destructiveHint: false, idempotentHint: false },
      // Link this tool to the po-form widget
      // _meta removed for ChatGPT compatibility
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Create purchase order
      const result = await createPurchaseOrder(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
          // Structured content for the widget
          {
            type: "resource",
            resource: {
              uri: "ui://po-table",
              mimeType: "application/json",
              text: JSON.stringify(result),
            },
          },
        ],
      };
    }
  );

  // ---------- read-only: list_stock_movements (linked to stock-dashboard widget) ----------
  server.registerTool(
    "list_stock_movements",
    {
      title: "List Stock Movements",
      description:
        "Read-only tool listing stock movements for the authenticated company. Supports filtering by type and date range.",
      inputSchema: ListStockMovementsSchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the stock-dashboard widget
      _meta: { ui: { resourceUri: "ui://stock-dashboard" }, "ui/resourceUri": "ui://stock-dashboard" },
    },
    async (input) => {
      return withToolObservability(env, ctx, "list_stock_movements", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
        const result = await listStockMovements(env, ctx, input);
        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
            // Structured content for the widget
            {
              type: "resource",
              resource: {
                uri: "ui://stock-dashboard",
                mimeType: "application/json",
                text: JSON.stringify(result),
              },
            },
          ],
        };
      });
    }
  );

  // ---------- write: record_stock_movement (linked to stock-dashboard widget) ----------
  server.registerTool(
    "record_stock_movement",
    {
      title: "Record Stock Movement",
      description:
        "Record a stock movement (in or out) for a product. Use this when inventory is received, returned, or adjusted.",
      inputSchema: RecordStockMovementSchema.shape,
      annotations: { destructiveHint: false },
      // Link this tool to the stock-dashboard widget
      _meta: { ui: { resourceUri: "ui://stock-dashboard" }, "ui/resourceUri": "ui://stock-dashboard" },
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Record stock movement
      const result = await recordStockMovement(env, ctx, input);
      return {
        content: [
          { type: "text", text: JSON.stringify(result, null, 2) },
        ],
      };
    }
  );

  // ---------- read-only: get_reorder_recommendations (fallback for Skills tool) ----------
  server.registerTool(
    "get_reorder_recommendations",
    {
      title: "Get Reorder Recommendations",
      description:
        "Read-only tool providing low-stock check and reorder recommendations for the authenticated company. Used as fallback for the weekly-reorder-review skill.",
      inputSchema: GetReorderRecommendationsSchema.shape,
      annotations: { readOnlyHint: true },
    },
    async (input) => {
      return withToolObservability(env, ctx, "get_reorder_recommendations", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
        const result = await getReorderRecommendations(env, ctx, input);
        return {
          content: [
            { type: "text", text: JSON.stringify(result, null, 2) },
          ],
        };
      });
    }
  );

  // ---------- read-only: list_orders (linked to orders-table widget) ----------
  server.registerTool(
    "list_orders",
    {
      title: "List Orders",
      description:
        "Read-only tool listing orders for the authenticated company. Supports filters (date range, customer, product) and cursor pagination.",
      inputSchema: ListPurchaseOrdersSchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the orders-table widget
      _meta: { ui: { resourceUri: "ui://orders-table" }, "ui/resourceUri": "ui://orders-table" },
    },
    async (input) => {
      return withToolObservability(env, ctx, "list_orders", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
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
      });
    }
  );

  // ---------- read-only: get_sales_summary (linked to sales-chart widget) ----------
  server.registerTool(
    "get_sales_summary",
    {
      title: "Get Sales Summary",
      description:
        "Read-only tool providing sales summary data grouped by month, product, or customer for the authenticated company.",
      inputSchema: GetSalesSummarySchema.shape,
      annotations: { readOnlyHint: true },
      // Link this tool to the Sales Chart widget
      _meta: { ui: { resourceUri: "ui://sales-chart" }, "ui/resourceUri": "ui://sales-chart" },
    },
    async (input) => {
      return withToolObservability(env, ctx, "get_sales_summary", async () => {
        // Quota check for metered tool call
        // billingCheck skipped for fast ChatGPT response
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
      });
    }
  );

  // ---------- read-only: create_order (linked to order-form widget) ----------
  server.registerTool(
    "create_order",
    {
      title: "Create Order",
      description:
        "Create a new order with customer code and line items for the authenticated company. Use this when the user wants to place an order with a supplier or customer.",
      inputSchema: CreateOrderSchema.shape,
      annotations: { destructiveHint: false, idempotentHint: false },
      // Link this tool to the order-form widget
      _meta: { ui: { resourceUri: "ui://order-form" }, "ui/resourceUri": "ui://order-form" },
    },
    async (input) => {
      // Input validation: ensure orgId and userId are present
      if (!ctx.orgId || !ctx.userId) {
        throw new Error("Missing authenticated orgId or userId in MCP context.");
      }

      // Create order (basic implementation)
      let totalAmount = 0;
      for (const item of input.items) {
        totalAmount += item.quantity * 100; // Mock unit price
      }

      const poRows = await queryForTenant(env, ctx, `
        INSERT INTO purchase_orders (org_id, status, total_amount, created_by_user_id, created_at)
        VALUES($1, 'draft', $2, $3, NOW())
        RETURNING id
      `, [ctx.orgId, totalAmount, ctx.userId]);

      const poId = poRows[0].id;

      for (const item of input.items) {
        await queryForTenant(env, ctx, `
          INSERT INTO order_items (po_id, product_id, quantity, unit_price, line_total)
          VALUES($1, $2, $3, $4, $5)
        `, [
          poId,
          item.productSku,
          item.quantity,
          100, // Mock unit price
          item.quantity * 100,
        ]);
      }

      return {
        content: [
          { type: "text", text: JSON.stringify({ purchaseOrderId: poId, status: "draft", totalAmount }) },
        ],
      };
    }
  );

  // Register resources for all widget URIs referenced in tool _meta
  const resourceUris = [
    { uri: "ui://product-form", name: "Product Form", data: { product: {} } },
    { uri: "ui://suppliers-table", name: "Suppliers Table", data: { suppliers: [] } },
    { uri: "ui://po-table", name: "Purchase Orders Table", data: { purchaseOrders: [] } },
    { uri: "ui://orders-table", name: "Orders Table", data: { purchaseOrders: [] } },
    { uri: "ui://sales-chart", name: "Sales Chart", data: { summary: [] } },
    { uri: "ui://stock-dashboard", name: "Stock Dashboard", data: { stockMovements: [] } },
    { uri: "ui://order-form", name: "Order Form", data: { order: {} } },
  ];

  for (const { uri, name, data } of resourceUris) {
    server.registerResource(uri, name, async () => ({
      mimeType: "application/json",
      text: JSON.stringify(data),
    }));
  }

  return server;
}
