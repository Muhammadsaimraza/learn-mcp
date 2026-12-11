import React from "react";
import { createApp, useTool } from "@modelcontextprotocol/ext-apps";

interface Order {
  orderId: string;
  orderDate: string;
  customerCode: string;
  customerName: string;
  orderTotal: number;
}

interface ListOrdersResult {
  orgId: string;
  filters: any;
  orderCount: number;
  hasMore: boolean;
  nextCursor?: string;
  orders: Order[];
}

// OrdersTable widget component
function OrdersTable() {
  const { data: result } = useTool<ListOrdersResult>("list_orders", {});

  if (!result) {
    return <div className="loading">Loading orders...</div>;
  }

  const formatDate = (dateStr: string) => {
    try {
      return new Date(dateStr).toLocaleDateString();
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="orders-table-container">
      <table className="orders-table">
        <thead>
          <tr>
            <th>Order ID</th>
            <th>Date</th>
            <th>Customer</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {result.orders.map((order) => (
            <tr key={order.orderId}>
              <td>{order.orderId}</td>
              <td>{formatDate(order.orderDate)}</td>
              <td>{order.customerName} ({order.customerCode})</td>
              <td>${order.orderTotal.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="pagination">
        <button disabled={!result.hasMore}>Previous</button>
        <span>Showing {result.orders.length} of {result.orderCount} orders</span>
        <button disabled={!result.hasMore}>Next</button>
      </div>
      <style>{`
        .orders-table-container { font-family: system-ui, -apple-system, sans-serif; }
        .orders-table { width: 100%; border-collapse: collapse; }
        .orders-table th, .orders-table td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        .orders-table th { background-color: #f3f4f6; font-weight: 600; }
        .pagination { display: flex; justify-content: space-between; margin-top: 16px; }
        .pagination button { padding: 8px 12px; border: 1px solid #cbd5e1; background-color: white; border-radius: 4px; cursor: pointer; }
        .pagination button:disabled { opacity: 0.5; cursor: not-allowed; }
        .loading { padding: 16px; text-align: center; color: #64748b; }
      `}</style>
    </div>
  );
}

// Export the widget as an MCP App
export const OrdersTableApp = createApp({
  name: "Orders Table",
  description: "Interactive table showing orders for the authenticated company with pagination and filtering.",
  component: OrdersTable,
});

export default OrdersTableApp;