import { KpiCardApp } from "./KpiCard";
import { DataTableApp } from "./DataTable";
import { SalesChartApp } from "./SalesChart";
import { OrderFormApp } from "./OrderForm";
import { ReportViewerApp } from "./ReportViewer";
import { OrdersTableApp } from "./OrdersTable";
import { PlanUsageWidget } from "./PlanUsageWidget";

// Widget registry - maps MCP tool names to their widget resource URLs
export const WidgetRegistry = {
  list_orders: "ui://orders-table",
  get_sales_summary: "ui://sales-chart",
  get_sales_forecast: "ui://sales-chart",
  get_top_performers: "ui://data-table",
  create_order: "ui://order-form",
  generate_sales_report: "ui://report-viewer",
  open_order_form: "ui://order-form",
  list_domain_events: "ui://events-table",
  get_my_plan: "ui://plan-usage-widget",
};

// Widget metadata - the MCP server uses this to map tools to widgets
export const WidgetMeta = {
  "ui://orders-table": {
    component: OrdersTableApp,
    title: "Orders Table",
    description: "Interactive table showing orders for the authenticated company.",
  },
  "ui://sales-chart": {
    component: SalesChartApp,
    title: "Sales Chart",
    description: "Interactive chart showing sales totals grouped by month, product, or customer.",
  },
  "ui://order-form": {
    component: OrderFormApp,
    title: "Order Form",
    description: "Interactive form to create a new order. Submits via create_order tool through host messaging.",
  },
  "ui://data-table": {
    component: DataTableApp,
    title: "Data Table",
    description: "Sortable/filterable table showing data scoped to the authenticated company.",
  },
  "ui://report-viewer": {
    component: ReportViewerApp,
    title: "Report Viewer",
    description: "Async report widget showing workflow status and formatted executive report view.",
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
      if (resource === "ui://orders-table") {
        OrdersTableApp.render(payload);
      } else if (resource === "ui://sales-chart") {
        SalesChartApp.render(payload);
      } else if (resource === "ui://order-form") {
        // Order form is interactive; initial data is handled internally
      } else if (resource === "ui://data-table") {
        DataTableApp.render(payload);
      } else if (resource === "ui://report-viewer") {
        ReportViewerApp.render(payload);
      }
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
    // This is where we'd initialize each widget
  });
}