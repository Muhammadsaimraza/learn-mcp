import { KpiCardApp } from "./KpiCard";
import { DataTableApp } from "./DataTable";
import { PlanUsageWidget } from "./PlanUsageWidget";
import { ProductFormApp } from "./ProductForm";
import { SupplierFormApp } from "./SupplierForm";
import { PurchaseOrderFormApp } from "./PurchaseOrderForm";
import { StockDashboardApp } from "./StockDashboard";
import { SuppliersTableApp } from "./SuppliersTable";

// Widget registry - maps MCP tool names to their widget resource URLs
export const WidgetRegistry = {
  list_products: "ui://products-table",
  get_product: "ui://product-form",
  create_product: "ui://product-form",
  list_suppliers: "ui://suppliers-table",
  create_supplier: "ui://supplier-form",
  list_purchase_orders: "ui://po-table",
  create_purchase_order: "ui://po-form",
  record_stock_movement: "ui://stock-dashboard",
  get_my_plan: "ui://plan-usage-widget",
};

// Widget metadata - the MCP server uses this to map tools to widgets
export const WidgetMeta = {
  "ui://products-table": {
    component: DataTableApp,
    title: "Products Table",
    description: "Interactive table showing products, stock levels, and low-stock alerts for the authenticated company.",
  },
  "ui://product-form": {
    component: ProductFormApp,
    title: "Product Form",
    description: "Interactive form to create or update a product and its stock level.",
  },
  "ui://suppliers-table": {
    component: SuppliersTableApp,
    title: "Suppliers Table",
    description: "Interactive table of suppliers for the authenticated company.",
  },
  "ui://supplier-form": {
    component: SupplierFormApp,
    title: "Supplier Form",
    description: "Interactive form to create a new supplier.",
  },
  "ui://po-table": {
    component: PurchaseOrderFormApp,
    title: "Purchase Order Table",
    description: "Interactive table of purchase orders for the authenticated company.",
  },
  "ui://po-form": {
    component: PurchaseOrderFormApp,
    title: "Purchase Order Form",
    description: "Interactive form to create a new purchase order with line items.",
  },
  "ui://stock-dashboard": {
    component: StockDashboardApp,
    title: "Stock Dashboard",
    description: "KPI dashboard showing inventory health, pending orders, and stock valuation for the authenticated company.",
  },
  "ui://plan-usage-widget": {
    component: PlanUsageWidget,
    title: "Plan Usage",
    description: "Shows current plan, monthly usage (used/limit), remaining calls, and upgrade link. Opens Stripe Checkout outside the chat.",
  },
};

// Auto-dispatch handler for widget data messages from host
if (typeof window !== "undefined") {
  window.addEventListener("message", (event) => {
    if (event.data?.type === "mcp:widget:data") {
      const { resource, payload } = event.data;
      if (resource === "ui://products-table") {
        DataTableApp.render(payload);
      } else if (resource === "ui://product-form") {
        ProductFormApp.render(payload);
      } else if (resource === "ui://suppliers-table") {
        SuppliersTableApp.render(payload);
      } else if (resource === "ui://supplier-form") {
        // Supplier form is interactive; initial data is handled internally
      } else if (resource === "ui://po-table") {
        PurchaseOrderFormApp.render(payload);
      } else if (resource === "ui://po-form") {
        // Purchase order form is interactive; initial data is handled internally
      } else if (resource === "ui://stock-dashboard") {
        StockDashboardApp.render(payload);
      }
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
    // This is where we'd initialize each widget
  });
}