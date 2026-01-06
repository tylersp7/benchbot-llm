/**
 * Cron: Process Scheduled Reports
 *
 * Runs hourly to check for due report schedules and send them via email.
 * Uses timezone-aware scheduling and org branding for personalized delivery.
 *
 * Schedule: Every hour at minute 0 (0 * * * *)
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import { validateCronRequest, createCronTimer } from "@/lib/cron-middleware";
import { createJob, updateJobStatus } from "@/lib/server/job-ledger";
import { withResendRetry } from "@/lib/email/resend-retry";
import {
  generateScheduledReportEmail,
  generateScheduledReportEmailText,
  type OrgBranding,
  type ReportHighlight,
} from "@/lib/server/scheduled-report-email";
import type { ReportSchedule, ExportFormat } from "@/types/schedules";
import { createLogger } from "@/lib/logger";

interface ScheduleRow extends ReportSchedule {
  org_name: string;
  logo_url: string | null;
  brand_primary_color: string | null;
  brand_secondary_color: string | null;
  email_from_name: string | null;
  email_reply_to: string | null;
}

interface CronResult {
  ok: boolean;
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  durationMs: number;
  errors?: string[];
}

/**
 * Check if a schedule is due based on current time in schedule's timezone
 */
function isScheduleDue(schedule: ReportSchedule, now: Date): boolean {
  // Convert current time to schedule's timezone
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: schedule.timezone || "UTC",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    day: "numeric",
    hour12: false,
  });

  const parts = formatter.formatToParts(now);
  const currentHour = parseInt(
    parts.find(p => p.type === "hour")?.value || "0",
    10
  );
  const currentMinute = parseInt(
    parts.find(p => p.type === "minute")?.value || "0",
    10
  );
  const currentWeekday = parts.find(p => p.type === "weekday")?.value || "";
  const currentDay = parseInt(
    parts.find(p => p.type === "day")?.value || "1",
    10
  );

  // Parse schedule time
  const [scheduleHour] = (schedule.time_of_day || "09:00")
    .split(":")
    .map(Number);

  // Only process at the scheduled hour (we run hourly)
  if (currentHour !== scheduleHour || currentMinute > 15) {
    return false;
  }

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const currentDayOfWeek = weekdayMap[currentWeekday] ?? 0;

  switch (schedule.frequency) {
    case "daily":
      return true;
    case "weekly":
      return currentDayOfWeek === schedule.day_of_week;
    case "monthly":
      return currentDay === schedule.day_of_month;
    default:
      return false;
  }
}

/**
 * Generate report content based on format
 * Returns base64-encoded file content
 */
