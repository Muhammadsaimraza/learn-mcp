import { OrdersTableApp } from "./OrdersTable";
import { SalesChartApp } from "./SalesChart";
import { OrderFormApp } from "./OrderForm";
import { TaskStatusApp } from "./TaskStatus";

// Widget registry - maps MCP tool names to their widget resource URLs
export const WidgetRegistry = {
  list_orders: "ui://orders-table",
  get_sales_summary: "ui://sales-chart",
  create_order: "ui://order-form",
  generate_sales_report: "ui://task-status",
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
  "ui://task-status": {
    component: TaskStatusApp,
    title: "Task Status",
    description: "Task progress and completion widget for MCP Tasks extension. Shows progress bar, input_required confirmation, cancel, and finished report summary.",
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
      } else if (resource === "ui://task-status") {
        TaskStatusApp.render(payload);
      }
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
  });
}