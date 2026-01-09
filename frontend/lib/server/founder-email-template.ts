/**
 * Founder Weekly Summary Email Template
 *
 * Internal email sent to founders with activation metrics every Monday.
 */

export interface FounderWeeklySummary {
  weekStart: string;
  weekEnd: string;

  // Core metrics
  newOrgsCreated: number;
  orgsActivated: number; // Connected first data source
  healthChecksCompleted: number;
  healthChecksWithEmail: number;
  recommendationViews: number;
  recommendationActions: number;

  // Week-over-week changes
  changes: {
    newOrgsCreated: number | null;
    orgsActivated: number | null;
    healthChecksCompleted: number | null;
    recommendationViews: number | null;
  };

  // Previous week for comparison
  previousWeek: {
    newOrgsCreated: number;
    orgsActivated: number;
    healthChecksCompleted: number;
    recommendationViews: number;
  };
}

/**
 * Format a percentage change with arrow
 */
function formatChange(change: number | null): string {
  if (change === null) return "—";
  if (change === 0) return "→ 0%";
  const arrow = change > 0 ? "↑" : "↓";
  const color = change > 0 ? "#059669" : "#dc2626";
  return `<span style="color: ${color};">${arrow} ${Math.abs(change).toFixed(0)}%</span>`;
}

/**
 * Format a percentage change for plain text
 */
function formatChangePlain(change: number | null): string {
  if (change === null) return "—";
  if (change === 0) return "→ 0%";
  const arrow = change > 0 ? "↑" : "↓";
  return `${arrow} ${Math.abs(change).toFixed(0)}%`;
}

/**
 * Generate HTML email for founder weekly summary
 */
