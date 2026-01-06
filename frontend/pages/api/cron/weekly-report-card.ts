import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import {
  generateReportCard,
  saveReportCard,
} from "@/lib/server/report-card-grading";
import {
  generateReportCardEmail,
  generateReportCardEmailPlainText,
  generateReportCardSubject,
} from "@/lib/server/report-card-email";
import { fetchOrgBranding } from "@/lib/server/email-templates";
import { withResendRetry } from "@/lib/email/resend-retry";

/**
 * API Route: /api/cron/weekly-report-card
 * Vercel Cron Job for generating and sending weekly report card emails
 *
 * Schedule: Every Monday at 10 AM UTC (after weekly-summary)
 * Vercel cron config in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/weekly-report-card",
 *     "schedule": "0 10 * * 1"
 *   }]
 * }
 *
 * DESIGN DECISIONS:
 * - Runs after weekly-summary (9 AM) to avoid overlap
 * - Generates grades for all orgs with enabled preference
 * - Saves report cards to database for history
 * - Sends personalized emails with grade badges
 * - Respects email_preferences.weekly_report_card setting
 */

interface ApiResponse {
  success: boolean;
  data?: {
    totalOrgs: number;
    gradesGenerated: number;
    emailsSent: number;
    errors: number;
  };
  error?: string;
}

interface OrgRow {
  org_id: string;
  org_name: string;
  contact_email: string;
  subscription_tier: "free" | "essentials" | "pro";
  email_preferences: Record<string, boolean> | null;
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

  const pool = getPool();
  let gradesGenerated = 0;
  let emailsSent = 0;
  let errors = 0;

  // Calculate week boundaries (previous week: Monday to Sunday)
  const today = new Date();
  const dayOfWeek = today.getDay();
  const daysToLastMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1 + 7;
  const weekEnd = new Date(today);
  weekEnd.setDate(today.getDate() - (dayOfWeek === 0 ? 1 : dayOfWeek));
  weekEnd.setHours(23, 59, 59, 999);

  const weekStart = new Date(weekEnd);
  weekStart.setDate(weekEnd.getDate() - 6);
  weekStart.setHours(0, 0, 0, 0);

  const weekStartStr = weekStart.toISOString().split("T")[0];
  const weekEndStr = weekEnd.toISOString().split("T")[0];

  console.log(
    `[Report Card] Generating grades for week ${weekStartStr} to ${weekEndStr}`
  );

  try {
    // Fetch all organizations that have report card emails enabled
    const { rows: orgs } = await pool.query<OrgRow>(
      `SELECT org_id, name as org_name, contact_email, subscription_tier, email_preferences
       FROM orgs
       WHERE contact_email IS NOT NULL
       AND (email_preferences->>'weekly_report_card')::boolean IS NOT FALSE`
    );

    console.log(`[Report Card] Processing ${orgs.length} organizations`);

    // Process each organization
    for (const org of orgs) {
      try {
        // Map subscription tier to our tier type
        const tier = mapTier(org.subscription_tier);

        // Generate report card
        const reportCard = await generateReportCard(
          org.org_id,
          weekStart,
          weekEnd,
          tier
        );

        if (!reportCard) {
          console.warn(`[Report Card] No data found for org ${org.org_id}`);
          continue;
        }

        // Save report card to database
        const reportCardId = await saveReportCard(
          org.org_id,
          weekStart,
          weekEnd,
          reportCard
        );
        gradesGenerated++;

        console.log(
          `[Report Card] Generated grade ${reportCard.grade} (${reportCard.score}) for org ${org.org_id}`
        );

        // Fetch branding for personalized email
        const branding = await fetchOrgBranding(org.org_id);

        // Generate email content
        const emailData = {
          orgId: org.org_id,
          orgName: org.org_name || "Your Organization",
          tier,
          weekStart: formatDateForEmail(weekStart),
          weekEnd: formatDateForEmail(weekEnd),
          reportCard,
        };

        const htmlContent = generateReportCardEmail(
          emailData,
          branding ?? undefined
        );
        const textContent = generateReportCardEmailPlainText(emailData);
        const subject = generateReportCardSubject(
          reportCard.grade,
          formatDateForEmail(weekStart),
          formatDateForEmail(weekEnd)
        );

        // Send email
        const fromName = branding?.email_from_name || "FunnelLIFT AI";
        const fromEmail = process.env.EMAIL_FROM || "reports@funnellift.ai";

        await sendEmail({
          to: org.contact_email,
          from: `${fromName} <${fromEmail}>`,
          subject,
          html: htmlContent,
          text: textContent,
        });

        emailsSent++;

        // Update report card with email sent timestamp
        await pool.query(
          `UPDATE weekly_report_cards
           SET email_sent = true, email_sent_at = NOW()
           WHERE id = $1`,
          [reportCardId]
        );

        // Log successful send
        await pool.query(
          `INSERT INTO email_send_log (org_id, email_type, recipient, status, sent_at)
           VALUES ($1, $2, $3, $4, NOW())`,
          [org.org_id, "weekly_report_card", org.contact_email, "sent"]
        );

        console.log(
          `[Report Card] Sent to ${org.contact_email} for org ${org.org_id}`
        );
      } catch (orgError) {
        errors++;
        console.error(
          `[Report Card] Error processing org ${org.org_id}:`,
          orgError
        );

        // Log error
        await pool.query(
          `INSERT INTO email_send_log (org_id, email_type, recipient, status, error_message, sent_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            org.org_id,
            "weekly_report_card",
            org.contact_email,
            "failed",
            orgError instanceof Error ? orgError.message : "Unknown error",
          ]
        );
      }
    }

    console.log(
      `[Report Card] Complete: ${gradesGenerated} grades generated, ${emailsSent} emails sent, ${errors} errors`
    );

    return res.status(200).json({
      success: true,
      data: {
        totalOrgs: orgs.length,
        gradesGenerated,
        emailsSent,
        errors,
      },
    });
  } catch (error) {
    console.error("[Report Card] Fatal error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

/**
 * Map subscription tier to our grading tier type.
 */
function mapTier(tier: string | null): "free" | "essentials" | "pro" {
  if (tier === "pro") return "pro";
  if (tier === "essentials") return "essentials";
  return "free";
}

/**
 * Format date for email display (e.g., "Dec 23, 2024").
 */
function formatDateForEmail(date: Date): string {
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Send email using Resend API with retry logic.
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
    console.error("[Report Card] Resend API key not configured");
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
        }),
      }),
    { retries: 3, initialDelayMs: 500 }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error(
      `[Report Card] Resend API error: ${response.status} - ${errorText}`
    );
    throw new Error(`Email send failed: ${response.status}`);
  }

  return response.json();
}
