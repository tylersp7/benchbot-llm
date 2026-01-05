/**
 * Mobile PDF Generation API
 *
 * Generates a compact, mobile-optimized PDF report with:
 * - A5 page size for better mobile viewing
 * - Simplified metrics table (3 columns instead of 5)
 * - Reduced section complexity
 * - QR code linking to full web report
 *
 * @route POST /api/generate-pdf-report-mobile
 */

import type { NextApiRequest, NextApiResponse } from "next";
import jsPDF from "jspdf";
import { readFileSync, existsSync } from "fs";
import path from "path";
import {
  MOBILE_PAGE,
  MOBILE_COLORS,
  MOBILE_FONTS,
  MOBILE_BACKGROUNDS,
  setMobileFont,
  mobileAddPageIfNeeded,
  mobileSectionHeader,
  renderMobileCallout,
  renderMobileKpiTable,
  drawMobileHeaderBand,
  drawQrCodeSection,
  applyMobileFooter,
  drawMobileDivider,
  MobileKpiRow,
} from "../../lib/pdf-layout-mobile";
import {
  adaptReportToV2,
  formatMetricValue,
  ClientReportV2,
} from "../../lib/report-dto";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "../../lib/server/auth";
import { requireAccess, logAudit } from "../../lib/server/authz";
import { withPgClient } from "../../lib/server/db";
import { canAccessFeature, getUpgradeCTA } from "../../lib/server/tier-limits";

const FONT_REGULAR_MODULE = path.join(
  process.cwd(),
  "node_modules",
  "@fontsource",
  "noto-sans",
  "files",
  "noto-sans-latin-400-normal.ttf"
);
const FONT_BOLD_MODULE = path.join(
  process.cwd(),
  "node_modules",
  "@fontsource",
  "noto-sans",
  "files",
  "noto-sans-latin-700-normal.ttf"
);
const FONT_REGULAR_FALLBACK_MODULE = path.join(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "compiled",
  "@vercel",
  "og",
  "noto-sans-v27-latin-regular.ttf"
);

const FONT_REGULAR_PUBLIC = path.join(
  process.cwd(),
  "public",
  "fonts",
  "NotoSans-Regular.ttf"
);
const FONT_BOLD_PUBLIC = path.join(
  process.cwd(),
  "public",
  "fonts",
  "NotoSans-Bold.ttf"
);

function loadFontSource(candidates: string[]): string {
  for (const candidate of candidates) {
    try {
      if (candidate.endsWith(".ttf") && existsSync(candidate)) {
        return readFileSync(candidate, "base64");
      }
    } catch {
      // try next candidate
    }
  }

  throw new Error(
    `Unable to load font from candidates: ${candidates.join(", ")}`
  );
}

const cachedFonts: { regular?: string; bold?: string } = {};

function registerNotoSans(doc: jsPDF) {
  if (!cachedFonts.regular) {
    cachedFonts.regular = loadFontSource([
      FONT_REGULAR_MODULE,
      FONT_REGULAR_PUBLIC,
      FONT_REGULAR_FALLBACK_MODULE,
    ]);
  }

  if (!cachedFonts.bold) {
    cachedFonts.bold = loadFontSource([
      FONT_BOLD_MODULE,
      FONT_BOLD_PUBLIC,
      FONT_REGULAR_FALLBACK_MODULE,
    ]);
  }

  doc.addFileToVFS("NotoSans-Regular.ttf", cachedFonts.regular!);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", cachedFonts.bold!);
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setFont("NotoSans", "normal");
}

function sanitizeText(value: string | undefined | null): string {
  if (!value) return "";

  let cleaned = value.normalize("NFC");

  // Remove control characters
  cleaned = cleaned
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "")
    .replace(/\uFFFD/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2028\u2029]/g, " ")
    .replace(/[\r\n\t]+/g, " ");

  // Remove markdown formatting
  cleaned = cleaned
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\*(.*?)\*/g, "$1")
    .replace(/__(.*?)__/g, "$1")
    .replace(/_(.*?)_/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/~~(.*?)~~/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  return cleaned.replace(/\s+/g, " ").trim();
}

const COST_METRICS = new Set(["CPL", "CPA", "CPC", "CPM"]);
const normalizeZero = (value: number, epsilon = 1e-6) =>
  Math.abs(value) < epsilon ? 0 : value;

