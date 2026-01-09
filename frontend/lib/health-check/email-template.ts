/**
 * Email template for Health Check results
 */

import type { HealthCheckResult } from "@/types/health-check";

interface HealthCheckEmailData {
  result: HealthCheckResult;
  companyName?: string;
}

/**
 * Get grade letter from score
 */
function getGrade(score: number): { letter: string; color: string; bgColor: string } {
  if (score >= 90) return { letter: "A", color: "#059669", bgColor: "#d1fae5" };
  if (score >= 80) return { letter: "B", color: "#2563eb", bgColor: "#dbeafe" };
  if (score >= 70) return { letter: "C", color: "#ca8a04", bgColor: "#fef9c3" };
  if (score >= 60) return { letter: "D", color: "#ea580c", bgColor: "#ffedd5" };
  return { letter: "F", color: "#dc2626", bgColor: "#fee2e2" };
}

/**
 * Format currency
 */
function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Generate HTML email for health check results
 */
export function generateHealthCheckEmail(data: HealthCheckEmailData): string {
  const { result, companyName } = data;
  const grade = getGrade(result.score);

  const insightsHtml = result.insights
    .map(
      insight => `
      <tr>
        <td style="padding: 16px; border-bottom: 1px solid #e5e7eb;">
          <div style="display: flex; align-items: flex-start; gap: 12px;">
            <span style="font-size: 20px;">${
              insight.sentiment === "positive"
                ? "+"
                : insight.sentiment === "negative"
                  ? "!"
                  : "-"
            }</span>
            <div>
              <div style="font-weight: 600; color: #111827; margin-bottom: 4px;">${insight.title}</div>
              <div style="color: #6b7280; font-size: 14px;">${insight.summary}</div>
            </div>
          </div>
        </td>
      </tr>
    `
    )
    .join("");

  const nextStepsHtml = result.nextSteps
    .map(
      (step, index) => `
      <tr>
        <td style="padding: 12px 16px; border-bottom: 1px solid #e5e7eb;">
          <div style="display: flex; align-items: center; gap: 12px;">
            <span style="
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 24px;
              height: 24px;
              border-radius: 50%;
              background-color: ${step.priority === "high" ? "#fee2e2" : step.priority === "medium" ? "#fef3c7" : "#e5e7eb"};
              color: ${step.priority === "high" ? "#dc2626" : step.priority === "medium" ? "#d97706" : "#6b7280"};
              font-size: 12px;
              font-weight: 600;
            ">${index + 1}</span>
            <span style="color: #374151;">${step.action}</span>
          </div>
        </td>
      </tr>
    `
    )
    .join("");

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Ad Spend Health Check Results</title>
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
                BenchBot AI
              </h1>
              <p style="margin: 8px 0 0; color: #9ca3af; font-size: 14px;">
                Your Ad Spend Health Check Results
              </p>
            </td>
          </tr>

          <!-- Main Content -->
          <tr>
            <td style="background-color: white; padding: 32px 24px;">

              ${companyName ? `<p style="margin: 0 0 24px; color: #6b7280;">Hi${companyName ? ` ${companyName}` : ""},</p>` : ""}

              <p style="margin: 0 0 24px; color: #374151; line-height: 1.6;">
                Here are your personalized ad spend health check results based on your ${formatCurrency(result.input.monthlyAdSpend)}/month spend.
              </p>

              <!-- Score Card -->
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 32px;">
                <tr>
                  <td style="padding: 24px; background-color: ${grade.bgColor}; border-radius: 12px; text-align: center;">
                    <div style="
                      display: inline-flex;
                      align-items: center;
                      justify-content: center;
                      width: 80px;
                      height: 80px;
                      border-radius: 50%;
                      background-color: white;
                      border: 4px solid ${grade.color};
                      margin-bottom: 12px;
                    ">
                      <span style="font-size: 36px; font-weight: 700; color: ${grade.color};">${grade.letter}</span>
                    </div>
                    <div style="font-size: 32px; font-weight: 700; color: ${grade.color}; margin-bottom: 8px;">
                      ${result.score}/100
                    </div>
                    <div style="color: #6b7280; font-size: 14px;">
                      Overall Health Score
                    </div>
                    <div style="margin-top: 8px; color: #6b7280; font-size: 12px;">
                      Confidence: ${result.confidence.charAt(0).toUpperCase() + result.confidence.slice(1)}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Insights -->
              <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 600; color: #111827;">
                Key Insights
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
                ${insightsHtml}
              </table>

              <!-- Next Steps -->
              <h2 style="margin: 0 0 16px; font-size: 18px; font-weight: 600; color: #111827;">
                Recommended Next Steps
              </h2>
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 32px; border: 1px solid #e5e7eb; border-radius: 8px;">
                ${nextStepsHtml}
              </table>

              <!-- CTA -->
              <table role="presentation" style="width: 100%; border-collapse: collapse; margin-bottom: 24px;">
                <tr>
                  <td style="padding: 24px; background-color: #eff6ff; border-radius: 12px; text-align: center;">
                    <h3 style="margin: 0 0 12px; font-size: 18px; font-weight: 600; color: #1e40af;">
                      Want Personalized Insights?
                    </h3>
                    <p style="margin: 0 0 16px; color: #3b82f6; font-size: 14px;">
                      Connect your ad accounts to get real-time recommendations tailored to your specific data.
                    </p>
                    <a href="https://app.benchbot.ai/signup?utm_source=health_check_email&utm_medium=email&utm_campaign=health_check_results"
                       style="
                         display: inline-block;
                         padding: 12px 24px;
                         background-color: #2563eb;
                         color: white;
                         text-decoration: none;
                         border-radius: 8px;
                         font-weight: 600;
                         font-size: 14px;
                       ">
                      Get Started Free
                    </a>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px; background-color: #f9fafb; border-radius: 0 0 12px 12px; text-align: center;">
              <p style="margin: 0 0 8px; color: #6b7280; font-size: 12px;">
                You received this email because you completed a health check at BenchBot AI.
              </p>
              <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                BenchBot AI | AI-powered ad spend optimization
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
 * Generate plain text email for health check results
 */
export function generateHealthCheckEmailPlainText(data: HealthCheckEmailData): string {
  const { result, companyName } = data;
  const grade = getGrade(result.score);

  const insightsText = result.insights
    .map(
      insight =>
        `${insight.sentiment === "positive" ? "[+]" : insight.sentiment === "negative" ? "[!]" : "[-]"} ${insight.title}\n    ${insight.summary}`
    )
    .join("\n\n");

  const nextStepsText = result.nextSteps
    .map((step, index) => `${index + 1}. [${step.priority.toUpperCase()}] ${step.action}`)
    .join("\n");

  return `
YOUR AD SPEND HEALTH CHECK RESULTS
===================================

${companyName ? `Hi ${companyName},\n\n` : ""}Here are your personalized ad spend health check results based on your ${formatCurrency(result.input.monthlyAdSpend)}/month spend.

OVERALL SCORE
-------------
Grade: ${grade.letter} (${result.score}/100)
Confidence: ${result.confidence.charAt(0).toUpperCase() + result.confidence.slice(1)}

KEY INSIGHTS
------------
${insightsText}

RECOMMENDED NEXT STEPS
----------------------
${nextStepsText}

---

WANT PERSONALIZED INSIGHTS?
Connect your ad accounts to get real-time recommendations tailored to your specific data.

Get Started Free: https://app.benchbot.ai/signup?utm_source=health_check_email&utm_medium=email&utm_campaign=health_check_results

---

You received this email because you completed a health check at BenchBot AI.
BenchBot AI | AI-powered ad spend optimization
  `.trim();
}

/**
 * Generate email subject line
 */
export function generateHealthCheckSubject(score: number, companyName?: string): string {
  const grade = getGrade(score);
  const prefix = companyName ? `${companyName}: ` : "";
  return `${prefix}Your Ad Spend Health Score: ${grade.letter} (${score}/100)`;
}
