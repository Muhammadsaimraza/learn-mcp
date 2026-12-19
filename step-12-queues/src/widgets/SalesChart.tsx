import React from "react";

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
  return (
    <div className="sales-chart-container">
      <div className="chart-wrapper">
        <h3 className="chart-title">Sales Chart</h3>
        <div className="bar-chart" role="img" aria-label="Sales data">
          <div className="bar-wrapper">
            <div className="bar" style={{ height: "0%" }} />
            <span className="bar-label">Loading...</span>
          </div>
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

// Export the widget component as an MCP App-recognized export
export const SalesChartApp = SalesChart;

export default SalesChartApp;