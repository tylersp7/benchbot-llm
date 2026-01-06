import type { NextApiRequest, NextApiResponse } from "next";
import { getPool } from "@/lib/server/db";
import {
  generateWeeklySummaryEmail,
  fetchWeeklySummaryData,
  fetchOrgBranding,
} from "@/lib/server/email-templates";
import { withResendRetry } from "@/lib/email/resend-retry";

/**
 * API Route: /api/cron/weekly-summary
 * Vercel Cron Job for sending weekly summary emails
 *
 * Schedule: Every Monday at 9 AM UTC
 * Vercel cron config in vercel.json:
 * {
 *   "crons": [{
 *     "path": "/api/cron/weekly-summary",
 *     "schedule": "0 9 * * 1"
 *   }]
 * }
 */

interface ApiResponse {
  success: boolean;
  data?: {
    totalOrgs: number;
    emailsSent: number;
    errors: number;
  };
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

  const pool = getPool();
  let emailsSent = 0;
  let errors = 0;

  try {
    // Fetch all organizations that have email summaries enabled
    const { rows: orgs } = await pool.query(
      `SELECT org_id, name as org_name, contact_email, subscription_tier, email_preferences
       FROM orgs
       WHERE contact_email IS NOT NULL
       AND (email_preferences->>'weekly_summary')::boolean IS NOT FALSE`
    );

    console.log(`[Weekly Summary] Processing ${orgs.length} organizations`);

    // Process each organization
    for (const org of orgs) {
      try {
        // Fetch summary data and org branding in parallel
        const [summaryData, branding] = await Promise.all([
          fetchWeeklySummaryData(org.org_id),
          fetchOrgBranding(org.org_id),
        ]);

        if (!summaryData) {
          console.warn(`[Weekly Summary] No data found for org ${org.org_id}`);
          continue;
        }

        // Generate email HTML with custom branding if available
        const emailHtml = generateWeeklySummaryEmail(
          summaryData,
          branding ?? undefined
        );

        // Use custom from name if configured, otherwise default
        const fromName = branding?.email_from_name || "FunnelLIFT AI";
        const fromEmail = process.env.EMAIL_FROM || "summaries@funnellift.ai";
        const fromAddress = `${fromName} <${fromEmail}>`;

        // Send email using your email service (Resend, SendGrid, etc.)
        await sendEmail({
          to: org.contact_email,
          subject: `📊 Your Weekly Marketing Summary - ${summaryData.dateRange.start} to ${summaryData.dateRange.end}`,
          html: emailHtml,
          from: fromAddress,
        });

        emailsSent++;

        // Log successful send
        await pool.query(
          `INSERT INTO email_send_log (org_id, email_type, recipient, status, sent_at)
           VALUES ($1, $2, $3, $4, NOW())`,
          [org.org_id, "weekly_summary", org.contact_email, "sent"]
        );

        console.log(
          `[Weekly Summary] Sent to ${org.contact_email} for org ${org.org_id}`
        );
      } catch (orgError) {
        errors++;
        console.error(
          `[Weekly Summary] Error processing org ${org.org_id}:`,
          orgError
        );

        // Log error
        await pool.query(
          `INSERT INTO email_send_log (org_id, email_type, recipient, status, error_message, sent_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            org.org_id,
            "weekly_summary",
            org.contact_email,
            "failed",
            orgError instanceof Error ? orgError.message : "Unknown error",
          ]
        );
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        totalOrgs: orgs.length,
        emailsSent,
        errors,
      },
    });
  } catch (error) {
    console.error("[Weekly Summary] Fatal error:", error);
    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    });
  }
}

/**
 * Send email using Resend API with retry logic
 */
async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  from: string;
}): Promise<{ id?: string }> {
  const resendApiKey = process.env.RESEND_API_KEY;

  if (!resendApiKey || !resendApiKey.startsWith("re_")) {
    console.error("[Weekly Summary] Resend API key not configured");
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
        }),
      }),
    { retries: 3, initialDelayMs: 500 }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error(
      `[Weekly Summary] Resend API error: ${response.status} - ${errorText}`
    );
    throw new Error(`Email send failed: ${response.status}`);
  }

  return response.json();
}