async function generateReportContent(
  orgId: string,
  format: ExportFormat,
  logger: ReturnType<typeof createLogger>
): Promise<{ content: string; filename: string; mimeType: string } | null> {
  try {
    // Fetch dashboard data for the report
    const dashboardData = await withPgClient(async client => {
      const result = await client.query(
        `SELECT
           SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as total_spend,
           SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END) as total_leads,
           AVG(CASE WHEN metric_type = 'cost_per_lead' THEN metric_value ELSE NULL END) as avg_cpl,
           AVG(CASE WHEN metric_type = 'roas' THEN metric_value ELSE NULL END) as avg_roas
         FROM normalized_metrics_unified
         WHERE org_id = $1
           AND date >= NOW() - INTERVAL '7 days'`,
        [orgId]
      );
      return result.rows[0];
    });

    const dateStr = new Date().toISOString().split("T")[0];

    switch (format) {
      case "pdf": {
        const { default: jsPDF } = await import("jspdf");
        const doc = new jsPDF();

        doc.setFontSize(20);
        doc.text("Marketing Performance Report", 105, 20, { align: "center" });
        doc.setFontSize(12);
        doc.text(`Generated: ${dateStr}`, 105, 30, { align: "center" });

        let y = 50;
        doc.setFontSize(14);
        doc.text("Key Metrics (Last 7 Days)", 20, y);
        y += 15;

        doc.setFontSize(11);
        const metrics = [
          {
            label: "Total Spend",
            value: `$${(parseFloat(dashboardData?.total_spend) || 0).toLocaleString()}`,
          },
          {
            label: "Total Leads",
            value: (parseInt(dashboardData?.total_leads) || 0).toLocaleString(),
          },
          {
            label: "Cost Per Lead",
            value: `$${(parseFloat(dashboardData?.avg_cpl) || 0).toFixed(2)}`,
          },
          {
            label: "ROAS",
            value: `${(parseFloat(dashboardData?.avg_roas) || 0).toFixed(2)}x`,
          },
        ];

        metrics.forEach(m => {
          doc.text(`${m.label}: ${m.value}`, 25, y);
          y += 10;
        });

        const buffer = Buffer.from(doc.output("arraybuffer"));
        return {
          content: buffer.toString("base64"),
          filename: `report_${dateStr}.pdf`,
          mimeType: "application/pdf",
        };
      }

      case "xlsx": {
        const ExcelJS = (await import("exceljs")).default;
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet("Report");

        sheet.columns = [
          { header: "Metric", key: "metric", width: 20 },
          { header: "Value", key: "value", width: 20 },
        ];

        sheet.addRows([
          {
            metric: "Total Spend",
            value: parseFloat(dashboardData?.total_spend) || 0,
          },
          {
            metric: "Total Leads",
            value: parseInt(dashboardData?.total_leads) || 0,
          },
          {
            metric: "Cost Per Lead",
            value: parseFloat(dashboardData?.avg_cpl) || 0,
          },
          { metric: "ROAS", value: parseFloat(dashboardData?.avg_roas) || 0 },
        ]);

        const buffer = await workbook.xlsx.writeBuffer();
        return {
          content: Buffer.from(buffer).toString("base64"),
          filename: `report_${dateStr}.xlsx`,
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        };
      }

      case "csv": {
        const rows = [
          ["Metric", "Value"],
          ["Total Spend", parseFloat(dashboardData?.total_spend) || 0],
          ["Total Leads", parseInt(dashboardData?.total_leads) || 0],
          ["Cost Per Lead", parseFloat(dashboardData?.avg_cpl) || 0],
          ["ROAS", parseFloat(dashboardData?.avg_roas) || 0],
        ];
        const csv = rows.map(r => r.join(",")).join("\n");
        return {
          content: Buffer.from(csv).toString("base64"),
          filename: `report_${dateStr}.csv`,
          mimeType: "text/csv",
        };
      }

      case "pptx": {
        const pptxgen = (await import("pptxgenjs")).default;
        const pres = new pptxgen();
        const slide = pres.addSlide();

        slide.addText("Marketing Performance Report", {
          x: 0.5,
          y: 0.5,
          w: "90%",
          fontSize: 24,
          bold: true,
          color: "363636",
        });

        slide.addText(`Generated: ${dateStr}`, {
          x: 0.5,
          y: 1.2,
          w: "90%",
          fontSize: 12,
          color: "666666",
        });

        const tableData = [
          [{ text: "Metric" }, { text: "Value" }],
          [
            { text: "Total Spend" },
            {
              text: `$${(parseFloat(dashboardData?.total_spend) || 0).toLocaleString()}`,
            },
          ],
          [
            { text: "Total Leads" },
            {
              text: (
                parseInt(dashboardData?.total_leads) || 0
              ).toLocaleString(),
            },
          ],
          [
            { text: "Cost Per Lead" },
            {
              text: `$${(parseFloat(dashboardData?.avg_cpl) || 0).toFixed(2)}`,
            },
          ],
          [
            { text: "ROAS" },
            {
              text: `${(parseFloat(dashboardData?.avg_roas) || 0).toFixed(2)}x`,
            },
          ],
        ];

        slide.addTable(tableData, {
          x: 0.5,
          y: 2,
          w: 6,
          border: { pt: 1, color: "CCCCCC" },
          fontFace: "Arial",
          fontSize: 12,
        });

        const buffer = (await pres.write({
          outputType: "arraybuffer",
        })) as ArrayBuffer;
        return {
          content: Buffer.from(buffer).toString("base64"),
          filename: `report_${dateStr}.pptx`,
          mimeType:
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        };
      }

      default:
        return null;
    }
  } catch (error) {
    logger.error("Report generation failed", error as Error);
    return null;
  }
}

/**
 * Fetch report highlights for email preview
 */
