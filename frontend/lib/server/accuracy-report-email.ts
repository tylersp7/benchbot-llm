/**
 * Accuracy Report Email Template
 *
 * Generates HTML emails for forecast accuracy report delivery.
 */

import type {
  AccuracyReportData,
  AccuracyMetric,
} from "@/types/accuracy-report";

interface AccuracyEmailData {
  reportData: AccuracyReportData;
  orgName: string;
  reportUrl: string;
  recipientEmail: string;
}

/**
 * Get trend display properties
 */
function getTrendDisplay(trend: string): {
  arrow: string;
  color: string;
  text: string;
} {
  switch (trend) {
    case "improving":
      return { arrow: "↑", color: "#10B981", text: "Improving" };
    case "declining":
      return { arrow: "↓", color: "#EF4444", text: "Declining" };
    default:
      return { arrow: "→", color: "#6B7280", text: "Stable" };
  }
}

/**
 * Get badge display properties
 */
function getBadgeDisplay(badge: string): {
  color: string;
  bgColor: string;
  text: string;
} {
  switch (badge) {
    case "good":
      return { color: "#065F46", bgColor: "#D1FAE5", text: "Good" };
    case "fair":
      return { color: "#92400E", bgColor: "#FEF3C7", text: "Fair" };
    case "poor":
      return { color: "#991B1B", bgColor: "#FEE2E2", text: "Poor" };
    default:
      return { color: "#374151", bgColor: "#F3F4F6", text: "Unknown" };
  }
}

/**
 * Format metric name for display
 */
function formatMetricName(metric: AccuracyMetric): string {
  return metric.charAt(0).toUpperCase() + metric.slice(1);
}

/**
 * Generate HTML email for accuracy report
 */
