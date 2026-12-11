import React from "react";
import { createApp, useTool } from "@modelcontextprotocol/ext-apps";

interface SalesDataPoint {
  month: string;
  totalRevenue: number;
  orderCount: number;
}

interface GetSalesSummaryResult {
  orgId: string;
  groupBy: string;
  rows: SalesDataPoint[];
}

// SalesChart widget component
function SalesChart() {
  const { data: result } = useTool<GetSalesSummaryResult>("get_sales_summary", {});

  if (!result) {
    return <div className="loading">Loading sales chart...</div>;
  }

  const groupBy = result.groupBy;
  const chartLabels = result.rows.map((r: any) => {
    if (groupBy === "month") return r.month || "N/A";
    if (groupBy === "product") return r.product_name || r.product_sku || "N/A";
    if (groupBy === "customer") return r.customer_name || r.customer_code || "N/A";
    return "N/A";
  });

  const chartValues = result.rows.map((r: any) => {
    if (groupBy === "month") return r.total_revenue ? Number(r.total_revenue) : 0;
    if (groupBy === "product") return r.total_revenue ? Number(r.total_revenue) : 0;
    if (groupBy === "customer") return r.total_spent ? Number(r.total_spent) : 0;
    return 0;
  });

  const maxValue = Math.max(...chartValues, 1);

  return (
    <div className="sales-chart-container">
      <div className="chart-wrapper">
        <h3 className="chart-title">{groupBy} Sales Summary</h3>
        <div className="bar-chart" role="img" aria-label={`Sales by ${groupBy}`}>
          {chartLabels.map((label: string, i: number) => (
            <div key={i} className="bar-wrapper">
              <div
                className="bar"
                style={{
                  height: `${(chartValues[i] / maxValue) * 100}%`,
                }}
                title={`$${chartValues[i].toFixed(2)}`}
              />
              <span className="bar-label">{label}</span>
              <span className="bar-value">${chartValues[i].toFixed(2)}</span>
            </div>
          ))}
        </div>
      </div>
      <style>{`
        .sales-chart-container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
        .chart-wrapper { padding: 16px; }
        .chart-title { text-align: center; margin-bottom: 12px; color: #334155; }
        .bar-chart { display: flex; align-items: flex-end; justify-content: space-around; height: 200px; gap: 8px; padding: 0 8px; }
        .bar-wrapper { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 60px; }
        .bar { background: #059669; border-radius: 4px 4px 0 0; width: 100%; min-height: 4px; transition: height 0.3s ease; }
        .bar-label { margin-top: 8px; font-size: 11px; color: #475569; text-align: center; max-width: 80px; word-wrap: break-word; }
        .bar-value { font-size: 11px; color: #059669; font-weight: 600; margin-top: 4px; }
        .loading { padding: 16px; text-align: center; color: #64748b; }
      `}</style>
    </div>
  );
}

// Export the widget as an MCP App
export const SalesChartApp = createApp({
  name: "Sales Chart",
  description: "Interactive chart showing sales totals grouped by month, product, or customer.",
  component: SalesChart,
});

export default SalesChartApp;