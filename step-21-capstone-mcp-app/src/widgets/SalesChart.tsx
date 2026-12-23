import React from "react";

interface SalesChartProps {
  title: string;
  dataPoints: Array<{ x: string; y: number; label?: string }>;
  isLoading?: boolean;
  errorMessage?: string;
}

/**
 * SalesChart widget component - Interactive bar/trend visualization for monthly revenue and quarter-over-quarter forecast.
 * Used by intents: "How did we do last quarter?" and "Show me monthly sales totals for this year".
 */
function SalesChart({ title, dataPoints, isLoading = false, errorMessage }: SalesChartProps) {
  if (isLoading) {
    return (
      <div className="sales-chart-container">
        <div className="chart-wrapper">
          <h3 className="chart-title">Sales Summary</h3>
          <div className="bar-wrapper">
            <div className="bar" style={{ height: "0%" }} />
            <span className="bar-label">Loading...</span>
          </div>
        </div>
        <style>{`
          .sales-chart-container { font-family: system-ui, -apple-system, sans-serif; padding: 16px; }
          .chart-wrapper { padding: 16px; }
          .chart-title { text-align: center; margin-bottom: 12px; color: #334155; }
          .bar-chart { display: flex; align-items: flex-end; justify-content: space-around; height: 200px; gap: 8px; padding: 0 8px; }
          .bar-wrapper { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 60px; }
          .bar { background: #059669; border-radius: 4px 4px 0 0; width: 100%; min-height: 4px; }
          .bar-label { margin-top: 8px; font-size: 11px; color: #475569; text-align: center; max-width: 80px; word-wrap: break-word; }
          .loading { padding: 16px; text-align: center; color: #64748b; }
        `}</style>
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div className="sales-chart-container">
        <div className="chart-wrapper">
          <h3 className="chart-title">Sales Summary</h3>
          <div className="error">{escapeHtml(errorMessage)}</div>
        </div>
        <style>{`
          .error { color: #dc2626; margin-top: 16px; }
        `}</style>
      </div>
    );
  }

  const sortedData = [...dataPoints].sort((a, b) => (a.x > b.x ? 1 : -1));

  return (
    <div className="sales-chart-container">
      <div className="chart-wrapper">
        <h3 className="chart-title">{title}</h3>
        <div className="bar-chart" role="img" aria-label={`Sales data: ${title}`}>
          {sortedData.map((point, i) => (
            <div key={i} className="bar-wrapper">
              <div
                className="bar"
                style={{ height: `${(point.y / Math.max(...sortedData.map(d => d.y)) || 1) * 100}%` }}
                aria-label={`Bar for ${point.label ?? point.x}: $${point.y.toFixed(2)}`}
              />
              <span className="bar-label">{point.label ?? point.x}</span>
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

// Export the widget component as an MCP App-recognized export
// The App class wrapping happens on the server side via registerAppResource
export const SalesChartApp = SalesChart;

// Auto-dispatch handler for widget data messages from host
if (typeof window !== "undefined") {
  window.addEventListener("message", (event) => {
    if (event.data?.type === "mcp:widget:data" && event.data.resource === "ui://sales-chart") {
      SalesChartApp.render(event.data.payload);
    }
  });

  // Initialize all widgets when the page loads
  document.addEventListener("DOMContentLoaded", () => {
    // The MCP host will inject the widget data through messages
    // This is where we'd initialize each widget
  });
}

export default SalesChartApp;

function escapeHtml(text: unknown): string {
  if (text === null || text === undefined) return "";
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}