/**
 * Report Card Email Template Generator
 *
 * Generates HTML emails for weekly report cards with:
 * - Letter grade badge (A-F)
 * - KPI snapshot with changes
 * - "What Changed" bullets
 * - Recommendations (locked for free tier)
 *
 * DESIGN DECISIONS:
 * - Grade badge is the hero element for quick scanning
 * - Free tier sees recommendation titles, paid sees details
 * - Custom branding support (logo, colors)
 * - Mobile-responsive layout
 */

import type { BrandingConfig } from "./email-templates";
import type {
  ReportCardGrade,
  WhatChangedItem,
  Recommendation,
} from "./report-card-grading";

// ============================================================================
// Types
// ============================================================================

export interface ReportCardEmailData {
  orgId: string;
  orgName: string;
  tier: "free" | "essentials" | "pro";
  weekStart: string;
  weekEnd: string;
  reportCard: ReportCardGrade;
}

// ============================================================================
// Constants
// ============================================================================

const GRADE_COLORS = {
  A: "#10b981", // Green
  B: "#3b82f6", // Blue
  C: "#f59e0b", // Amber
  D: "#f97316", // Orange
  F: "#ef4444", // Red
} as const;

const GRADE_MESSAGES = {
  A: "Excellent performance! Keep it up.",
  B: "Good performance with room to grow.",
  C: "Moderate performance. Review recommendations.",
  D: "Below average. Action recommended.",
  F: "Needs attention. See recommendations below.",
} as const;

const DEFAULT_PRIMARY_COLOR = "#3b82f6";
const DEFAULT_SECONDARY_COLOR = "#10b981";

// ============================================================================
// Helper Functions
// ============================================================================

