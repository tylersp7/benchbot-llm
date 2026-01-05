/**
 * Scheduled Report Email Template
 *
 * Generates branded HTML emails for scheduled report delivery.
 * Supports organization logo and colors from branding settings.
 */

import type { ExportFormat } from "../../types/schedules";

interface OrgBranding {
  logo_url: string | null;
  brand_primary_color: string | null;
  org_name: string;
}

interface ScheduledReportEmailData {
  scheduleName: string;
  format: ExportFormat;
  frequency: "daily" | "weekly" | "monthly";
  reportDate: string;
  recipientEmail: string;
  branding: OrgBranding;
  reportHighlights?: ReportHighlight[];
  dashboardUrl: string;
  unsubscribeUrl: string;
}

interface ReportHighlight {
  label: string;
  value: string;
  change?: {
    value: number;
    direction: "up" | "down" | "neutral";
  };
}

const FORMAT_LABELS: Record<ExportFormat, string> = {
  pdf: "PDF Report",
  xlsx: "Excel Spreadsheet",
  pptx: "PowerPoint Presentation",
  csv: "CSV Data Export",
};

const FORMAT_ICONS: Record<ExportFormat, string> = {
  pdf: "📄",
  xlsx: "📊",
  pptx: "📽️",
  csv: "📋",
};

/**
 * Generate HTML email for scheduled report delivery
 */