export function generateAccuracyReportEmail(data: AccuracyEmailData): string {
  const { reportData, orgName, reportUrl } = data;
  const { summary, metric, period, benchmarks } = reportData;

  const trendDisplay = getTrendDisplay(summary.trend);
  const badgeDisplay = getBadgeDisplay(summary.badge);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Forecast Accuracy Report - ${formatMetricName(metric)}</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; background-color: #f3f4f6; margin: 0; padding: 0;">
  <div style="max-width: 600px; margin: 20px auto; background: white; border-radius: 8px; overflow: hidden; box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);">

    <!-- Header -->
    <div style="background: linear-gradient(135deg, #3B82F6, #2563EB); padding: 24px; text-align: center;">
      <h1 style="color: white; margin: 0; font-size: 24px; font-weight: 600;">Forecast Accuracy Report</h1>
      <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0 0; font-size: 14px;">
        ${orgName} | ${formatMetricName(metric)} | ${period.start} to ${period.end}
      </p>
    </div>

    <!-- Summary Card -->
    <div style="padding: 24px;">
      <div style="background: #F9FAFB; border-radius: 8px; padding: 20px; margin-bottom: 24px;">
        <div style="display: flex; justify-content: space-between; flex-wrap: wrap; gap: 20px;">

          <!-- Current Accuracy -->
          <div style="text-align: center; flex: 1; min-width: 100px;">
            <p style="color: #6B7280; font-size: 12px; margin: 0 0 4px; text-transform: uppercase;">Current Accuracy</p>
            <p style="color: #111827; font-size: 28px; font-weight: 700; margin: 0;">
              ${(100 - summary.currentSmape).toFixed(1)}%
            </p>
            <span style="display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; background: ${badgeDisplay.bgColor}; color: ${badgeDisplay.color};">
              ${badgeDisplay.text}
            </span>
          </div>

          <!-- Trend -->
          <div style="text-align: center; flex: 1; min-width: 100px;">
            <p style="color: #6B7280; font-size: 12px; margin: 0 0 4px; text-transform: uppercase;">Trend</p>
            <p style="color: ${trendDisplay.color}; font-size: 28px; font-weight: 700; margin: 0;">
              ${trendDisplay.arrow}
            </p>
            <p style="color: ${trendDisplay.color}; font-size: 13px; font-weight: 500; margin: 0;">
              ${trendDisplay.text}
            </p>
          </div>

          <!-- Coverage -->
          <div style="text-align: center; flex: 1; min-width: 100px;">
            <p style="color: #6B7280; font-size: 12px; margin: 0 0 4px; text-transform: uppercase;">Interval Coverage</p>
            <p style="color: #111827; font-size: 28px; font-weight: 700; margin: 0;">
              ${summary.avgIntervalCoverage.toFixed(1)}%
            </p>
            <p style="color: #6B7280; font-size: 11px; margin: 0;">
              Target: ${benchmarks.targetCoverage.min}-${benchmarks.targetCoverage.max}%
            </p>
          </div>

        </div>
      </div>

      <!-- Key Insights -->
      <div style="margin-bottom: 24px;">
        <h2 style="color: #111827; font-size: 16px; font-weight: 600; margin: 0 0 12px;">Key Insights</h2>
        <ul style="margin: 0; padding-left: 20px; color: #4B5563;">
          <li style="margin-bottom: 8px;">
            Your forecast accuracy is <strong>${summary.badge}</strong> with an average sMAPE of <strong>${summary.currentSmape.toFixed(1)}%</strong>.
          </li>
          <li style="margin-bottom: 8px;">
            ${
              summary.trend === "improving"
                ? `Accuracy is improving! Your sMAPE has decreased compared to the previous period.`
                : summary.trend === "declining"
                  ? `Accuracy is declining. Consider reviewing your data quality and forecast model parameters.`
                  : `Accuracy is stable, holding steady compared to the previous period.`
            }
          </li>
          <li style="margin-bottom: 8px;">
            Interval coverage is at <strong>${summary.avgIntervalCoverage.toFixed(1)}%</strong>.
            ${
              summary.avgIntervalCoverage >= benchmarks.targetCoverage.min &&
              summary.avgIntervalCoverage <= benchmarks.targetCoverage.max
                ? "This is within the target range."
                : summary.avgIntervalCoverage < benchmarks.targetCoverage.min
                  ? "This is below target - confidence intervals may be too narrow."
                  : "This is above target - confidence intervals may be too wide."
            }
          </li>
          <li style="margin-bottom: 8px;">
            Based on <strong>${summary.sampleCount.toLocaleString()}</strong> forecast samples over the reporting period.
          </li>
        </ul>
      </div>

      <!-- Benchmark Context -->
      <div style="background: #EFF6FF; border-radius: 8px; padding: 16px; margin-bottom: 24px; border-left: 4px solid #3B82F6;">
        <h3 style="color: #1E40AF; font-size: 14px; font-weight: 600; margin: 0 0 8px;">Benchmark Context</h3>
        <p style="color: #1E40AF; font-size: 13px; margin: 0;">
          Industry average sMAPE: <strong>${benchmarks.industryAvgSmape}%</strong> |
          Your target: <strong>&lt;${benchmarks.targetSmape}%</strong>
        </p>
      </div>

      <!-- CTA Button -->
      <div style="text-align: center; margin-bottom: 24px;">
        <a href="${reportUrl}" style="display: inline-block; background: #3B82F6; color: white; padding: 12px 32px; border-radius: 6px; text-decoration: none; font-weight: 600; font-size: 14px;">
          View Full Report
        </a>
      </div>

      <!-- Footer -->
      <div style="border-top: 1px solid #E5E7EB; padding-top: 16px; text-align: center;">
        <p style="color: #9CA3AF; font-size: 12px; margin: 0;">
          This report was generated on ${new Date().toLocaleDateString(
            "en-US",
            {
              month: "long",
              day: "numeric",
              year: "numeric",
            }
          )}.
        </p>
        <p style="color: #9CA3AF; font-size: 11px; margin: 8px 0 0;">
          Powered by FunnelLIFT AI
        </p>
      </div>

    </div>
  </div>
</body>
</html>
`.trim();
}

/**
 * Generate plain text version of the email
 */
export function generateAccuracyReportEmailText(
  data: AccuracyEmailData
): string {
  const { reportData, orgName, reportUrl } = data;
  const { summary, metric, period } = reportData;

  return `
FORECAST ACCURACY REPORT
${orgName} | ${formatMetricName(metric)} | ${period.start} to ${period.end}

SUMMARY
-------
Current Accuracy: ${(100 - summary.currentSmape).toFixed(1)}% (${summary.badge})
Trend: ${summary.trend}
Interval Coverage: ${summary.avgIntervalCoverage.toFixed(1)}%
Total Samples: ${summary.sampleCount.toLocaleString()}

View the full report: ${reportUrl}

---
Generated on ${new Date().toLocaleDateString()}
Powered by FunnelLIFT AI
`.trim();
}

export default generateAccuracyReportEmail;
