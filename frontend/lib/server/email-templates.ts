import { getPool } from "@/lib/server/db";

/**
 * Email Template Service for Weekly Summary Emails
 * Generates personalized HTML email content based on user tier and data
 * Supports custom branding (logo, colors) from org_settings
 */

export interface BrandingConfig {
  logo_url?: string | null;
  brand_primary_color?: string | null;
  brand_secondary_color?: string | null;
  email_from_name?: string | null;
}

// Default brand colors when none configured
const DEFAULT_PRIMARY_COLOR = "#3b82f6";
const DEFAULT_SECONDARY_COLOR = "#10b981";

/**
 * Darken a hex color by a percentage
 */
function darkenHexColor(hex: string, percent: number): string {
  // Remove # if present
  const cleanHex = hex.replace("#", "");

  // Parse RGB
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);

  // Darken
  const factor = 1 - percent / 100;
  const newR = Math.round(r * factor);
  const newG = Math.round(g * factor);
  const newB = Math.round(b * factor);

  // Convert back to hex
  return `#${newR.toString(16).padStart(2, "0")}${newG.toString(16).padStart(2, "0")}${newB.toString(16).padStart(2, "0")}`;
}

interface WeeklySummaryData {
  orgId: string;
  orgName: string;
  tier: "essentials" | "pro";
  dateRange: {
    start: string;
    end: string;
  };
  keyMetrics: {
    totalSpend: number;
    totalLeads: number;
    costPerLead: number;
    roas: number;
    weekOverWeekChange: {
      spend: number;
      leads: number;
      cpl: number;
    };
  };
  topInsights: string[];
  recommendations: string[];
  forecastSummary?: string;
  platformPerformance?: Array<{
    platform: string;
    status: "excellent" | "good" | "ok" | "needs_attention";
    spend: number;
    leads: number;
  }>;
}

/**
 * Generate HTML email template for weekly summary
 * @param data - Summary data for the email
 * @param branding - Optional custom branding (logo, colors)
 */
