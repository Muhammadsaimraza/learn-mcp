import React, { useState, useEffect } from "react";

interface KpiCardProps {
  label: string;
  value: string | number;
  delta?: string;
  period?: string;
  sparklineData?: Array<{ x: string; y: number }>;
  isLoading?: boolean;
}

interface KpiCardState {
  displayedValue: string;
}

/**
 * KPI Card widget - displays a headline metric with optional delta badge
 * and period label. Used by intents: "How did we do last quarter?",
 * "Which products/customers are top performers?", and "Compare revenue across months".
 */
function KpiCard({ label, value, delta, period, sparklineData, isLoading = false }: KpiCardProps) {
  const [state, setState] = useState<KpiCardState>({ displayedValue: String(value) });

  useEffect(() => {
    setState({ displayedValue: String(value) });
  }, [value]);

  const renderDelta = delta ? (
    <span className="delta-badge">
      {delta.startsWith("+") || delta.startsWith("-") ? delta : `+${delta}`}%
    </span>
  ) : null;

  const renderPeriod = period ? (
    <span className="period-label">{period}</span>
  ) : null;

  // Render sparkline if data provided
  const renderSparkline = sparklineData && sparklineData.length > 0 ? (
    <svg className="sparkline" aria-label={`Sparkline for ${label}`}>
      <path
        d={`M0${sparklineData.map((p, i) => {
          const x = (i / Math.max(sparklineData.length - 1, 1)) * 100;
          const y = 50 - (p.y / Math.max(...sparklineData.map(d => d.y)) || 1) * 25;
          return `L${x},${y}`;
        }).join(" ")}Z`}
        fill="none"
        stroke="#059669"
        strokeWidth={2}
        transform="translate(20,25) scale(1,1)"
      />
      <text x="0" y="8" fontSize="8" fill="#64748b">sparkline</text>
    </svg>
  ) : null;

  return (
    <div className="kpi-card" aria-labelledby={`kpi-${label}-title`}>
      <h3 id={`kpi-${label}-title`} className="kpi-label">{label}</h3>
      <div className="kpi-value">{state.displayedValue}</div>
      {renderDelta}
      {renderPeriod}
      {renderSparkline}
    </div>
  );
}

// Export the widget component as an MCP App-recognized export
export const KpiCardApp = KpiCard;

export default KpiCardApp;