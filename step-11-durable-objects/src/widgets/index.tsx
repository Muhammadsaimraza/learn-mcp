import { OrdersTableApp } from "./OrdersTable";
import { SalesChartApp } from "./SalesChart";
import { OrderFormApp } from "./OrderForm";

// Widget registry - maps MCP tool names to their widget resource URLs
export const WidgetRegistry = {
  list_orders: "ui://orders-table",
  get_sales_summary: "ui://sales-chart",
  create_order: "ui://order-form",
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
      }
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
    // This is where we'd initialize each widget
  });
}