export function generateWeeklySummaryEmail(
  data: WeeklySummaryData,
  branding?: BrandingConfig
): string {
  const {
    orgName,
    tier,
    dateRange,
    keyMetrics,
    topInsights,
    recommendations,
    forecastSummary,
    platformPerformance,
  } = data;

  // Apply custom branding or use defaults
  const primaryColor = branding?.brand_primary_color || DEFAULT_PRIMARY_COLOR;
  const secondaryColor =
    branding?.brand_secondary_color || DEFAULT_SECONDARY_COLOR;
  const logoUrl = branding?.logo_url;

  // Generate gradient for header (darken primary by 10%)
  const darkerPrimary = darkenHexColor(primaryColor, 15);

  const statusColors = {
    excellent: secondaryColor,
    good: primaryColor,
    ok: "#f59e0b",
    needs_attention: "#ef4444",
  };

  // Logo HTML if available
  const logoHtml = logoUrl
    ? `<img src="${logoUrl}" alt="${orgName}" style="max-height: 40px; max-width: 150px; margin-bottom: 15px;" />`
    : "";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Weekly Marketing Summary</title>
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
      background: linear-gradient(135deg, ${primaryColor} 0%, ${darkerPrimary} 100%);
      color: white;
      padding: 30px 20px;
      text-align: center;
    }
    .header h1 {
      margin: 0 0 10px 0;
      font-size: 24px;
    }
    .header p {
      margin: 0;
      opacity: 0.9;
      font-size: 14px;
    }
    .content {
      padding: 30px 20px;
    }
    .metric-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 15px;
      margin: 20px 0;
    }
    .metric-card {
      background: #f9fafb;
      padding: 15px;
      border-radius: 8px;
      border-left: 4px solid ${primaryColor};
    }
    .metric-label {
      font-size: 12px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 5px;
    }
    .metric-value {
      font-size: 24px;
      font-weight: bold;
      color: #111827;
    }
    .metric-change {
      font-size: 12px;
      margin-top: 5px;
    }
    .metric-change.positive {
      color: ${secondaryColor};
    }
    .metric-change.negative {
      color: #ef4444;
    }
    .section {
      margin: 30px 0;
    }
    .section-title {
      font-size: 18px;
      font-weight: bold;
      color: #111827;
      margin-bottom: 15px;
      padding-bottom: 10px;
      border-bottom: 2px solid #e5e7eb;
    }
    .insight-item, .recommendation-item {
      padding: 12px;
      margin-bottom: 10px;
      background: #f9fafb;
      border-radius: 6px;
      border-left: 3px solid ${primaryColor};
    }
    .platform-item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px;
      margin-bottom: 8px;
      background: #f9fafb;
      border-radius: 6px;
    }
    .platform-status {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 50%;
      margin-right: 8px;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white;
      padding: 12px 24px;
      text-decoration: none;
      border-radius: 6px;
      font-weight: 500;
      margin: 20px 0;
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
    @media only screen and (max-width: 600px) {
      .metric-grid {
        grid-template-columns: 1fr;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      ${logoHtml}
      <h1>📊 Your Weekly Marketing Summary</h1>
      <p>${dateRange.start} - ${dateRange.end}</p>
    </div>

    <!-- Content -->
    <div class="content">
      <p>Hi ${orgName} Team,</p>
      <p>Here's your weekly performance snapshot from FunnelLIFT AI:</p>

      <!-- Key Metrics -->
      <div class="section">
        <div class="section-title">📈 Key Metrics</div>
        <div class="metric-grid">
          <div class="metric-card">
            <div class="metric-label">Total Spend</div>
            <div class="metric-value">$${keyMetrics.totalSpend.toLocaleString()}</div>
            <div class="metric-change ${keyMetrics.weekOverWeekChange.spend >= 0 ? "positive" : "negative"}">
              ${keyMetrics.weekOverWeekChange.spend >= 0 ? "↑" : "↓"} ${Math.abs(keyMetrics.weekOverWeekChange.spend).toFixed(1)}% vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Total Leads</div>
            <div class="metric-value">${keyMetrics.totalLeads.toLocaleString()}</div>
            <div class="metric-change ${keyMetrics.weekOverWeekChange.leads >= 0 ? "positive" : "negative"}">
              ${keyMetrics.weekOverWeekChange.leads >= 0 ? "↑" : "↓"} ${Math.abs(keyMetrics.weekOverWeekChange.leads).toFixed(1)}% vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">Cost Per Lead</div>
            <div class="metric-value">$${keyMetrics.costPerLead.toFixed(2)}</div>
            <div class="metric-change ${keyMetrics.weekOverWeekChange.cpl <= 0 ? "positive" : "negative"}">
              ${keyMetrics.weekOverWeekChange.cpl <= 0 ? "↓" : "↑"} ${Math.abs(keyMetrics.weekOverWeekChange.cpl).toFixed(1)}% vs last week
            </div>
          </div>
          <div class="metric-card">
            <div class="metric-label">ROAS</div>
            <div class="metric-value">${keyMetrics.roas.toFixed(2)}x</div>
            <div class="metric-label">Return on Ad Spend</div>
          </div>
        </div>
      </div>

      <!-- Top Insights -->
      <div class="section">
        <div class="section-title">💡 Top Insights</div>
        ${topInsights
          .map(
            insight => `
          <div class="insight-item">${insight}</div>
        `
          )
          .join("")}
      </div>

      <!-- Platform Performance (Pro tier only) -->
      ${
        tier === "pro" && platformPerformance && platformPerformance.length > 0
          ? `
        <div class="section">
          <div class="section-title">🎯 Platform Performance</div>
          ${platformPerformance
            .map(
              platform => `
            <div class="platform-item">
              <div>
                <span class="platform-status" style="background-color: ${statusColors[platform.status]}"></span>
                <strong>${platform.platform}</strong>
              </div>
              <div style="text-align: right;">
                <div style="font-size: 14px; font-weight: 500;">$${platform.spend.toLocaleString()}</div>
                <div style="font-size: 12px; color: #6b7280;">${platform.leads} leads</div>
              </div>
            </div>
          `
            )
            .join("")}
        </div>
      `
          : ""
      }

      <!-- Forecast Summary (Pro tier only) -->
      ${
        tier === "pro" && forecastSummary
          ? `
        <div class="section">
          <div class="section-title">🔮 7-Day Forecast</div>
          <div class="insight-item">${forecastSummary}</div>
        </div>
      `
          : ""
      }

      <!-- Recommendations -->
      <div class="section">
        <div class="section-title">✅ Recommended Actions</div>
        ${recommendations
          .map(
            rec => `
          <div class="recommendation-item">${rec}</div>
        `
          )
          .join("")}
      </div>

      <!-- CTA -->
      <div style="text-align: center;">
        <a href="${process.env.NEXT_PUBLIC_APP_URL || "https://app.funnellift.ai"}/dashboard" class="cta-button">
          View Full Dashboard →
        </a>
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <p>You're receiving this because you subscribed to weekly summaries from FunnelLIFT AI.</p>
      <p>
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/settings/notifications">Manage preferences</a> | 
        <a href="${process.env.NEXT_PUBLIC_APP_URL}/unsubscribe?org=${data.orgId}">Unsubscribe</a>
      </p>
      <p style="margin-top: 15px;">© ${new Date().getFullYear()} FunnelLIFT AI. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Fetch weekly summary data for an organization
 */
export async function fetchWeeklySummaryData(
  orgId: string
): Promise<WeeklySummaryData | null> {
  const pool = getPool();

  try {
    // Calculate date range (last 7 days)
    const endDate = new Date();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - 7);

    const previousStartDate = new Date(startDate);
    previousStartDate.setDate(previousStartDate.getDate() - 7);

    // Fetch organization details
    const { rows: orgRows } = await pool.query(
      `SELECT name as org_name, subscription_tier FROM orgs WHERE org_id = $1`,
      [orgId]
    );

    if (orgRows.length === 0) {
      return null;
    }

    const orgName = orgRows[0].org_name || "Your Team";
    const tier = orgRows[0].subscription_tier || "essentials";

    // Fetch current week metrics
    const { rows: currentMetrics } = await pool.query(
      `SELECT 
         SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as total_spend,
         SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END) as total_leads,
         AVG(CASE WHEN metric_type = 'cost_per_lead' THEN metric_value ELSE NULL END) as avg_cpl,
         AVG(CASE WHEN metric_type = 'roas' THEN metric_value ELSE NULL END) as avg_roas
       FROM normalized_metrics_unified
       WHERE org_id = $1 AND date >= $2 AND date <= $3`,
      [
        orgId,
        startDate.toISOString().split("T")[0],
        endDate.toISOString().split("T")[0],
      ]
    );

    // Fetch previous week metrics for comparison
    const { rows: previousMetrics } = await pool.query(
      `SELECT 
         SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as total_spend,
         SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END) as total_leads,
         AVG(CASE WHEN metric_type = 'cost_per_lead' THEN metric_value ELSE NULL END) as avg_cpl
       FROM normalized_metrics_unified
       WHERE org_id = $1 AND date >= $2 AND date < $3`,
      [
        orgId,
        previousStartDate.toISOString().split("T")[0],
        startDate.toISOString().split("T")[0],
      ]
    );

    const current = currentMetrics[0];
    const previous = previousMetrics[0];

    // Calculate week-over-week changes
    const weekOverWeekChange = {
      spend:
        previous.total_spend > 0
          ? ((current.total_spend - previous.total_spend) /
              previous.total_spend) *
            100
          : 0,
      leads:
        previous.total_leads > 0
          ? ((current.total_leads - previous.total_leads) /
              previous.total_leads) *
            100
          : 0,
      cpl:
        previous.avg_cpl > 0
          ? ((current.avg_cpl - previous.avg_cpl) / previous.avg_cpl) * 100
          : 0,
    };

    // Generate insights based on data
    const topInsights: string[] = [];

    if (weekOverWeekChange.leads > 10) {
      topInsights.push(
        `🎉 Great news! Your leads increased by ${weekOverWeekChange.leads.toFixed(1)}% this week.`
      );
    } else if (weekOverWeekChange.leads < -10) {
      topInsights.push(
        `⚠️ Leads dropped by ${Math.abs(weekOverWeekChange.leads).toFixed(1)}% - time to review your campaigns.`
      );
    }

    if (weekOverWeekChange.cpl < -10) {
      topInsights.push(
        `💰 Your cost per lead improved by ${Math.abs(weekOverWeekChange.cpl).toFixed(1)}% - excellent optimization!`
      );
    }

    if (current.avg_roas > 3.0) {
      topInsights.push(
        `🚀 Your ROAS of ${current.avg_roas.toFixed(2)}x is excellent - keep up the great work!`
      );
    }

    if (topInsights.length === 0) {
      topInsights.push(
        `📊 Your performance is stable. Review the recommendations below for optimization opportunities.`
      );
    }

    // Generate recommendations
    const recommendations: string[] = [];

    if (current.avg_cpl > 100) {
      recommendations.push(
        `Consider A/B testing new ad copy to improve your cost per lead.`
      );
    }

    if (current.avg_roas < 2.0) {
      recommendations.push(
        `Review your targeting to improve ROI - aim for ROAS above 2.0x.`
      );
    }

    recommendations.push(
      `Schedule a weekly review to stay on top of trends and opportunities.`
    );

    return {
      orgId,
      orgName,
      tier,
      dateRange: {
        start: startDate.toISOString().split("T")[0] || "",
        end: endDate.toISOString().split("T")[0] || "",
      },
      keyMetrics: {
        totalSpend: parseFloat(current.total_spend) || 0,
        totalLeads: parseInt(current.total_leads) || 0,
        costPerLead: parseFloat(current.avg_cpl) || 0,
        roas: parseFloat(current.avg_roas) || 0,
        weekOverWeekChange,
      },
      topInsights,
      recommendations,
      ...(tier === "pro"
        ? {
            forecastSummary: `Based on current trends, we forecast ${Math.round(current.total_leads * 1.05)} leads next week.`,
          }
        : {}),
    };
  } catch (error) {
    console.error("Error fetching weekly summary data:", error);
    return null;
  }
}

/**
 * Fetch branding settings for an organization
 */
export async function fetchOrgBranding(
  orgId: string
): Promise<BrandingConfig | null> {
  const pool = getPool();

  try {
    const { rows } = await pool.query(
      `SELECT logo_url, brand_primary_color, brand_secondary_color, email_from_name
       FROM org_settings WHERE org_id = $1`,
      [orgId]
    );

    if (rows.length === 0) {
      return null;
    }

    return {
      logo_url: rows[0].logo_url,
      brand_primary_color: rows[0].brand_primary_color,
      brand_secondary_color: rows[0].brand_secondary_color,
      email_from_name: rows[0].email_from_name,
    };
  } catch (error) {
    console.error("Error fetching org branding:", error);
    return null;
  }
}