function formatCurrency(value: number | null): string {
  if (value === null) return "N/A";
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function formatNumber(value: number | null): string {
  if (value === null) return "N/A";
  return value.toLocaleString("en-US");
}

function formatPercent(value: number | null): string {
  if (value === null) return "-";
  const pct = value * 100;
  const sign = pct >= 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function formatRoas(value: number | null): string {
  if (value === null) return "N/A";
  return `${value.toFixed(2)}x`;
}

function getChangeClass(value: number | null, invertPositive = false): string {
  if (value === null) return "";
  const isPositive = invertPositive ? value < 0 : value >= 0;
  return isPositive ? "positive" : "negative";
}

function getChangeArrow(value: number | null): string {
  if (value === null) return "";
  return value >= 0 ? "↑" : "↓";
}

function getWhatChangedIcon(type: WhatChangedItem["type"]): string {
  switch (type) {
    case "improvement":
      return "✅";
    case "decline":
      return "⚠️";
    case "neutral":
    default:
      return "ℹ️";
  }
}

function getWhatChangedColor(type: WhatChangedItem["type"]): string {
  switch (type) {
    case "improvement":
      return "#10b981";
    case "decline":
      return "#ef4444";
    case "neutral":
    default:
      return "#6b7280";
  }
}

// ============================================================================
// Template Generation
// ============================================================================

/**
 * Generate the HTML email for a weekly report card.
 */
export function generateReportCardEmail(
  data: ReportCardEmailData,
  branding?: BrandingConfig
): string {
  const { orgName, tier, weekStart, weekEnd, reportCard } = data;
  const { grade, score, metrics, changes, whatChanged, recommendations } =
    reportCard;

  // Apply custom branding or use defaults
  const primaryColor = branding?.brand_primary_color || DEFAULT_PRIMARY_COLOR;
  const secondaryColor =
    branding?.brand_secondary_color || DEFAULT_SECONDARY_COLOR;
  const logoUrl = branding?.logo_url;

  const gradeColor = GRADE_COLORS[grade];
  const gradeMessage = GRADE_MESSAGES[grade];

  const logoHtml = logoUrl
    ? `<img src="${logoUrl}" alt="${orgName}" style="max-height: 40px; max-width: 150px; margin-bottom: 15px;" />`
    : "";

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.funnellift.ai";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Weekly Report Card</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      background-color: #f3f4f6;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 600px;
      margin: 20px auto;
      background: white;
      border-radius: 8px;
      overflow: hidden;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .header {
      background: linear-gradient(135deg, ${primaryColor} 0%, ${darkenColor(primaryColor, 15)} 100%);
      color: white;
      padding: 30px 20px;
      text-align: center;
    }
    .header h1 {
      margin: 0 0 10px 0;
      font-size: 22px;
    }
    .header p {
      margin: 0;
      opacity: 0.9;
      font-size: 14px;
    }
    .grade-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 80px;
      height: 80px;
      border-radius: 50%;
      background: ${gradeColor};
      color: white;
      font-size: 48px;
      font-weight: bold;
      margin: 20px 0 10px 0;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    }
    .grade-score {
      font-size: 14px;
      opacity: 0.9;
      margin-bottom: 5px;
    }
    .grade-message {
      font-size: 16px;
      font-weight: 500;
      margin-top: 10px;
    }
    .content {
      padding: 30px 20px;
    }
    .section {
      margin: 25px 0;
    }
    .section-title {
      font-size: 16px;
      font-weight: bold;
      color: #111827;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid #e5e7eb;
    }
    .metric-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .metric-card {
      background: #f9fafb;
      padding: 12px;
      border-radius: 6px;
      border-left: 3px solid ${primaryColor};
    }
    .metric-label {
      font-size: 11px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 20px;
      font-weight: bold;
      color: #111827;
    }
    .metric-change {
      font-size: 11px;
      margin-top: 4px;
    }
    .metric-change.positive {
      color: ${secondaryColor};
    }
    .metric-change.negative {
      color: #ef4444;
    }
    .what-changed-item {
      display: flex;
      align-items: flex-start;
      padding: 10px 12px;
      margin-bottom: 8px;
      background: #f9fafb;
      border-radius: 6px;
    }
    .what-changed-icon {
      margin-right: 10px;
      font-size: 16px;
    }
    .what-changed-text {
      flex: 1;
      font-size: 14px;
      color: #374151;
    }
    .recommendation-item {
      padding: 12px;
      margin-bottom: 10px;
      background: #f9fafb;
      border-radius: 6px;
      border-left: 3px solid ${primaryColor};
    }
    .recommendation-title {
      font-weight: 600;
      color: #111827;
      margin-bottom: 4px;
    }
    .recommendation-action {
      font-size: 13px;
      color: #4b5563;
      margin-bottom: 4px;
    }
    .recommendation-impact {
      font-size: 12px;
      color: ${secondaryColor};
      font-weight: 500;
    }
    .recommendation-locked {
      font-size: 12px;
      color: #9ca3af;
      font-style: italic;
    }
    .lock-icon {
      margin-right: 4px;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white;
      padding: 12px 24px;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 500;
    }
    .cta-secondary {
      display: inline-block;
      background: white;
      color: ${primaryColor};
      padding: 10px 20px;
      text-decoration: none;
      border-radius: 6px;
      border: 2px solid ${primaryColor};
      font-weight: 500;
      margin-left: 10px;
    }
    .footer {
      background: #f9fafb;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #6b7280;
      border-top: 1px solid #e5e7eb;
    }
    .footer a {
      color: ${primaryColor};
      text-decoration: none;
    }
    .upgrade-banner {
      background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
      padding: 15px;
      border-radius: 8px;
      margin: 20px 0;
      text-align: center;
    }
    .upgrade-banner p {
      margin: 0 0 10px 0;
      color: #92400e;
      font-size: 14px;
    }
    .upgrade-link {
      color: #b45309;
      font-weight: 600;
      text-decoration: underline;
    }
    @media only screen and (max-width: 600px) {
      .metric-grid {
        grid-template-columns: 1fr;
      }
      .cta-secondary {
        display: block;
        margin: 10px 0 0 0;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header with Grade Badge -->
    <div class="header">
      ${logoHtml}
      <h1>📊 Weekly Report Card</h1>
      <p>${weekStart} - ${weekEnd}</p>
      <div class="grade-badge">${grade}</div>
      <div class="grade-score">Score: ${score}/100</div>
      <div class="grade-message">${gradeMessage}</div>
    </div>

    <!-- Content -->
    <div class="content">
      <p>Hi ${orgName} Team,</p>
      <p>Here's your weekly performance grade and analysis:</p>

      <!-- KPI Snapshot -->
      <div class="section">
        <div class="section-title">📈 KPI Snapshot</div>
        <div class="metric-grid">
          <div class="metric-card">
            <div class="metric-label">Total Spend</div>
            <div class="metric-value">${formatCurrency(metrics.totalSpend)}</div>
            <div class="metric-change ${getChangeClass(changes.spendChangePct)}">
              ${getChangeArrow(changes.spendChangePct)} ${formatPercent(changes.spendChangePct)} vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Conversions</div>
            <div class="metric-value">${formatNumber(metrics.totalConversions)}</div>
            <div class="metric-change ${getChangeClass(changes.conversionsChangePct)}">
              ${getChangeArrow(changes.conversionsChangePct)} ${formatPercent(changes.conversionsChangePct)} vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">CPA</div>
            <div class="metric-value">${metrics.avgCpa !== null ? formatCurrency(metrics.avgCpa) : "N/A"}</div>
            <div class="metric-change ${getChangeClass(changes.cpaChangePct, true)}">
              ${getChangeArrow(changes.cpaChangePct)} ${formatPercent(changes.cpaChangePct)} vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">ROAS</div>
            <div class="metric-value">${formatRoas(metrics.avgRoas)}</div>
            <div class="metric-change ${getChangeClass(changes.roasChangePct)}">
              ${getChangeArrow(changes.roasChangePct)} ${formatPercent(changes.roasChangePct)} vs last week
            </div>
          </div>
        </div>
      </div>

      <!-- What Changed -->
      <div class="section">
        <div class="section-title">📝 What Changed</div>
        ${whatChanged
          .map(
            item => `
          <div class="what-changed-item">
            <span class="what-changed-icon">${getWhatChangedIcon(item.type)}</span>
            <span class="what-changed-text" style="color: ${getWhatChangedColor(item.type)}">${item.message}</span>
          </div>
        `
          )
          .join("")}
      </div>

      <!-- Recommendations -->
      <div class="section">
        <div class="section-title">💡 Recommendations</div>
        ${recommendations
          .map(
            rec => `
          <div class="recommendation-item">
            <div class="recommendation-title">${rec.title}</div>
            ${
              rec.locked
                ? `<div class="recommendation-locked"><span class="lock-icon">🔒</span>Upgrade to see full recommendation</div>`
                : `<div class="recommendation-action">${rec.action}</div>
                 <div class="recommendation-impact">Expected impact: ${rec.impact}</div>`
            }
          </div>
        `
          )
          .join("")}
      </div>

      ${
        tier === "free"
          ? `
        <!-- Upgrade Banner -->
        <div class="upgrade-banner">
          <p>🚀 <strong>Unlock full recommendations</strong> and detailed campaign insights</p>
          <a href="${appUrl}/pricing" class="upgrade-link">Upgrade to Pro →</a>
        </div>
      `
          : ""
      }

      <!-- CTA -->
      <div style="text-align: center; margin-top: 25px;">
        <a href="${appUrl}/dashboard" class="cta-button">
          View Full Dashboard →
        </a>
        <a href="${appUrl}/dashboard?view=report-card" class="cta-secondary">
          See Grade History
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <p>This report was generated by <a href="${appUrl}">FunnelLIFT AI</a></p>
      <p>
        <a href="${appUrl}/settings/notifications">Manage email preferences</a> •
        <a href="${appUrl}/unsubscribe?type=weekly_report_card">Unsubscribe</a>
      </p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Darken a hex color by a percentage.
 */
function darkenColor(hex: string, percent: number): string {
  const cleanHex = hex.replace("#", "");
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  const factor = 1 - percent / 100;
  const newR = Math.round(r * factor);
  const newG = Math.round(g * factor);
  const newB = Math.round(b * factor);

  return `#${newR.toString(16).padStart(2, "0")}${newG.toString(16).padStart(2, "0")}${newB.toString(16).padStart(2, "0")}`;
}

/**
 * Generate plain text version of the email for clients that don't support HTML.
 */
export function generateReportCardEmailPlainText(
  data: ReportCardEmailData
): string {
  const { orgName, weekStart, weekEnd, reportCard } = data;
  const { grade, score, metrics, changes, whatChanged, recommendations } =
    reportCard;

  const lines: string[] = [
    `📊 Weekly Report Card - ${weekStart} to ${weekEnd}`,
    "",
    `Hi ${orgName} Team,`,
    "",
    `Your Grade: ${grade} (${score}/100)`,
    GRADE_MESSAGES[grade],
    "",
    "--- KPI Snapshot ---",
    `Total Spend: ${formatCurrency(metrics.totalSpend)} (${formatPercent(changes.spendChangePct)} vs last week)`,
    `Conversions: ${formatNumber(metrics.totalConversions)} (${formatPercent(changes.conversionsChangePct)} vs last week)`,
    `CPA: ${metrics.avgCpa !== null ? formatCurrency(metrics.avgCpa) : "N/A"} (${formatPercent(changes.cpaChangePct)} vs last week)`,
    `ROAS: ${formatRoas(metrics.avgRoas)} (${formatPercent(changes.roasChangePct)} vs last week)`,
    "",
    "--- What Changed ---",
    ...whatChanged.map(item => `• ${item.message}`),
    "",
    "--- Recommendations ---",
    ...recommendations.map(rec =>
      rec.locked
        ? `• ${rec.title} [🔒 Upgrade to unlock]`
        : `• ${rec.title}: ${rec.action} (${rec.impact})`
    ),
    "",
    "View your full dashboard: https://app.funnellift.ai/dashboard",
    "",
    "---",
    "FunnelLIFT AI | Manage preferences: https://app.funnellift.ai/settings/notifications",
  ];

  return lines.join("\n");
}

/**
 * Generate email subject line based on grade.
 */
export function generateReportCardSubject(
  grade: "A" | "B" | "C" | "D" | "F",
  weekStart: string,
  weekEnd: string
): string {
  const emoji =
    grade === "A" || grade === "B" ? "📈" : grade === "C" ? "📊" : "⚠️";
  return `${emoji} Your Week: Grade ${grade} - ${weekStart} to ${weekEnd}`;
}
