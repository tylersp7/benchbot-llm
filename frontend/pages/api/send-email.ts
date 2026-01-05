import type { NextApiRequest, NextApiResponse } from "next";
import { createLogger } from "../../lib/logger";
import type { Logger } from "../../lib/logger";
import { withResendRetry } from "../../lib/email/resend-retry";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

type MetricSnapshot = {
  current?: number | string;
  previous?: number | string;
  change?: number | string;
  trend?: string;
};

interface ReportPayload {
  client_name?: string;
  clientName?: string;
  executive_summary?: string;
  insights?: Array<string | { summary?: string }>;
  recommendations?: Array<string | { summary?: string }>;
  metrics?: Record<string, MetricSnapshot>;
  [key: string]: unknown;
}

interface EmailRequestBody {
  to?: string;
  report?: ReportPayload;
  sendCopy?: boolean;
}

interface ResendAttachment {
  filename: string;
  content: string;
}

interface ResendEmailPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
  attachments?: ResendAttachment[];
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sanitizeListItem = (value: string): string =>
  value
    .replace(/#{1,6}\s*/g, "")
    .replace(/key insights:?/gi, "")
    .replace(/strategic recommendations?:?/gi, "")
    .replace(/recommendations?:?/gi, "")
    .trim();

const extractBulletItems = (
  items: ReportPayload["insights"] | ReportPayload["recommendations"]
): string[] => {
  if (!items) return [];
  const normalized = Array.isArray(items) ? items : [items];
  return normalized
    .map(item => {
      const content = typeof item === "string" ? item : (item?.summary ?? "");
      return sanitizeListItem(content);
    })
    .filter(Boolean);
};

const formatInsights = (insights: ReportPayload["insights"]): string =>
  extractBulletItems(insights)
    .map(text => `<li style="margin: 10px 0; line-height: 1.6;">${text}</li>`)
    .join("");

const formatRecommendations = (
  recommendations: ReportPayload["recommendations"]
): string =>
  extractBulletItems(recommendations)
    .map(text => `<li style="margin: 10px 0; line-height: 1.6;">${text}</li>`)
    .join("");

const parseNumeric = (value: number | string | undefined): number => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[$,%]/g, ""));
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const formatMetricValue = (
  value: number | string | undefined,
  metricName: string
): string => {
  if (value === undefined || value === null) return "—";

  const currencyMetrics = ["Spend", "CPL", "CPA", "Cost", "CPC", "CPM"];
  const percentageMetrics = ["CTR", "CVR"];

  if (typeof value === "number") {
    if (currencyMetrics.some(metric => metricName.includes(metric))) {
      return `$${value.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    if (percentageMetrics.some(metric => metricName.includes(metric))) {
      return `${(value * 100).toFixed(1)}%`;
    }
    return value.toLocaleString();
  }

  return String(value);
};

const computeChange = (
  changeValue: number | string | undefined,
  current: number | string | undefined,
  previous: number | string | undefined
): { numeric: number; display: string } => {
  if (typeof changeValue === "string" && changeValue.includes("%")) {
    const parsed = parseFloat(changeValue.replace(/[%+]/g, ""));
    return {
      numeric: Number.isFinite(parsed) ? parsed : 0,
      display: changeValue,
    };
  }

  if (typeof changeValue === "number" && Number.isFinite(changeValue)) {
    const sign = changeValue >= 0 ? "+" : "";
    return {
      numeric: changeValue,
      display: `${sign}${changeValue.toFixed(1)}%`,
    };
  }

  const currentNum = parseNumeric(current);
  const previousNum = parseNumeric(previous);

  if (previousNum === 0) {
    if (currentNum > 0) {
      return { numeric: 100, display: "+100.0%" };
    }
    return { numeric: 0, display: "0.0%" };
  }

  const calculated = ((currentNum - previousNum) / previousNum) * 100;
  if (!Number.isFinite(calculated)) {
    return { numeric: 0, display: "N/A" };
  }

  const sign = calculated >= 0 ? "+" : "";
  return { numeric: calculated, display: `${sign}${calculated.toFixed(1)}%` };
};

const formatMetricsTable = (metrics: ReportPayload["metrics"]): string => {
  if (!metrics) return "";

  const rows = Object.entries(metrics)
    .filter(([key]) => key !== "summary" && key !== "date")
    .map(([key, snapshot]) => {
      if (!snapshot || typeof snapshot !== "object") return "";

      const changeData = computeChange(
        snapshot.change,
        snapshot.current,
        snapshot.previous
      );
      const changeColor = changeData.numeric >= 0 ? "#10b981" : "#ef4444";

      return `
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">${key}</td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">
            ${formatMetricValue(snapshot.current, key)}
          </td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee;">
            ${formatMetricValue(snapshot.previous, key)}
          </td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; color: ${changeColor}; font-weight: bold;">
            ${changeData.display}
          </td>
        </tr>`;
    })
    .join("");

  if (!rows) return "";

  return `
    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
      <thead>
        <tr style="background-color: #f4f4f4;">
          <th style="padding: 12px; text-align: left; border-bottom: 2px solid #ddd;">Metric</th>
          <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Current</th>
          <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Previous</th>
          <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Change</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>`;
};

const buildEmailHtml = (
  clientName: string,
  report: ReportPayload,
  logger: Logger
): string => {
  const formattedInsights = formatInsights(report.insights);
  const formattedRecommendations = formatRecommendations(
    report.recommendations
  );
  const metricsTable = formatMetricsTable(report.metrics);

  logger.info("Building email HTML content", {
    context: {
      hasInsights: Boolean(formattedInsights),
      hasRecommendations: Boolean(formattedRecommendations),
      hasMetrics: Boolean(metricsTable),
    },
  });

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${clientName} - Weekly Performance Report</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; margin-bottom: 30px;">
    <h1 style="margin: 0; font-size: 28px;">Weekly Performance Report</h1>
    <p style="margin: 10px 0 0 0; opacity: 0.9;">${clientName}</p>
    <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.8;">Generated on ${new Date().toLocaleDateString(
      "en-US",
      {
        year: "numeric",
        month: "long",
        day: "numeric",
      }
    )}</p>
  </div>

  ${
    report.executive_summary
      ? `
  <div style="background: #e8f5e8; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #28a745;">
    <h2 style="margin-top: 0; color: #495057;">Executive Summary</h2>
    <div style="margin: 0; font-style: italic; line-height: 1.6;">${report.executive_summary}</div>
  </div>`
      : ""
  }

  ${
    metricsTable
      ? `
  <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin-bottom: 30px;">
    <h2 style="margin-top: 0; color: #495057;">Key Performance Metrics</h2>
    ${metricsTable}
  </div>`
      : ""
  }

  ${
    formattedInsights
      ? `
  <div style="background: white; padding: 20px; border: 1px solid #e9ecef; border-radius: 10px; margin-bottom: 30px;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">
        ${formattedInsights}
      </ul>
    </div>
  </div>`
      : ""
  }

  ${
    formattedRecommendations
      ? `
  <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #ffc107;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <ol style="margin: 15px 0; padding-left: 25px;">
        ${formattedRecommendations}
      </ol>
    </div>
  </div>`
      : ""
  }

  <div style="text-align: center; padding: 20px; color: #6c757d; font-size: 14px; border-top: 1px solid #e9ecef;">
    <p style="margin: 10px 0;">
      This report was generated automatically by FunnelLIFT AI<br>
      <a href="https://funnellift.ai" style="color: #667eea; text-decoration: none;">funnellift.ai</a>
    </p>
  </div>
</body>
</html>`;
};

const generatePdfReport = async (
  clientName: string,
  report: ReportPayload,
  logger: Logger
): Promise<Buffer | null> => {
  try {
    const { default: jsPDF } = await import("jspdf");
    const doc = new jsPDF();

    doc.setFontSize(18);
    doc.text(`FunnelLIFT AI Report – ${clientName}`, 105, 20, {
      align: "center",
    });
    doc.setFontSize(11);
    doc.text(`Generated ${new Date().toLocaleString()}`, 105, 28, {
      align: "center",
    });

    let cursorY = 40;

    const addTitle = (title: string) => {
      doc.setFontSize(14);
      doc.setFont("helvetica", "bold");
      doc.text(title, 20, cursorY);
      cursorY += 8;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
    };

    const addParagraph = (text: string) => {
      const lines = doc.splitTextToSize(text, 170);
      doc.text(lines, 20, cursorY);
      cursorY += lines.length * 5 + 4;
    };

    if (report.executive_summary) {
      addTitle("Executive Summary");
      addParagraph(report.executive_summary);
    }

    const metricEntries = Object.entries(report.metrics ?? {}) as Array<
      [string, MetricSnapshot]
    >;
    if (metricEntries.length) {
      addTitle("Key Metrics");
      metricEntries.slice(0, 8).forEach(([name, snapshot]) => {
        const change = computeChange(
          snapshot.change,
          snapshot.current,
          snapshot.previous
        ).display;
        addParagraph(
          `${name}: ${formatMetricValue(snapshot.current, name)} (prev ${formatMetricValue(
            snapshot.previous,
            name
          )}, change ${change})`
        );
      });
    }

    const insights = extractBulletItems(report.insights);
    if (insights.length) {
      addTitle("Insights");
      insights.forEach(item => addParagraph(`• ${item}`));
    }

    const recommendations = extractBulletItems(report.recommendations);
    if (recommendations.length) {
      addTitle("Recommendations");
      recommendations.forEach(item => addParagraph(`• ${item}`));
    }

    const buffer = Buffer.from(doc.output("arraybuffer"));
    logger.info("PDF report generated", {
      context: { byteLength: buffer.byteLength },
    });
    return buffer;
  } catch (error) {
    const err = error as Error;
    logger.warn("PDF generation failed", {
      context: { message: err.message },
    });
    return null;
  }
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const correlationHeader = req.headers["x-correlation-id"];
  const correlationId = Array.isArray(correlationHeader)
    ? correlationHeader[0]
    : correlationHeader;
  const logger = createLogger(correlationId);
  logger.setContext("route", "pages/api/send-email");
  logger.setContext("method", req.method ?? "UNKNOWN");

  if (req.method !== "POST") {
    logger.warn("Unsupported HTTP method received");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "report", "download", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
    logger.setContext("userId", authContext.userId);
    logger.setContext("orgId", authContext.orgId);
    logger.setContext("role", authContext.role ?? "unknown");
  } catch (error) {
    const err = error as { status?: number; message?: string };
    logger.warn("Authorization failed", {
      context: {
        status: err.status ?? 401,
        message: err.message ?? "Unauthorized",
      },
    });
    return res
      .status(err.status ?? 401)
      .json({ success: false, error: err.message ?? "Unauthorized" });
  }

  try {
    const { to, report, sendCopy } = req.body as EmailRequestBody;

    if (!to || !report) {
      logger.warn("Missing required fields", {
        context: { hasTo: Boolean(to), hasReport: Boolean(report) },
      });
      return res.status(400).json({
        success: false,
        error: "Missing required fields: to and report are required",
      });
    }

    if (!emailRegex.test(to)) {
      logger.warn("Invalid email format", { context: { to } });
      return res.status(400).json({
        success: false,
        error: "Invalid email address format",
      });
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey || !resendApiKey.startsWith("re_")) {
      logger.error("Email service not configured");
      return res.status(500).json({
        success: false,
        error: "Email service not configured",
      });
    }

    validateOrgScopedRequest(report as Record<string, unknown>, authContext);

    const clientName =
      report.client_name ?? report.clientName ?? "Your Business";

    const html = buildEmailHtml(clientName, report, logger);
    const pdfBuffer = await generatePdfReport(clientName, report, logger);

    const emailPayload: ResendEmailPayload = {
      from: "FunnelLIFT AI Reports <onboarding@resend.dev>",
      to: [to],
      subject: `📊 Marketing Report for ${clientName}`,
      html,
      attachments: pdfBuffer
        ? [
            {
              filename: `${clientName.replace(/[^a-zA-Z0-9]/g, "_")}_Marketing_Report.pdf`,
              content: pdfBuffer.toString("base64"),
            },
          ]
        : undefined,
    };

    const response = await withResendRetry(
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

    if (!response.ok) {
      const errorText = await response.text();
      logger.error("Primary email send failed", undefined, {
        context: { status: response.status, body: errorText.slice(0, 500) },
      });
      return res.status(502).json({
        success: false,
        error: "Email provider request failed",
        details: errorText,
      });
    }

    const emailResult = (await response.json()) as { id?: string };
    logger.info("Email sent successfully", {
      context: {
        to,
        emailId: emailResult.id,
        hasPdfAttachment: Boolean(pdfBuffer),
      },
    });

    if (sendCopy && process.env.AGENCY_EMAIL) {
      const agencyEmail = process.env.AGENCY_EMAIL;
      const copyPayload: ResendEmailPayload = {
        ...emailPayload,
        to: [agencyEmail],
        subject: `[COPY] ${emailPayload.subject}`,
      };

      const copyResponse = await withResendRetry(
        () =>
          fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(copyPayload),
          }),
        { logger }
      );

      if (!copyResponse.ok) {
        const copyText = await copyResponse.text();
        logger.warn("Copy email failed", {
          context: {
            status: copyResponse.status,
            body: copyText.slice(0, 300),
          },
        });
      } else {
        logger.info("Copy email sent", { context: { agencyEmail } });
      }
    }

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.email",
      resource: "report",
      refId: (report.report_id as string) ?? undefined,
      meta: {
        to,
        sendCopy: Boolean(sendCopy && process.env.AGENCY_EMAIL),
        emailId: emailResult.id ?? null,
        hasPdfAttachment: Boolean(pdfBuffer),
      },
    });

    return res.status(200).json({
      success: true,
      message: "Email sent successfully",
      emailId: emailResult.id,
      hasPdfAttachment: Boolean(pdfBuffer),
    });
  } catch (error) {
    const err = error as Error;
    logger.error("Email sending error", err, {
      context: { stack: err.stack?.slice(0, 500) },
    });

    return res.status(500).json({
      success: false,
      error: "Failed to send email",
      message: err.message,
    });
  }
}
