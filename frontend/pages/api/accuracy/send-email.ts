/**
 * Forecast Accuracy Email Delivery API
 *
 * Sends accuracy report emails with optional PDF attachment.
 *
 * USAGE:
 * ```
 * POST /api/accuracy/send-email
 * Body: { orgId, recipients, metric, windowDays, includePdf? }
 * ```
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess } from "@/lib/server/authz";
import { withResendRetry } from "@/lib/email/resend-retry";
import { generateAccuracyReportPdf } from "@/lib/accuracy-report-pdf";
import {
  generateAccuracyReportEmail,
  generateAccuracyReportEmailText,
} from "@/lib/server/accuracy-report-email";
import type {
  AccuracyMetric,
  AccuracyReportData,
  AccuracyMetricPoint,
  AccuracyTrend,
  AccuracyBadge,
} from "@/types/accuracy-report";

const VALID_METRICS: AccuracyMetric[] = ["leads", "conversions", "revenue"];
const VALID_WINDOWS = [30, 60, 90];

const THRESHOLDS = {
  smape: { good: 20, fair: 40 },
  coverage: { min: 70, max: 95 },
};

const BENCHMARKS = {
  industryAvgSmape: 25,
  targetSmape: 20,
  targetCoverage: { min: 80, max: 90 },
};

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function calculateBadge(smape: number, coverage: number): AccuracyBadge {
  const smapeGood = smape < THRESHOLDS.smape.good;
  const smapeFair = smape < THRESHOLDS.smape.fair;
  const coverageGood =
    coverage >= THRESHOLDS.coverage.min && coverage <= THRESHOLDS.coverage.max;
  const coverageFair = coverage >= THRESHOLDS.coverage.min - 10;

  if (smapeGood && coverageGood) return "good";
  if (smapeFair && coverageFair) return "fair";
  return "poor";
}

function calculateTrend(points: AccuracyMetricPoint[]): AccuracyTrend {
  if (points.length < 4) return "stable";

  const midpoint = Math.floor(points.length / 2);
  const firstHalf = points.slice(0, midpoint);
  const secondHalf = points.slice(midpoint);

  const avgFirst =
    firstHalf.reduce((sum, p) => sum + p.smape, 0) / firstHalf.length;
  const avgSecond =
    secondHalf.reduce((sum, p) => sum + p.smape, 0) / secondHalf.length;

  const changePercent = ((avgSecond - avgFirst) / avgFirst) * 100;

  if (changePercent < -5) return "improving";
  if (changePercent > 5) return "declining";
  return "stable";
}

async function fetchDetailedSamples(
  metric: string,
  windowDays: number,
  orgId: string
): Promise<AccuracyMetricPoint[]> {
  return withPgClient(async client => {
    const query = `
      SELECT
        DATE(fas.computed_at) as sample_date,
        AVG(fas.smape::float8) * 100 AS smape,
        AVG(fas.mape::float8) * 100 AS mape,
        AVG(fas.interval_coverage::float8) * 100 AS interval_coverage,
        AVG(fas.pinball_loss::float8) AS pinball_loss,
        COUNT(*)::int AS sample_count
      FROM forecast_accuracy_samples fas
      JOIN forecast_runs fr ON fr.id = fas.run_id
      WHERE fr.metric = $1
        AND fr.org_id = $2
        AND fas.status = 'complete'
        AND fas.computed_at >= NOW() - make_interval(days => $3)
      GROUP BY DATE(fas.computed_at)
      ORDER BY sample_date ASC
    `;

    const result = await client.query<{
      sample_date: Date;
      smape: number | null;
      mape: number | null;
      interval_coverage: number | null;
      pinball_loss: number | null;
      sample_count: number;
    }>(query, [metric, orgId, windowDays]);

    return result.rows
      .filter(row => row.smape !== null && row.interval_coverage !== null)
      .map(row => ({
        date: row.sample_date.toISOString().split("T")[0],
        smape: Math.round((row.smape ?? 0) * 10) / 10,
        mape: Math.round((row.mape ?? row.smape ?? 0) * 10) / 10,
        intervalCoverage: Math.round((row.interval_coverage ?? 0) * 10) / 10,
        pinballLoss: row.pinball_loss
          ? Math.round(row.pinball_loss * 1000) / 1000
          : undefined,
        sampleCount: row.sample_count,
      }));
  });
}

function buildReportData(
  metric: AccuracyMetric,
  windowDays: number,
  points: AccuracyMetricPoint[]
): AccuracyReportData {
  const now = new Date();
  const startDate = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

  const totalSamples = points.reduce((sum, p) => sum + p.sampleCount, 0);
  const avgSmape =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.smape, 0) / points.length
      : 0;
  const avgCoverage =
    points.length > 0
      ? points.reduce((sum, p) => sum + p.intervalCoverage, 0) / points.length
      : 0;
  const currentSmape = points.length > 0 ? points[points.length - 1].smape : 0;

  let smapeChange: number | undefined;
  if (points.length >= 2) {
    const midpoint = Math.floor(points.length / 2);
    const firstHalfAvg =
      points.slice(0, midpoint).reduce((s, p) => s + p.smape, 0) / midpoint;
    const secondHalfAvg =
      points.slice(midpoint).reduce((s, p) => s + p.smape, 0) /
      (points.length - midpoint);
    smapeChange =
      Math.round(((secondHalfAvg - firstHalfAvg) / firstHalfAvg) * 1000) / 10;
  }

  return {
    metric,
    period: {
      start: startDate.toISOString().split("T")[0],
      end: now.toISOString().split("T")[0],
    },
    dataPoints: points,
    summary: {
      currentSmape: Math.round(currentSmape * 10) / 10,
      trend: calculateTrend(points),
      avgIntervalCoverage: Math.round(avgCoverage * 10) / 10,
      sampleCount: totalSamples,
      badge: calculateBadge(avgSmape, avgCoverage),
      smapeChange,
    },
    benchmarks: BENCHMARKS,
  };
}

async function getOrgName(orgId: string): Promise<string> {
  return withPgClient(async client => {
    const result = await client.query<{ name: string }>(
      "SELECT name FROM organizations WHERE clerk_org_id = $1",
      [orgId]
    );
    return result.rows[0]?.name ?? "Unknown Organization";
  });
}

async function logEmailDelivery(
  orgId: string,
  recipients: string[],
  success: boolean,
  errorMessage?: string
): Promise<void> {
  try {
    await withPgClient(async client => {
      await client.query(
        `INSERT INTO email_delivery_logs
         (org_id, email_type, recipients, success, error_message, sent_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          "accuracy_report",
          "accuracy_report",
          recipients,
          success,
          errorMessage,
        ]
      );
    });
  } catch (err) {
    console.error("Failed to log email delivery:", err);
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "forecast", "read", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId } = authContext;

  // Validate request body
  const { recipients, metric, windowDays, includePdf = true } = req.body || {};

  // Validate recipients
  if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
    return res
      .status(400)
      .json({ error: "At least one recipient is required" });
  }

  if (recipients.length > 10) {
    return res.status(400).json({ error: "Maximum 10 recipients allowed" });
  }

  const invalidEmails = recipients.filter((e: string) => !emailRegex.test(e));
  if (invalidEmails.length > 0) {
    return res.status(400).json({
      error: `Invalid email addresses: ${invalidEmails.join(", ")}`,
    });
  }

  // Validate metric
  if (!metric || !VALID_METRICS.includes(metric)) {
    return res.status(400).json({
      error: `Invalid metric. Must be one of: ${VALID_METRICS.join(", ")}`,
    });
  }

  // Validate window
  const windowNum = parseInt(windowDays, 10);
  if (isNaN(windowNum) || !VALID_WINDOWS.includes(windowNum)) {
    return res.status(400).json({
      error: `Invalid windowDays. Must be one of: ${VALID_WINDOWS.join(", ")}`,
    });
  }

  // Check for Resend API key
  const resendApiKey = process.env.RESEND_API_KEY;
  if (!resendApiKey) {
    console.error("RESEND_API_KEY not configured");
    return res.status(500).json({ error: "Email service not configured" });
  }

  try {
    // Fetch data
    const [points, orgName] = await Promise.all([
      fetchDetailedSamples(metric, windowNum, orgId),
      getOrgName(orgId),
    ]);

    // Build report data
    const reportData = buildReportData(metric, windowNum, points);

    // Generate report URL
    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://app.funnellift.ai";
    const reportUrl = `${baseUrl}/org/${orgId}/accuracy`;

    // Generate email content
    const htmlContent = generateAccuracyReportEmail({
      reportData,
      orgName,
      reportUrl,
      recipientEmail: recipients[0],
    });

    const textContent = generateAccuracyReportEmailText({
      reportData,
      orgName,
      reportUrl,
      recipientEmail: recipients[0],
    });

    // Generate PDF attachment if requested
    let attachments: Array<{ filename: string; content: string }> | undefined;
    if (includePdf) {
      const pdfBuffer = await generateAccuracyReportPdf({
        reportData,
        orgName,
        includeMethodology: true,
      });
      attachments = [
        {
          filename: `accuracy-report-${metric}-${windowNum}d.pdf`,
          content: pdfBuffer.toString("base64"),
        },
      ];
    }

    // Send email via Resend
    const fromEmail = process.env.RESEND_FROM_EMAIL || "reports@funnellift.ai";
    const metricLabel = metric.charAt(0).toUpperCase() + metric.slice(1);

    await withResendRetry(async () => {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: `FunnelLIFT Reports <${fromEmail}>`,
          to: recipients,
          subject: `Forecast Accuracy Report: ${metricLabel} - ${orgName}`,
          html: htmlContent,
          text: textContent,
          attachments,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to send email");
      }

      return response.json();
    });

    // Log successful delivery
    await logEmailDelivery(orgId, recipients, true);

    return res.status(200).json({
      success: true,
      message: `Email sent to ${recipients.length} recipient(s)`,
    });
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error("Email send error:", {
      metric,
      orgId,
      error: errorMessage,
      timestamp: new Date().toISOString(),
    });

    // Log failed delivery
    await logEmailDelivery(orgId, recipients, false, errorMessage);

    return res.status(500).json({
      error: "Failed to send email",
    });
  }
}
