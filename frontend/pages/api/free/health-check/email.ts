/**
 * Health Check Email API
 *
 * POST /api/free/health-check/email - Send health check results via email
 *
 * This endpoint sends the health check results to the user's email.
 * Only works if the health check was submitted with an email address.
 * Rate limited and requires the health check ID.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { withResendRetry } from "@/lib/email/resend-retry";
import {
  generateHealthCheckEmail,
  generateHealthCheckEmailPlainText,
  generateHealthCheckSubject,
} from "@/lib/health-check/email-template";
import type { HealthCheckResult, HealthCheckInput, Insight, NextStep } from "@/types/health-check";

// Simple rate limiting
const emailRateLimitMap = new Map<string, { count: number; resetAt: number }>();
const EMAIL_RATE_LIMIT = 3; // emails per health check ID
const EMAIL_RATE_WINDOW = 60 * 60 * 1000; // 1 hour

function isEmailRateLimited(healthCheckId: string): boolean {
  const now = Date.now();
  const entry = emailRateLimitMap.get(healthCheckId);

  if (!entry || entry.resetAt < now) {
    emailRateLimitMap.set(healthCheckId, { count: 1, resetAt: now + EMAIL_RATE_WINDOW });
    return false;
  }

  if (entry.count >= EMAIL_RATE_LIMIT) {
    return true;
  }

  entry.count++;
  return false;
}

interface HealthCheckRow {
  id: string;
  email: string | null;
  company_name: string | null;
  monthly_ad_spend: number;
  platforms: string[];
  industry: string;
  primary_goal: string;
  metrics: Record<string, number> | null;
  score: number;
  confidence: "low" | "medium" | "high";
  insights: Array<{
    category: string;
    title: string;
    summary: string;
    details: string;
    sentiment: "positive" | "neutral" | "negative";
  }>;
  next_steps: Array<{
    action: string;
    priority: "high" | "medium" | "low";
  }>;
  created_at: string;
  email_sent_at: string | null;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { healthCheckId } = req.body;

  if (!healthCheckId || typeof healthCheckId !== "string") {
    return res.status(400).json({ error: "Health check ID is required" });
  }

  // Validate UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(healthCheckId)) {
    return res.status(400).json({ error: "Invalid health check ID format" });
  }

  // Rate limiting per health check ID
  if (isEmailRateLimited(healthCheckId)) {
    return res.status(429).json({
      error: "Email already sent. Please check your inbox.",
    });
  }

  try {
    // Fetch the health check result
    const row = await withPgClient(async client => {
      const result = await client.query<HealthCheckRow>(
        `SELECT id, email, company_name, monthly_ad_spend, platforms, industry,
                primary_goal, metrics, score, confidence, insights, next_steps,
                created_at, email_sent_at
         FROM public_health_checks
         WHERE id = $1`,
        [healthCheckId]
      );
      return result.rows[0] || null;
    });

    if (!row) {
      return res.status(404).json({ error: "Health check not found" });
    }

    if (!row.email) {
      return res.status(400).json({
        error: "No email address associated with this health check",
      });
    }

    // Check if email was already sent recently (within 5 minutes)
    if (row.email_sent_at) {
      const sentAt = new Date(row.email_sent_at);
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
      if (sentAt > fiveMinutesAgo) {
        return res.status(200).json({
          ok: true,
          message: "Email was already sent. Please check your inbox.",
          alreadySent: true,
        });
      }
    }

    // Build the result object for the email template
    const healthCheckResult: HealthCheckResult = {
      id: row.id,
      score: row.score,
      confidence: row.confidence,
      insights: row.insights as unknown as Insight[],
      nextSteps: row.next_steps as unknown as NextStep[],
      input: {
        monthlyAdSpend: Number(row.monthly_ad_spend),
        platforms: row.platforms,
        industry: row.industry,
        primaryGoal: row.primary_goal,
        advancedMetrics: row.metrics || undefined,
      } as HealthCheckInput,
      createdAt: row.created_at,
    };

    // Generate email content
    const htmlContent = generateHealthCheckEmail({
      result: healthCheckResult,
      companyName: row.company_name || undefined,
    });
    const textContent = generateHealthCheckEmailPlainText({
      result: healthCheckResult,
      companyName: row.company_name || undefined,
    });
    const subject = generateHealthCheckSubject(
      row.score,
      row.company_name || undefined
    );

    // Send the email
    const fromEmail = process.env.EMAIL_FROM || "reports@benchbot.ai";
    await sendEmail({
      to: row.email,
      from: `BenchBot AI <${fromEmail}>`,
      subject,
      html: htmlContent,
      text: textContent,
    });

    // Update the record to mark email as sent
    await withPgClient(async client => {
      await client.query(
        `UPDATE public_health_checks
         SET email_sent_at = NOW()
         WHERE id = $1`,
        [healthCheckId]
      );
    });

    return res.status(200).json({
      ok: true,
      message: "Email sent successfully! Check your inbox.",
    });
  } catch (error) {
    console.error("Health check email error:", error);
    return res.status(500).json({
      error: "Failed to send email. Please try again later.",
    });
  }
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
    console.error("[Health Check Email] Resend API key not configured");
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
          tags: [
            { name: "type", value: "health_check_results" },
          ],
        }),
      }),
    { retries: 3, initialDelayMs: 500 }
  );

  if (!response.ok) {
    const errorText = await response.text();
    console.error("[Health Check Email] Resend API error:", errorText);
    throw new Error(`Email send failed: ${response.status}`);
  }

  return response.json();
}
