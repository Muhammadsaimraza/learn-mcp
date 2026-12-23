import React, { useState, useEffect } from "react";

interface ReportViewerProps {
  status: "queued" | "running" | "completed" | "failed";
  progressPercent?: number;
  progressMessage?: string;
  reportData?: Record<string, unknown>;
  errorMessage?: string;
  showCompletion?: boolean;
}

/**
 * ReportViewer widget - Workflow status tracker & formatted executive report view.
 * Displays queued/running/completed status with progress bar and optional formatted report.
 * Used by intent: "Generate a full executive sales report".
 */
function ReportViewer({ status, progressPercent, progressMessage, reportData, errorMessage, showCompletion = true }: ReportViewerProps) {
  const [isCompleted, setIsCompleted] = useState(false);

  useEffect(() => {
    if (status === "completed" || status === "failed") {
      setIsCompleted(true);
    }
  }, [status]);

  const renderStatusBadge = () => {
    const colors: Record<string, string> = {
      queued: "#8b5cf6",
      running: "#f59e0b",
      completed: "#059669",
      failed: "#dc2626",
    };
    const label: Record<string, string> = {
      queued: "Queued",
      running: "Running",
      completed: "Completed",
      failed: "Failed",
    };
    return (
      <span className="status-badge" style={{ backgroundColor: colors[status] }}>{label[status]}</span>
    );
  };

  if (isCompleted && status === "completed" && showCompletion) {
    if (errorMessage) {
      return (
        <div className="report-viewer-error">
          <h3>Report Generation Failed</h3>
          <p>{errorMessage}</p>
        </div>
      );
    }
    if (reportData) {
      const totalRevenue = reportData.totalRevenue ?? reportData.revenue ?? 0;
      const orderCount = reportData.orderCount ?? 0;
      const topProducts = reportData.topProducts ?? reportData.top_performers ?? [];
      return (
        <div className="report-viewer-completed">
          <h3>Executive Sales Report</h3>
          <div className="report-summary">
            <div className="kpi-summary">
              <div>Total Revenue: ${typeof totalRevenue === "number" ? totalRevenue.toFixed(2) : totalRevenue}</div>
              <div>Orders: {typeof orderCount === "number" ? orderCount.toLocaleString() : orderCount}</div>
            </div>
            {Array.isArray(topProducts) && topProducts.length > 0 && (
              <div className="top-products">
                <h4>Top Performers</h4>
                <ul>
                  {topProducts.slice(0, 5).map((item, i) => (
                    <li key={i}>{String(item.product_sku ?? item.name ?? "Unknown")}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="report-viewer-completed">
        <h3>Report Completed</h3>
        <p>The executive sales report has been generated successfully.</p>
      </div>
    );
  }

  if (status === "running" || status === "queued") {
    return (
      <div className="report-viewer-running">
        <div className="progress-bar">
          <div
            className="progress-fill"
            style={{ width: `${progressPercent || 0}%` }}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-label={`Progress: ${progressPercent || 0}%`}
          />
        </div>
        <p>{progressMessage || `Generating report... (${progressPercent || 0}%)`}</p>
      </div>
    );
  }

  return (
    <div className="report-viewer-initial">
      <h3>Report Not Ready</h3>
      <p>The report is still being generated. Check back later.</p>
    </div>
  );
}

export const ReportViewerApp = ReportViewer;

export default ReportViewerApp;