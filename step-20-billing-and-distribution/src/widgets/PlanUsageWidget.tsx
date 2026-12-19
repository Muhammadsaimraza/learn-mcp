import React from "react";

export interface PlanUsageData {
  plan: "Free" | "Pro" | "Team";
  tier: "free" | "pro" | "team";
  status: "active" | "canceled" | "past_due";
  usage: {
    callsUsed: number;
    limit: number;
    remaining: number;
  };
  upgradeLink?: string;
  note?: string;
}

/**
 * PlanUsageWidget - displays current plan, usage bar, remaining calls,
 * and external upgrade link. NO checkout form inside the widget.
 */
export const PlanUsageWidget = {
  render(data: PlanUsageData) {
    const container = document.getElementById("plan-usage-widget");
    if (!container) return;

    const { plan, tier, status, usage, upgradeLink, note } = data;
    const percentage = usage.limit > 0 ? Math.min(100, (usage.callsUsed / usage.limit) * 100) : 0;

    // Determine plan color
    const planColors: Record<string, { bg: string; text: string; border: string }> = {
      Free: { bg: "#f3f4f6", text: "#374151", border: "#d1d5db" },
      Pro: { bg: "#dbeafe", text: "#1e40af", border: "#93c5fd" },
      Team: { bg: "#fef3c7", text: "#b45309", border: "#fcd34d" },
    };
    const colors = planColors[plan] || planColors.Free;

    container.innerHTML = `
      <div style="font-family: system-ui, -apple-system, sans-serif; padding: 16px; max-width: 400px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
          <h3 style="margin: 0; font-size: 1.1rem; font-weight: 600; color: #111827;">Your Plan</h3>
          <span style="
            display: inline-block;
            padding: 4px 12px;
            border-radius: 9999px;
            font-size: 0.75rem;
            font-weight: 600;
            background: ${colors.bg};
            color: ${colors.text};
            border: 1px solid ${colors.border};
          ">${plan}</span>
        </div>

        <div style="margin-bottom: 16px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px; font-size: 0.875rem; color: #374151;">
            <span>Monthly usage</span>
            <span>${usage.callsUsed.toLocaleString()} / ${usage.limit.toLocaleString()} calls</span>
          </div>
          <div style="height: 8px; background: #e5e7eb; border-radius: 9999px; overflow: hidden;">
            <div style="
              height: 100%;
              width: ${percentage}%;
              background: ${colors.text};
              border-radius: 9999px;
              transition: width 0.3s ease;
            "></div>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 4px; font-size: 0.75rem; color: #6b7280;">
            <span>${usage.remaining.toLocaleString()} calls remaining this month</span>
            <span>Billing cycle resets: ${new Date().toISOString().slice(0, 7)}-01</span>
          </div>
        </div>

        ${upgradeLink ? `
          <a href="${upgradeLink}" target="_blank" rel="noopener noreferrer"
             style="
               display: inline-flex;
               align-items: center;
               gap: 8px;
               padding: 12px 20px;
               background: #2563eb;
               color: white;
               text-decoration: none;
               border-radius: 8px;
               font-weight: 600;
               font-size: 0.875rem;
               box-shadow: 0 1px 2px rgba(0,0,0,0.05);
               transition: background 0.2s;
             "
             onmouseover="this.style.background='#1d4ed8'"
             onmouseout="this.style.background='#2563eb'">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex-shrink:0;">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <polyline points="15 3 21 3 21 3" />
              <line x1="10" y1="14" x2="21" y2="3" />
            </svg>
            Upgrade to ${tier === "team" ? "Pro" : tier === "pro" ? "Team" : "Pro"} Plan
          </a>
        ` : `
          <div style="padding: 12px 20px; background: #dcfce7; color: #166534; border-radius: 8px; font-weight: 600; font-size: 0.875rem;">
            ✓ You are on the Team plan - highest tier available
          </div>
        `}

        ${note ? `
          <p style="margin-top: 12px; font-size: 0.75rem; color: #6b7280;">${note}</p>
        ` : ""}
      </div>
    `;
  },
};