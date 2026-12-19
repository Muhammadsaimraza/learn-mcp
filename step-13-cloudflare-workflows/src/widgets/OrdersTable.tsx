import React from "react";

// OrdersTable widget component
function OrdersTable() {
  // In the test environment, we don't have access to useTool.
  // The widget data will be provided by the host via MCP messaging.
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
          <tr>
            <td colspan="4">Orders data will appear here when the widget is rendered in Claude/ChatGPT</td>
          </tr>
        </tbody>
      </table>
      <div className="pagination">
        <button disabled>Previous</button>
        <span>Showing 0 of 0 orders</span>
        <button disabled>Next</button>
      </div>
      <style>{`
        .orders-table-container { font-family: system-ui, -apple-system, sans-serif; }
        .orders-table { width: 100%; border-collapse: collapse; }
        .orders-table th, .orders-table td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
        .orders-table th { background-color: #f3f4f6; font-weight: 600; }
        .pagination { display: flex; justify-content: space-between; margin-top: 16px; }
        .pagination button { padding: 8px 12px; border: 1px solid #cbd5e1; background-color: white; border-radius: 4px; cursor: pointer; }
        .pagination button:disabled { opacity: 0.5; cursor: not-allowed; }
      `}</style>
    </div>
  );
}

// Export the widget component as an MCP App-recognized export
// The App class wrapping happens on the server side via registerAppResource
export const OrdersTableApp = OrdersTable;

export default OrdersTableApp;