export function generateScheduledReportEmail(
  data: ScheduledReportEmailData
): string {
  const {
    scheduleName,
    format,
    frequency,
    reportDate,
    branding,
    reportHighlights = [],
    dashboardUrl,
    unsubscribeUrl,
  } = data;

  const primaryColor = branding.brand_primary_color || "#3b82f6";
  const orgName = branding.org_name || "FunnelLIFT AI";

  // Generate darker shade for hover states
  const darkenColor = (hex: string): string => {
    const num = parseInt(hex.replace("#", ""), 16);
    const amt = 30;
    const R = Math.max(0, (num >> 16) - amt);
    const G = Math.max(0, ((num >> 8) & 0x00ff) - amt);
    const B = Math.max(0, (num & 0x0000ff) - amt);
    return `#${((1 << 24) | (R << 16) | (G << 8) | B).toString(16).slice(1)}`;
  };

  const primaryColorDark = darkenColor(primaryColor);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your ${frequency.charAt(0).toUpperCase() + frequency.slice(1)} Report is Ready</title>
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
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    }
    .header {
      background: linear-gradient(135deg, ${primaryColor} 0%, ${primaryColorDark} 100%);
      color: white;
      padding: 30px 20px;
      text-align: center;
    }
    .logo {
      max-height: 50px;
      max-width: 200px;
      margin-bottom: 15px;
    }
    .header h1 {
      margin: 0 0 5px 0;
      font-size: 22px;
      font-weight: 600;
    }
    .header p {
      margin: 0;
      opacity: 0.9;
      font-size: 14px;
    }
    .content {
      padding: 30px 25px;
    }
    .greeting {
      font-size: 16px;
      color: #374151;
      margin-bottom: 20px;
    }
    .report-card {
      background: #f9fafb;
      border-radius: 10px;
      padding: 20px;
      margin: 20px 0;
      border-left: 4px solid ${primaryColor};
    }
    .report-card h2 {
      margin: 0 0 10px 0;
      font-size: 18px;
      color: #111827;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .report-card p {
      margin: 0;
      color: #6b7280;
      font-size: 14px;
    }
    .report-meta {
      display: flex;
      gap: 20px;
      margin-top: 12px;
      flex-wrap: wrap;
    }
    .meta-item {
      font-size: 12px;
      color: #6b7280;
    }
    .meta-label {
      color: #9ca3af;
    }
    .highlights {
      margin: 25px 0;
    }
    .highlights-title {
      font-size: 14px;
      font-weight: 600;
      color: #374151;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 12px;
    }
    .highlights-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px;
    }
    .highlight-item {
      background: #f9fafb;
      padding: 12px;
      border-radius: 8px;
    }
    .highlight-label {
      font-size: 11px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .highlight-value {
      font-size: 20px;
      font-weight: 700;
      color: #111827;
      margin-top: 2px;
    }
    .highlight-change {
      font-size: 11px;
      margin-top: 2px;
    }
    .highlight-change.up { color: #10b981; }
    .highlight-change.down { color: #ef4444; }
    .highlight-change.neutral { color: #6b7280; }
    .cta-section {
      text-align: center;
      margin: 25px 0;
    }
    .cta-button {
      display: inline-block;
      background: ${primaryColor};
      color: white !important;
      padding: 14px 28px;
      text-decoration: none;
      border-radius: 8px;
      font-weight: 600;
      font-size: 15px;
    }
    .cta-button:hover {
      background: ${primaryColorDark};
    }
    .attachment-note {
      text-align: center;
      font-size: 13px;
      color: #6b7280;
      margin-top: 15px;
    }
    .attachment-note strong {
      color: #374151;
    }
    .footer {
      background: #f9fafb;
      padding: 20px 25px;
      text-align: center;
      font-size: 12px;
      color: #6b7280;
      border-top: 1px solid #e5e7eb;
    }
    .footer a {
      color: ${primaryColor};
      text-decoration: none;
    }
    .footer-links {
      margin: 10px 0;
    }
    .footer-links a {
      margin: 0 8px;
    }
    @media only screen and (max-width: 600px) {
      .container { margin: 10px; border-radius: 8px; }
      .content { padding: 20px 15px; }
      .highlights-grid { grid-template-columns: 1fr; }
      .report-meta { flex-direction: column; gap: 8px; }
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      ${branding.logo_url ? `<img src="${branding.logo_url}" alt="${orgName}" class="logo" />` : ""}
      <h1>${FORMAT_ICONS[format]} Your Report is Ready</h1>
      <p>${reportDate}</p>
    </div>

    <!-- Content -->
    <div class="content">
      <div class="greeting">
        <p>Your scheduled <strong>${scheduleName || frequency + " report"}</strong> has been generated and is attached to this email.</p>
      </div>

      <!-- Report Details Card -->
      <div class="report-card">
        <h2>${FORMAT_ICONS[format]} ${FORMAT_LABELS[format]}</h2>
        <p>Generated from your FunnelLIFT AI dashboard</p>
        <div class="report-meta">
          <div class="meta-item">
            <span class="meta-label">Schedule:</span> ${frequency.charAt(0).toUpperCase() + frequency.slice(1)}
          </div>
          <div class="meta-item">
            <span class="meta-label">Format:</span> ${format.toUpperCase()}
          </div>
        </div>
      </div>

      ${
        reportHighlights.length > 0
          ? `
      <!-- Key Highlights -->
      <div class="highlights">
        <div class="highlights-title">Quick Snapshot</div>
        <div class="highlights-grid">
          ${reportHighlights
            .slice(0, 4)
            .map(
              h => `
            <div class="highlight-item">
              <div class="highlight-label">${h.label}</div>
              <div class="highlight-value">${h.value}</div>
              ${
                h.change
                  ? `
                <div class="highlight-change ${h.change.direction}">
                  ${h.change.direction === "up" ? "↑" : h.change.direction === "down" ? "↓" : "–"}
                  ${Math.abs(h.change.value).toFixed(1)}% vs prev
                </div>
              `
                  : ""
              }
            </div>
          `
            )
            .join("")}
        </div>
      </div>
      `
          : ""
      }

      <!-- CTA -->
      <div class="cta-section">
        <a href="${dashboardUrl}" class="cta-button">View Full Dashboard</a>
        <p class="attachment-note">
          <strong>Report attached below</strong> - open the ${format.toUpperCase()} file to view full details
        </p>
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <p>This report was automatically generated based on your schedule settings.</p>
      <div class="footer-links">
        <a href="${dashboardUrl}/settings/exports">Manage Schedules</a> |
        <a href="${unsubscribeUrl}">Unsubscribe</a>
      </div>
      <p style="margin-top: 15px;">&copy; ${new Date().getFullYear()} ${orgName}. Powered by FunnelLIFT AI.</p>
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text fallback for scheduled report email
 */
export function generateScheduledReportEmailText(
  data: ScheduledReportEmailData
): string {
  const {
    scheduleName,
    format,
    frequency,
    reportDate,
    branding,
    reportHighlights = [],
    dashboardUrl,
  } = data;

  const lines: string[] = [
    `Your ${frequency.charAt(0).toUpperCase() + frequency.slice(1)} Report is Ready`,
    ``,
    `Hi,`,
    ``,
    `Your scheduled "${scheduleName || frequency + " report"}" has been generated and is attached to this email.`,
    ``,
    `Report Details:`,
    `- Format: ${FORMAT_LABELS[format]}`,
    `- Date: ${reportDate}`,
    `- Schedule: ${frequency.charAt(0).toUpperCase() + frequency.slice(1)}`,
    ``,
  ];

  if (reportHighlights.length > 0) {
    lines.push(`Quick Snapshot:`);
    reportHighlights.slice(0, 4).forEach(h => {
      let changeStr = "";
      if (h.change) {
        const arrow =
          h.change.direction === "up"
            ? "+"
            : h.change.direction === "down"
              ? "-"
              : "";
        changeStr = ` (${arrow}${Math.abs(h.change.value).toFixed(1)}%)`;
      }
      lines.push(`- ${h.label}: ${h.value}${changeStr}`);
    });
    lines.push(``);
  }

  lines.push(
    `View your full dashboard: ${dashboardUrl}`,
    ``,
    `---`,
    `This report was automatically generated based on your schedule settings.`,
    `Powered by FunnelLIFT AI for ${branding.org_name || "your organization"}.`
  );

  return lines.join("\n");
}

export type { ScheduledReportEmailData, OrgBranding, ReportHighlight };
