import React from "react";

interface OrdersTableProps {
  title: string;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, unknown>>;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
  pagination?: { page: number; total: number };
  isLoading?: boolean;
}

/**
 * Escape untrusted text for safe rendering in HTML to prevent XSS.
 * Used for customer names, order notes, product names, etc.
 */
function escapeHtml(text: unknown): string {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * OrdersTable widget component - sortable/filterable table showing orders for the authenticated company.
 * Used by intent: "Show me all orders from Acme Corp for the last 30 days" and "List recent orders with pagination".
 */
function OrdersTable({
  title,
  columns,
  rows,
  sortBy,
  sortDirection,
  pagination,
  isLoading = false,
}: OrdersTableProps) {
  const [sortColumn, setSortColumn] = useState<string | undefined>(sortBy);
  const [direction, setDirection] = useState<"asc" | "desc" | undefined>(sortDirection);

  // Sort the rows based on current state
  const sortedRows = [...rows].sort((a, b) => {
    if (!sortColumn) return 0;
    const av = String(a[sortColumn] ?? "");
    const bv = String(b[sortColumn] ?? "");
    const cmp = av.localeCompare(bv);
    return direction === "desc" ? -cmp : cmp;
  });

  const renderColumnHeader = (col: { key: string; label: string }) => {
    const isSorted = sortColumn === col.key;
    return (
      <th
        key={col.key}
        onClick={() => {
          if (sortColumn === col.key) {
            setDirection(direction === "asc" ? "desc" : "asc");
          } else {
            setSortColumn(col.key);
            setDirection("asc");
          }
        }}
        className={`sort-header ${isSorted ? direction === "asc" ? "asc" : "desc" : ""}`}
      >
        {col.label}
        {isSorted && (direction === "asc" ? " ▲" : " ▼")}
      </th>
    );
  };

  if (isLoading) {
    return (
      <div className="data-table-container">
        <h3 className="table-title">{title}</h3>
        <div className="loading">Loading {title}...</div>
      </div>
    );
  }

  return (
    <div className="data-table-container">
      <h3 className="table-title">{title}</h3>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map(renderColumnHeader)}
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {columns.map((col) => (
                <td key={col.key}>{escapeHtml(row[col.key])}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {pagination && (
        <div className="pagination">
          <span>Showing page {pagination.page} of {pagination.total}</span>
        </div>
      )}
      <style>{`
        .data-table-container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
        .table-title { margin-bottom: 12px; color: #1e293b; font-weight: 600; }
        .data-table { width: 100%; border-collapse: collapse; }
        .data-table th { background-color: #f3f4f6; font-weight: 600; text-align: left; padding: 8px 12px; border-bottom: 1px solid #e2e8f0; cursor: pointer; user-select: none; }
        .data-table th:hover { background-color: #e2e8f0; }
        .data-table td { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .data-table tr:nth-child(even) { background-color: #f8fafc; }
        .pagination { display: flex; justify-content: space-between; margin-top: 16px; font-size: 14px; color: #64748b; }
        .loading { padding: 16px; color: #64748b; font-style: italic; }
        .empty-state { padding: 24px; text-align: center; color: #64748b; background-color: #f8fafc; border-radius: 6px; border: 1px dashed #cbd5e1; }
      `}</style>
    </div>
  );
}

// Export the widget component as an MCP App-recognized export
// The App class wrapping happens on the server side via registerAppResource
export const OrdersTableApp = OrdersTable;

// Auto-dispatch handler for widget data messages from host
if (typeof window !== "undefined") {
  window.addEventListener("message", (event) => {
    if (event.data?.type === "mcp:widget:data" && event.data.resource === "ui://orders-table") {
      OrdersTableApp.render(event.data.payload);
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
    // This is where we'd initialize each widget
  });
}

export default OrdersTableApp;