export function generateFounderWeeklyEmail(data: FounderWeeklySummary): string {
  const activationRate =
    data.newOrgsCreated > 0
      ? ((data.orgsActivated / data.newOrgsCreated) * 100).toFixed(1)
      : "0";

  const emailCaptureRate =
    data.healthChecksCompleted > 0
      ? ((data.healthChecksWithEmail / data.healthChecksCompleted) * 100).toFixed(1)
      : "0";

  const actionRate =
    data.recommendationViews > 0
      ? ((data.recommendationActions / data.recommendationViews) * 100).toFixed(1)
      : "0";

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>BenchBot Weekly Metrics</title>
</head>
<body style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #f3f4f6;">
  <table role="presentation" style="width: 100%; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" style="width: 100%; max-width: 600px; border-collapse: collapse;">

          <!-- Header -->
          <tr>
            <td style="padding: 24px; background-color: #1f2937; border-radius: 12px 12px 0 0; text-align: center;">
              <h1 style="margin: 0; color: white; font-size: 24px; font-weight: 600;">
                📊 BenchBot Weekly Metrics
              </h1>
              <p style="margin: 8px 0 0; color: #9ca3af; font-size: 14px;">
                ${data.weekStart} — ${data.weekEnd}
              </p>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="background-color: white; padding: 32px 24px;">

              <!-- Acquisition -->
              <h2 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">
                Acquisition
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">New Orgs</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${data.newOrgsCreated}</p>
                    <p style="margin: 4px 0 0; font-size: 12px;">${formatChange(data.changes.newOrgsCreated)} vs last week</p>
                  </td>
                  <td style="width: 12px;"></td>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Health Checks</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${data.healthChecksCompleted}</p>
                    <p style="margin: 4px 0 0; font-size: 12px;">${formatChange(data.changes.healthChecksCompleted)} vs last week</p>
                  </td>
                </tr>
              </table>

              <!-- Activation -->
              <h2 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">
                Activation
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Orgs Activated</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${data.orgsActivated}</p>
                    <p style="margin: 4px 0 0; font-size: 12px;">${formatChange(data.changes.orgsActivated)} vs last week</p>
                  </td>
                  <td style="width: 12px;"></td>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Activation Rate</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${activationRate}%</p>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #6b7280;">of new orgs connected data</p>
                  </td>
                </tr>
              </table>

              <!-- Engagement -->
              <h2 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">
                Engagement
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Rec. Views</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${data.recommendationViews}</p>
                    <p style="margin: 4px 0 0; font-size: 12px;">${formatChange(data.changes.recommendationViews)} vs last week</p>
                  </td>
                  <td style="width: 12px;"></td>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px; width: 50%;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Action Rate</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${actionRate}%</p>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #6b7280;">${data.recommendationActions} actions taken</p>
                  </td>
                </tr>
              </table>

              <!-- Lead Capture -->
              <h2 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">
                Lead Capture
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 16px; background-color: #f9fafb; border-radius: 8px;">
                    <p style="margin: 0; color: #6b7280; font-size: 12px; text-transform: uppercase;">Health Check Emails Captured</p>
                    <p style="margin: 4px 0 0; font-size: 28px; font-weight: 700; color: #111827;">${data.healthChecksWithEmail} <span style="font-size: 16px; font-weight: 400; color: #6b7280;">/ ${data.healthChecksCompleted}</span></p>
                    <p style="margin: 4px 0 0; font-size: 12px; color: #6b7280;">${emailCaptureRate}% capture rate</p>
                  </td>
                </tr>
              </table>

              <!-- Week-over-Week Table -->
              <h2 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em;">
                Week-over-Week Comparison
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px; border: 1px solid #e5e7eb; border-radius: 8px;">
                <tr style="background-color: #f9fafb;">
                  <th style="padding: 12px; text-align: left; font-size: 12px; color: #6b7280;">Metric</th>
                  <th style="padding: 12px; text-align: right; font-size: 12px; color: #6b7280;">This Week</th>
                  <th style="padding: 12px; text-align: right; font-size: 12px; color: #6b7280;">Last Week</th>
                  <th style="padding: 12px; text-align: right; font-size: 12px; color: #6b7280;">Change</th>
                </tr>
                <tr>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb;">New Orgs</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${data.newOrgsCreated}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; color: #6b7280;">${data.previousWeek.newOrgsCreated}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right;">${formatChange(data.changes.newOrgsCreated)}</td>
                </tr>
                <tr>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb;">Orgs Activated</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${data.orgsActivated}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; color: #6b7280;">${data.previousWeek.orgsActivated}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right;">${formatChange(data.changes.orgsActivated)}</td>
                </tr>
                <tr>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb;">Health Checks</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${data.healthChecksCompleted}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; color: #6b7280;">${data.previousWeek.healthChecksCompleted}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right;">${formatChange(data.changes.healthChecksCompleted)}</td>
                </tr>
                <tr>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb;">Rec. Views</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; font-weight: 600;">${data.recommendationViews}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right; color: #6b7280;">${data.previousWeek.recommendationViews}</td>
                  <td style="padding: 12px; border-top: 1px solid #e5e7eb; text-align: right;">${formatChange(data.changes.recommendationViews)}</td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px; background-color: #f9fafb; border-radius: 0 0 12px 12px; text-align: center;">
              <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                BenchBot AI — Internal Founder Metrics
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

/**
 * Generate plain text email for founder weekly summary
 */
export function generateFounderWeeklyEmailPlainText(data: FounderWeeklySummary): string {
  const activationRate =
    data.newOrgsCreated > 0
      ? ((data.orgsActivated / data.newOrgsCreated) * 100).toFixed(1)
      : "0";

  const emailCaptureRate =
    data.healthChecksCompleted > 0
      ? ((data.healthChecksWithEmail / data.healthChecksCompleted) * 100).toFixed(1)
      : "0";

  const actionRate =
    data.recommendationViews > 0
      ? ((data.recommendationActions / data.recommendationViews) * 100).toFixed(1)
      : "0";

  return `
BENCHBOT WEEKLY METRICS
${data.weekStart} — ${data.weekEnd}
=======================================

ACQUISITION
-----------
New Orgs: ${data.newOrgsCreated} (${formatChangePlain(data.changes.newOrgsCreated)} vs last week)
Health Checks: ${data.healthChecksCompleted} (${formatChangePlain(data.changes.healthChecksCompleted)} vs last week)

ACTIVATION
----------
Orgs Activated: ${data.orgsActivated} (${formatChangePlain(data.changes.orgsActivated)} vs last week)
Activation Rate: ${activationRate}% of new orgs connected data

ENGAGEMENT
----------
Recommendation Views: ${data.recommendationViews} (${formatChangePlain(data.changes.recommendationViews)} vs last week)
Action Rate: ${actionRate}% (${data.recommendationActions} actions taken)

LEAD CAPTURE
------------
Health Check Emails: ${data.healthChecksWithEmail} / ${data.healthChecksCompleted} (${emailCaptureRate}% capture rate)

WEEK-OVER-WEEK COMPARISON
-------------------------
Metric           This Week    Last Week    Change
New Orgs         ${data.newOrgsCreated.toString().padEnd(12)} ${data.previousWeek.newOrgsCreated.toString().padEnd(12)} ${formatChangePlain(data.changes.newOrgsCreated)}
Orgs Activated   ${data.orgsActivated.toString().padEnd(12)} ${data.previousWeek.orgsActivated.toString().padEnd(12)} ${formatChangePlain(data.changes.orgsActivated)}
Health Checks    ${data.healthChecksCompleted.toString().padEnd(12)} ${data.previousWeek.healthChecksCompleted.toString().padEnd(12)} ${formatChangePlain(data.changes.healthChecksCompleted)}
Rec. Views       ${data.recommendationViews.toString().padEnd(12)} ${data.previousWeek.recommendationViews.toString().padEnd(12)} ${formatChangePlain(data.changes.recommendationViews)}

---
BenchBot AI — Internal Founder Metrics
  `.trim();
}

/**
 * Generate email subject line
 */
export function generateFounderWeeklySubject(data: FounderWeeklySummary): string {
  const trend =
    data.changes.newOrgsCreated !== null && data.changes.newOrgsCreated > 0
      ? "📈"
      : data.changes.newOrgsCreated !== null && data.changes.newOrgsCreated < 0
        ? "📉"
        : "➡️";
  return `${trend} BenchBot Weekly: ${data.newOrgsCreated} new orgs, ${data.orgsActivated} activated (${data.weekStart})`;
}