const fmtPercent = (value?: number | null) => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "-";
  }
  const normalized = normalizeZero(value);
  if (normalized === 0) return "0%";
  const sign = normalized > 0 ? "+" : "";
  return `${sign}${(normalized * 100).toFixed(1)}%`;
};

function renderMobileExecutiveSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const summary = report.ai?.executive_summary;
  const interpretation = sanitizeText(report.interpretation);

  const bulletPoints =
    summary?.what_happened?.map(sanitizeText).slice(0, 3) ?? [];
  const body = sanitizeText(
    summary?.efficiency || summary?.interpretation || interpretation
  );

  if (bulletPoints.length === 0 && !body) {
    return y;
  }

  y = renderMobileCallout(doc, y, {
    title: "Summary",
    body: body || undefined,
    bullets: bulletPoints,
    background: MOBILE_BACKGROUNDS.info,
    borderColor: MOBILE_COLORS.info,
  });

  return drawMobileDivider(doc, y);
}

function renderMobileMetricsTable(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!Array.isArray(report.high_level) || report.high_level.length === 0) {
    return y;
  }

  y = mobileSectionHeader(doc, "Key Metrics", y);

  // Take top 8 metrics for mobile (avoid scrolling)
  const topMetrics = report.high_level.slice(0, 8);

  const rows: MobileKpiRow[] = topMetrics.map(metric => {
    const suppressValues = metric.suppressed ?? false;
    const isGatheringData =
      metric.readiness === "gathering" && metric.current === 0;

    let currentDisplay = suppressValues
      ? "N/A"
      : isGatheringData
        ? "-"
        : formatMetricValue(metric.label, metric.current);

    // Handle zero cost metrics
    if (
      COST_METRICS.has(metric.label) &&
      normalizeZero(metric.current ?? 0) === 0 &&
      !suppressValues
    ) {
      currentDisplay = "N/A";
    }

    const changeValue =
      suppressValues ||
      metric.pct_change === null ||
      metric.pct_change === undefined
        ? null
        : normalizeZero(metric.pct_change);

    return {
      metric: metric.label,
      current: currentDisplay,
      change: suppressValues ? "N/A" : fmtPercent(metric.pct_change),
      changeValue,
      trend: suppressValues ? "flat" : (metric.trend_direction ?? "flat"),
    };
  });

  y = renderMobileKpiTable(doc, rows, y + 2);

  return drawMobileDivider(doc, y);
}

function renderMobileInsights(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const insights = report.insights ?? [];
  if (!insights.length) return y;

  // Only show top 3 insights on mobile
  const topInsights = insights.slice(0, 3).map(sanitizeText);

  y = renderMobileCallout(doc, y, {
    title: "Key Insights",
    bullets: topInsights,
    background: MOBILE_BACKGROUNDS.accent,
    borderColor: MOBILE_COLORS.primary,
  });

  return drawMobileDivider(doc, y);
}

function renderMobileRecommendations(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.recommendations?.length) {
    return y;
  }

  y = mobileSectionHeader(doc, "Recommendations", y);

  // Only top 3 recommendations for mobile
  const topRecs = report.recommendations.slice(0, 3);
  const numberIcons = ["1.", "2.", "3."];

  topRecs.forEach((rec, index) => {
    const icon = numberIcons[index] ?? "-";
    const title = sanitizeText(
      rec.title || rec.actions?.[0] || "Recommendation"
    );
    const actions = rec.actions?.slice(0, 2).map(sanitizeText) ?? [];

    y = renderMobileCallout(doc, y, {
      title: `${icon} ${title}`,
      bullets: actions.length > 0 ? actions : undefined,
      background: MOBILE_BACKGROUNDS.neutral,
      borderColor: MOBILE_COLORS.primary,
    });
  });

  return drawMobileDivider(doc, y);
}

function renderMobileForecastSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.forecasts?.length) return y;

  y = mobileSectionHeader(doc, "Forecast Preview", y);

  // Show simplified forecast info for top 2 metrics
  const topForecasts = report.forecasts.slice(0, 2);

  topForecasts.forEach(forecast => {
    const mainBlock = forecast.blocks?.[0];
    if (!mainBlock) return;

    const bullets = mainBlock.bullets?.slice(0, 2).map(sanitizeText) ?? [];

    y = renderMobileCallout(doc, y, {
      title: `${forecast.metric} (${forecast.horizon_days}d)`,
      body: sanitizeText(mainBlock.summary),
      bullets: bullets.length > 0 ? bullets : undefined,
      background: MOBILE_BACKGROUNDS.info,
      borderColor: MOBILE_COLORS.info,
    });
  });

  return drawMobileDivider(doc, y);
}