async function getReportHighlights(orgId: string): Promise<ReportHighlight[]> {
  return withPgClient(async client => {
    // Current week
    const current = await client.query(
      `SELECT
         SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as spend,
         SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END) as leads
       FROM normalized_metrics_unified
       WHERE org_id = $1 AND date >= NOW() - INTERVAL '7 days'`,
      [orgId]
    );

    // Previous week
    const previous = await client.query(
      `SELECT
         SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END) as spend,
         SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END) as leads
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND date >= NOW() - INTERVAL '14 days'
         AND date < NOW() - INTERVAL '7 days'`,
      [orgId]
    );

    const curr = current.rows[0] || { spend: 0, leads: 0 };
    const prev = previous.rows[0] || { spend: 0, leads: 0 };

    const calcChange = (c: number, p: number) => {
      if (p === 0) return { value: 0, direction: "neutral" as const };
      const pct = ((c - p) / p) * 100;
      return {
        value: Math.abs(pct),
        direction:
          pct > 0
            ? ("up" as const)
            : pct < 0
              ? ("down" as const)
              : ("neutral" as const),
      };
    };

    return [
      {
        label: "Ad Spend",
        value: `$${(parseFloat(curr.spend) || 0).toLocaleString()}`,
        change: calcChange(
          parseFloat(curr.spend) || 0,
          parseFloat(prev.spend) || 0
        ),
      },
      {
        label: "Leads",
        value: (parseInt(curr.leads) || 0).toLocaleString(),
        change: calcChange(
          parseInt(curr.leads) || 0,
          parseInt(prev.leads) || 0
        ),
      },
    ];
  });
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CronResult>
) {
  const logger = createLogger();
  logger.setContext("component", "cron/process-scheduled-reports");

  // Validate cron auth
  const authResult = validateCronRequest(req);
  if (!authResult.authorized) {
    return res.status(authResult.status).json({
      ok: false,
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      durationMs: 0,
      errors: [authResult.error || "Unauthorized"],
    });
  }

  const timer = createCronTimer();
  const now = new Date();
  const errors: string[] = [];
  let processed = 0;
  let sent = 0;
  let failed = 0;
  let skipped = 0;

  try {
    // Fetch all active schedules with org branding
    const schedules = await withPgClient(async client => {
      const result = await client.query<ScheduleRow>(
        `SELECT
           rs.*,
           o.name as org_name,
           os.logo_url,
           os.brand_primary_color,
           os.brand_secondary_color,
           os.email_from_name,
           os.email_reply_to
         FROM report_schedules rs
         JOIN orgs o ON rs.org_id = o.org_id
         LEFT JOIN org_settings os ON rs.org_id = os.org_id
         WHERE rs.is_active = true`
      );
      return result.rows;
    });

    logger.info("Processing schedules", {
      context: { total: schedules.length },
    });

    for (const schedule of schedules) {
      processed++;

      // Check if schedule is due
      if (!isScheduleDue(schedule, now)) {
        skipped++;
        continue;
      }

      // Check cooldown (don't send more than once per period)
      if (schedule.last_sent_at) {
        const lastSent = new Date(schedule.last_sent_at);
        const hoursSince =
          (now.getTime() - lastSent.getTime()) / (1000 * 60 * 60);

        const minHours =
          schedule.frequency === "daily"
            ? 20
            : schedule.frequency === "weekly"
              ? 144
              : 600;

        if (hoursSince < minHours) {
          skipped++;
          continue;
        }
      }

      // Create job record
      const job = await createJob({
        orgId: schedule.org_id,
        kind: "scheduled_report",
        refId: schedule.id,
        payload: { format: schedule.format, recipients: schedule.recipients },
      });

      try {
        // Update job to running
        await updateJobStatus({
          jobId: job.id,
          orgId: schedule.org_id,
          status: "running",
        });

        // Generate report
        const report = await generateReportContent(
          schedule.org_id,
          schedule.format,
          logger
        );
        if (!report) {
          throw new Error("Failed to generate report");
        }

        // Get highlights for email
        const highlights = await getReportHighlights(schedule.org_id);

        // Build branding
        const branding: OrgBranding = {
          logo_url: schedule.logo_url,
          brand_primary_color: schedule.brand_primary_color,
          org_name: schedule.org_name || "Your Organization",
        };

        const appUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://app.funnellift.ai";

        // Generate email content
        const emailHtml = generateScheduledReportEmail({
          scheduleName: schedule.name || `${schedule.frequency} report`,
          format: schedule.format,
          frequency: schedule.frequency,
          reportDate: now.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          }),
          recipientEmail: schedule.recipients[0] || "",
          branding,
          reportHighlights: highlights,
          dashboardUrl: `${appUrl}/dashboard`,
          unsubscribeUrl: `${appUrl}/unsubscribe?schedule=${schedule.id}`,
        });

        const emailText = generateScheduledReportEmailText({
          scheduleName: schedule.name || `${schedule.frequency} report`,
          format: schedule.format,
          frequency: schedule.frequency,
          reportDate: now.toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          }),
          recipientEmail: schedule.recipients[0] || "",
          branding,
          reportHighlights: highlights,
          dashboardUrl: `${appUrl}/dashboard`,
          unsubscribeUrl: `${appUrl}/unsubscribe?schedule=${schedule.id}`,
        });

        // Send email via Resend
        const resendApiKey = process.env.RESEND_API_KEY;
        if (!resendApiKey) {
          throw new Error("RESEND_API_KEY not configured");
        }

        // Use org-specific email settings if available
        const defaultFromEmail =
          process.env.EMAIL_FROM || "reports@funnellift.ai";
        const fromName = schedule.email_from_name || branding.org_name;
        const fromAddress = `${fromName} <${defaultFromEmail}>`;

        const emailPayload: Record<string, unknown> = {
          from: fromAddress,
          to: schedule.recipients,
          subject: `${schedule.name || "Your Report"} - ${now.toLocaleDateString()}`,
          html: emailHtml,
          text: emailText,
          attachments: [
            {
              filename: report.filename,
              content: report.content,
            },
          ],
        };

        // Add custom reply-to if configured
        if (schedule.email_reply_to) {
          emailPayload.reply_to = schedule.email_reply_to;
        }

        const emailResponse = await withResendRetry(
          () =>
            fetch("https://api.resend.com/emails", {
              method: "POST",
              headers: {
                Authorization: `Bearer ${resendApiKey}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify(emailPayload),
            }),
          { logger }
        );

        if (!emailResponse.ok) {
          const errorText = await emailResponse.text();
          throw new Error(`Email send failed: ${errorText}`);
        }

        // Log to export_history
        await withPgClient(async client => {
          await client.query(
            `INSERT INTO export_history
             (org_id, schedule_id, format, recipients, status, sent_at, file_size_bytes)
             VALUES ($1, $2, $3, $4, 'sent', NOW(), $5)`,
            [
              schedule.org_id,
              schedule.id,
              schedule.format,
              schedule.recipients,
              Buffer.from(report.content, "base64").length,
            ]
          );

          // Update last_sent_at
          await client.query(
            `UPDATE report_schedules SET last_sent_at = NOW() WHERE id = $1`,
            [schedule.id]
          );
        });

        await updateJobStatus({
          jobId: job.id,
          orgId: schedule.org_id,
          status: "success",
          payloadPatch: {
            emailSent: true,
            recipientCount: schedule.recipients.length,
          },
        });

        sent++;
        logger.info("Report sent", {
          context: {
            scheduleId: schedule.id,
            recipients: schedule.recipients.length,
          },
        });
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : "Unknown error";
        errors.push(`Schedule ${schedule.id}: ${errorMsg}`);
        failed++;

        // Log failure to export_history
        await withPgClient(async client => {
          await client.query(
            `INSERT INTO export_history
             (org_id, schedule_id, format, recipients, status, error_message)
             VALUES ($1, $2, $3, $4, 'failed', $5)`,
            [
              schedule.org_id,
              schedule.id,
              schedule.format,
              schedule.recipients,
              errorMsg,
            ]
          );
        });

        await updateJobStatus({
          jobId: job.id,
          orgId: schedule.org_id,
          status: "error",
          errorMessage: errorMsg,
        });

        logger.error("Schedule processing failed", error as Error, {
          context: { scheduleId: schedule.id },
        });
      }
    }

    timer.logComplete("scheduled_reports", {
      processed,
      sent,
      failed,
      skipped,
    });

    return res.status(200).json({
      ok: failed === 0,
      processed,
      sent,
      failed,
      skipped,
      durationMs: timer.getResult().durationMs,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    logger.error("Cron handler failed", error as Error);

    return res.status(500).json({
      ok: false,
      processed,
      sent,
      failed,
      skipped,
      durationMs: timer.getResult().durationMs,
      errors: [errorMsg],
    });
  }
}
