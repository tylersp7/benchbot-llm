import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import {
  generateFounderWeeklyEmail,
  generateFounderWeeklyEmailPlainText,
  generateFounderWeeklySubject,
  type FounderWeeklySummary,
} from "@/lib/server/founder-email-template";
import { withResendRetry } from "@/lib/email/resend-retry";

/**
 * API Route: /api/cron/founder-weekly-summary
 * Vercel Cron Job for sending founder weekly metrics email
 *
 * Schedule: Every Monday at 8 AM UTC
 * Vercel cron config in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/founder-weekly-summary",
 *     "schedule": "0 8 * * 1"
 *   }]
 * }
 *
 * Metrics tracked:
 * - New orgs created
 * - Orgs activated (connected first data source)
 * - Health checks completed
 * - Health checks with email captured
 * - Recommendation views
 * - Recommendation actions
 * - Week-over-week changes
 */

interface ApiResponse {
  success: boolean;
  data?: FounderWeeklySummary;
  error?: string;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<ApiResponse>
) {
  // Verify this is a cron request (Vercel sets this header)
  const authHeader = req.headers.authorization;
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized",
    });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed",
    });
  }

  const founderEmail = process.env.FOUNDER_EMAIL;
  if (!founderEmail) {
    console.warn("[Founder Summary] FOUNDER_EMAIL not configured, skipping");
    return res.status(200).json({
      success: true,
      error: "FOUNDER_EMAIL not configured",
    });
  }

  const pool = getPool();

  // Calculate week boundaries
  // This week: Monday 00:00:00 to Sunday 23:59:59 (just ended)
  const today = new Date();
  const dayOfWeek = today.getUTCDay();
  const daysToLastMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1 + 7;

  const weekEnd = new Date(today);
  weekEnd.setUTCDate(today.getUTCDate() - (dayOfWeek === 0 ? 1 : dayOfWeek));
  weekEnd.setUTCHours(23, 59, 59, 999);

  const weekStart = new Date(weekEnd);
  weekStart.setUTCDate(weekEnd.getUTCDate() - 6);
  weekStart.setUTCHours(0, 0, 0, 0);

  // Previous week boundaries
  const prevWeekEnd = new Date(weekStart);
  prevWeekEnd.setUTCMilliseconds(-1);

  const prevWeekStart = new Date(prevWeekEnd);
  prevWeekStart.setUTCDate(prevWeekEnd.getUTCDate() - 6);
  prevWeekStart.setUTCHours(0, 0, 0, 0);

  console.log(
    `[Founder Summary] Generating metrics for ${weekStart.toISOString().split("T")[0]} to ${weekEnd.toISOString().split("T")[0]}`
  );

  try {
    // Fetch all metrics in parallel
    const [
      thisWeekMetrics,
      prevWeekMetrics,
    ] = await Promise.all([
      fetchWeekMetrics(pool, weekStart, weekEnd),
      fetchWeekMetrics(pool, prevWeekStart, prevWeekEnd),
    ]);

    // Calculate week-over-week changes
    const changes = {
      newOrgsCreated: calculateChange(
        thisWeekMetrics.newOrgsCreated,
        prevWeekMetrics.newOrgsCreated
      ),
      orgsActivated: calculateChange(
        thisWeekMetrics.orgsActivated,
        prevWeekMetrics.orgsActivated
      ),
      healthChecksCompleted: calculateChange(
        thisWeekMetrics.healthChecksCompleted,
        prevWeekMetrics.healthChecksCompleted
      ),
      recommendationViews: calculateChange(
        thisWeekMetrics.recommendationViews,
        prevWeekMetrics.recommendationViews
      ),
    };

    const summaryData: FounderWeeklySummary = {
      weekStart: formatDate(weekStart),
      weekEnd: formatDate(weekEnd),
      ...thisWeekMetrics,
      changes,
      previousWeek: {
        newOrgsCreated: prevWeekMetrics.newOrgsCreated,
        orgsActivated: prevWeekMetrics.orgsActivated,
        healthChecksCompleted: prevWeekMetrics.healthChecksCompleted,
        recommendationViews: prevWeekMetrics.recommendationViews,
      },
    };

    // Generate email
    const htmlContent = generateFounderWeeklyEmail(summaryData);
    const textContent = generateFounderWeeklyEmailPlainText(summaryData);
    const subject = generateFounderWeeklySubject(summaryData);

    // Send email
    const fromEmail = process.env.EMAIL_FROM || "reports@benchbot.ai";
    await sendEmail({
      to: founderEmail,
      from: `BenchBot AI <${fromEmail}>`,
      subject,
      html: htmlContent,
      text: textContent,
    });

    console.log(`[Founder Summary] Sent to ${founderEmail}`);

    return res.status(200).json({
      success: true,
      data: summaryData,
    });
  } catch (error) {
    console.error("[Founder Summary] Fatal error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

/**
 * Fetch metrics for a given week
 */
async function fetchWeekMetrics(
  pool: ReturnType<typeof getPool>,
  weekStart: Date,
  weekEnd: Date
): Promise<{
  newOrgsCreated: number;
  orgsActivated: number;
  healthChecksCompleted: number;
  healthChecksWithEmail: number;
  recommendationViews: number;
  recommendationActions: number;
}> {
  const weekStartStr = weekStart.toISOString();
  const weekEndStr = weekEnd.toISOString();

  const [
    newOrgsResult,
    activatedOrgsResult,
    healthChecksResult,
    recommendationResult,
  ] = await Promise.all([
    // New orgs created
    pool.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM orgs
       WHERE created_at >= $1 AND created_at <= $2`,
      [weekStartStr, weekEndStr]
    ),

    // Orgs that connected their first data source this week
    pool.query<{ count: string }>(
      `SELECT COUNT(DISTINCT org_id) as count
       FROM data_sources
       WHERE created_at >= $1 AND created_at <= $2
       AND org_id IN (
         SELECT org_id FROM data_sources
         GROUP BY org_id
         HAVING MIN(created_at) >= $1 AND MIN(created_at) <= $2
       )`,
      [weekStartStr, weekEndStr]
    ),

    // Health checks completed (with email count)
    pool.query<{ total: string; with_email: string }>(
      `SELECT
         COUNT(*) as total,
         COUNT(CASE WHEN email IS NOT NULL THEN 1 END) as with_email
       FROM public_health_checks
       WHERE created_at >= $1 AND created_at <= $2`,
      [weekStartStr, weekEndStr]
    ),

    // Recommendation interactions
    pool.query<{ views: string; actions: string }>(
      `SELECT
         COUNT(CASE WHEN interaction_type = 'viewed' THEN 1 END) as views,
         COUNT(CASE WHEN interaction_type = 'acted_upon' THEN 1 END) as actions
       FROM recommendation_interactions
       WHERE interaction_at >= $1 AND interaction_at <= $2`,
      [weekStartStr, weekEndStr]
    ),
  ]);

  return {
    newOrgsCreated: parseInt(newOrgsResult.rows[0]?.count || "0", 10),
    orgsActivated: parseInt(activatedOrgsResult.rows[0]?.count || "0", 10),
    healthChecksCompleted: parseInt(healthChecksResult.rows[0]?.total || "0", 10),
    healthChecksWithEmail: parseInt(healthChecksResult.rows[0]?.with_email || "0", 10),
    recommendationViews: parseInt(recommendationResult.rows[0]?.views || "0", 10),
    recommendationActions: parseInt(recommendationResult.rows[0]?.actions || "0", 10),
  };
}

/**
 * Calculate percentage change between two values
 */
function calculateChange(current: number, previous: number): number | null {
  if (previous === 0) {
    return current > 0 ? 100 : null;
  }
  return ((current - previous) / previous) * 100;
}

/**
 * Format date for display
 */
function formatDate(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Send email using Resend API with retry logic
 */
async function sendEmail(params: {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}): Promise<{ id?: string }> {
  const resendApiKey = process.env.RESEND_API_KEY;

  if (!resendApiKey || !resendApiKey.startsWith("re_")) {
    console.error("[Founder Summary] Resend API key not configured");
    throw new Error("Email service not configured");
  }

  const response = await withResendRetry(
    () =>
      fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: params.from,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          tags: [{ name: "type", value: "founder_weekly_summary" }],
        }),
      }),
    { retries: 3, initialDelayMs: 500 }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error(
      `[Founder Summary] Resend API error: ${response.status} - ${errorText}`
    );
    throw new Error(`Email send failed: ${response.status}`);
  }

  return response.json();
}