export async function buildMobilePdfBuffer(
  report: ClientReportV2,
  webReportUrl: string,
  brandingSettings?: {
    logo_url: string | null;
    brand_primary_color: string | null;
  }
): Promise<Buffer> {
  // Create A5-sized document for mobile
  const doc = new jsPDF({
    format: [MOBILE_PAGE.width, MOBILE_PAGE.height],
    unit: "mm",
  });

  registerNotoSans(doc);
  setMobileFont(doc, MOBILE_FONTS.body);
  doc.setTextColor(...MOBILE_COLORS.text);

  await drawMobileHeaderBand(
    doc,
    report,
    brandingSettings?.brand_primary_color
  );

  let y = 34;

  // Render simplified sections
  y = renderMobileExecutiveSummary(doc, report, y);
  y = renderMobileInsights(doc, report, y);
  y = renderMobileMetricsTable(doc, report, y);
  y = renderMobileForecastSummary(doc, report, y);
  y = renderMobileRecommendations(doc, report, y);

  // QR code section linking to full report
  y = drawQrCodeSection(doc, y, webReportUrl);

  // Note about full report
  y = mobileAddPageIfNeeded(doc, y, 12);
  setMobileFont(doc, MOBILE_FONTS.small);
  doc.setTextColor(...MOBILE_COLORS.muted);
  const noteLines = doc.splitTextToSize(
    "This is a simplified mobile report. View the full interactive report online for detailed charts, drill-down analysis, and complete forecasting insights.",
    MOBILE_PAGE.width - MOBILE_PAGE.marginX * 2
  );
  doc.text(noteLines, MOBILE_PAGE.width / 2, y, { align: "center" });
  doc.setTextColor(...MOBILE_COLORS.text);

  applyMobileFooter(doc, report.pdf_meta?.footerTagline);

  const pdfOutput = doc.output("arraybuffer");
  return Buffer.from(pdfOutput);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  let auth;
  try {
    auth = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(auth, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  try {
    // Check if org can export reports
    const { allowed, reason } = await canAccessFeature(auth.orgId, "reports");
    if (!allowed) {
      const cta = getUpgradeCTA("reports");
      return res.status(403).json({
        error: reason,
        upgrade: {
          title: cta.title,
          description: cta.description,
          targetTier: cta.targetTier,
        },
      });
    }

    const { report, webReportUrl } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    validateOrgScopedRequest(report, auth);

    // Default web report URL if not provided
    const fullReportUrl =
      webReportUrl ||
      `https://app.funnellift.ai/reports/${report.report_id || "latest"}`;

    // Fetch branding settings for the organization
    let brandingSettings: {
      logo_url: string | null;
      brand_primary_color: string | null;
    } = {
      logo_url: null,
      brand_primary_color: null,
    };
    try {
      const orgSettings = await withPgClient(async client => {
        const result = await client.query(
          `SELECT logo_url, brand_primary_color FROM org_settings WHERE org_id = $1`,
          [auth.orgId]
        );
        return result.rows[0];
      });
      if (orgSettings) {
        brandingSettings = {
          logo_url: orgSettings.logo_url,
          brand_primary_color: orgSettings.brand_primary_color,
        };
      }
    } catch (dbError) {
      console.error(
        "Failed to fetch org branding settings for mobile PDF:",
        dbError
      );
    }

    const reportV2 = adaptReportToV2(report);
    const buffer = await buildMobilePdfBuffer(
      reportV2,
      fullReportUrl,
      brandingSettings
    );
    const filename = `${(reportV2.client_name ?? "FunnelLift")
      .replace(/\s+/g, "_")
      .replace(/[^A-Za-z0-9_]/g, "")}_Mobile_Report_${
      new Date().toISOString().split("T")[0]
    }.pdf`;

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "report.download",
      resource: "report",
      refId: reportV2.report_id ?? undefined,
      meta: {
        format: "pdf-mobile",
        filename,
      },
    });

    return res.status(200).json({
      success: true,
      pdf: buffer.toString("base64"),
      filename,
    });
  } catch (error) {
    console.error("Mobile PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate mobile PDF" });
  }
}
