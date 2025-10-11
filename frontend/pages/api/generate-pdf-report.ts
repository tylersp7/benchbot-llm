import { NextApiRequest, NextApiResponse } from "next";
import jsPDF from "jspdf";
import { readFileSync } from "fs";
import path from "path";
import {
  drawHeaderBand,
  sectionHeader,
  renderTable,
  textBlock,
  addPageIfNeeded,
  applyFooter,
  drawDivider,
  COLORS,
  PAGE,
  FONTS,
  renderCallout,
  renderKpiTable,
  BACKGROUNDS,
  setFont,
} from "../../lib/pdf-layout";
import {
  adaptReportToV2,
  formatMetricValue,
  ClientReportV2,
  DEFAULT_BRAND,
  ForecastDTO,
} from "../../lib/report-dto";

const FONT_REGULAR_PATH = "@fontsource/noto-sans/files/noto-sans-latin-400-normal.ttf";
const FONT_BOLD_PATH = "@fontsource/noto-sans/files/noto-sans-latin-700-normal.ttf";
const FONT_REGULAR_FALLBACK = "next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf";

let cachedFonts: { regular?: string; bold?: string } = {};

function registerNotoSans(doc: jsPDF) {
  if (!cachedFonts.regular) {
    let regularPath: string;
    try {
      regularPath = require.resolve(FONT_REGULAR_PATH);
    } catch {
      regularPath = require.resolve(FONT_REGULAR_FALLBACK);
    }
    cachedFonts.regular = readFileSync(path.resolve(regularPath), "base64");
  }

  if (!cachedFonts.bold) {
    let boldPath: string;
    try {
      boldPath = require.resolve(FONT_BOLD_PATH);
      cachedFonts.bold = readFileSync(path.resolve(boldPath), "base64");
    } catch {
      // Fallback: reuse regular weight when bold is unavailable
      cachedFonts.bold = cachedFonts.regular;
    }
  }

  doc.addFileToVFS("NotoSans-Regular.ttf", cachedFonts.regular!);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", cachedFonts.bold!);
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setFont("NotoSans", "normal");
}

function stripMarkdown(value: string | undefined): string {
  if (!value) return "";
  return value
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/[_`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function renderExecutiveSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const summary = report.ai?.executive_summary;
  const interpretation = stripMarkdown(report.interpretation);

  const bulletPoints = summary?.what_happened?.map(stripMarkdown) ?? [];
  const bodyText =
    summary?.efficiency || summary?.interpretation || interpretation || "";

  if (bulletPoints.length === 0 && !bodyText) {
    return y;
  }

  y = renderCallout(doc, y, {
    title: "Executive Summary",
    icon: "💡",
    body: stripMarkdown(bodyText),
    bullets: bulletPoints.map(text => stripMarkdown(text)),
    background: BACKGROUNDS.info,
    borderColor: COLORS.primary,
  });

  return drawDivider(doc, y);
}

function renderInsights(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const insights = report.insights ?? [];
  if (!insights.length) return y;

  y = renderCallout(doc, y, {
    title: "Key Insights",
    icon: "📊",
    bullets: insights.map(stripMarkdown),
    background: BACKGROUNDS.accent,
    borderColor: COLORS.primary,
  });

  return drawDivider(doc, y);
}

function renderMetricsTable(doc: jsPDF, report: ClientReportV2, y: number): number {
  if (!Array.isArray(report.high_level) || report.high_level.length === 0) {
    return y;
  }

  y = sectionHeader(doc, "Key Performance Metrics", y, {
    subtitle: "Current vs previous period with direction of travel",
  });

  const rows = report.high_level.map(metric => {
    const change =
      metric.pct_change === null || metric.pct_change === undefined
        ? null
        : metric.pct_change;
    return {
      metric: metric.label,
      current: formatMetricValue(metric.label, metric.current),
      previous: formatMetricValue(metric.label, metric.previous),
      changeLabel:
        change === null ? "—" : `${change >= 0 ? "+" : ""}${change.toFixed(1)}%`,
      changeValue: change,
      trend: metric.trend_direction ?? "flat",
    };
  });

  y = renderKpiTable(doc, rows, y + 4);

  return drawDivider(doc, y);
}

function renderSpendChange(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.spend_change_analysis?.length) {
    return y;
  }

  const bullets = report.spend_change_analysis.map(reason =>
    [
      reason.reason,
      reason.likelihood ? `Likelihood: ${reason.likelihood}` : undefined,
      reason.details,
    ]
      .filter(Boolean)
      .join(" — ")
  );

  y = renderCallout(doc, y, {
    title: "Spend Change Analysis",
    icon: "💰",
    bullets,
    background: BACKGROUNDS.accent,
    borderColor: COLORS.primary,
  });

  return drawDivider(doc, y);
}

function renderDataWarnings(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const warnings = report.data_warnings ?? [];
  if (warnings.length === 0) return y;

  const bullets = warnings.map(warning => {
    const severity = warning.severity ? `[${warning.severity.toUpperCase()}] ` : "";
    const affected =
      warning.affected_metrics?.length ? ` (Affects: ${warning.affected_metrics.join(", ")})` : "";
    return `${severity}${warning.message}${affected}`;
  });

  y = renderCallout(doc, y, {
    title: "Data Quality Alerts",
    icon: "⚠️",
    bullets,
    background: [255, 247, 237],
    borderColor: COLORS.warning,
    footnote: "Check source platforms for tracking issues or reconcile anomalies before presenting.",
  });

  return drawDivider(doc, y);
}

function renderRecommendations(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.recommendations?.length) {
    return y;
  }

  y = sectionHeader(doc, "Strategic Recommendations", y, {
    subtitle: "Prioritized opportunities with confidence signals",
  });

  const numberIcons = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣"];

  report.recommendations.forEach((rec, index) => {
    const icon = numberIcons[index] ?? "🔹";
    const actions = rec.actions?.map(action => action.trim()).filter(Boolean) ?? [];
    const bullets = actions.length > 0 ? actions : rec.success_metric ? [rec.success_metric] : [];
    const confidence =
      typeof rec.confidence === "number"
        ? `Confidence: ${(
            rec.confidence > 1 ? rec.confidence : rec.confidence * 100
          ).toFixed(0)}%`
        : undefined;

    y = renderCallout(doc, y, {
      title: `${rec.title || actions[0] || "Recommendation"}${rec.horizon ? ` (${rec.horizon})` : ""}`,
      icon,
      bullets,
      body: confidence,
      footnote: rec.success_metric ? `Target: ${rec.success_metric}` : undefined,
      background: BACKGROUNDS.neutral,
      borderColor: COLORS.primary,
    });
  });

  return drawDivider(doc, y);
}

function renderAnalystNotes(doc: jsPDF, report: ClientReportV2, y: number): number {
  if (!report.analyst_notes) return y;

  y = sectionHeader(doc, "Analyst Notes", y);
  y = renderCallout(doc, y, {
    title: "Analyst Commentary",
    icon: "🧾",
    body: stripMarkdown(report.analyst_notes),
    background: BACKGROUNDS.neutral,
    borderColor: COLORS.muted,
  });

  return drawDivider(doc, y);
}

function renderMethodology(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.methodology?.length) {
    return y;
  }

  const bullets = report.methodology.map(note =>
    [note.title, note.description, note.reference]
      .filter(Boolean)
      .map(value => stripMarkdown(String(value)))
      .join(" — ")
  );

  y = sectionHeader(doc, "Methodology Snapshot", y);
  y = renderCallout(doc, y, {
    title: "How Metrics Are Calculated",
    icon: "🧮",
    bullets,
    background: BACKGROUNDS.neutral,
    borderColor: COLORS.muted,
  });

  return drawDivider(doc, y);
}

function renderConfidenceSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const entries = Object.entries(report.confidence);
  if (!entries.length) return y;

  const averageScore =
    entries.reduce((total, [, entry]) => total + entry.score, 0) / entries.length;

  y = sectionHeader(doc, "Confidence Summary", y, {
    subtitle: `Average confidence score ${averageScore.toFixed(0)} across ${entries.length} metrics`,
  });

  y = renderCallout(doc, y, {
    title: "Highlights",
    icon: "🛡️",
    bullets: entries
      .slice(0, 3)
      .map(([metric, entry]) => `${metric}: ${entry.band} (${entry.score.toFixed(0)})`),
    background: BACKGROUNDS.accent,
    borderColor: COLORS.primary,
  });

  const rows = entries.map(([metric, entry]) => [
    metric,
    entry.band.toUpperCase(),
    entry.score.toFixed(0),
    entry.factors.join("; ") || "—",
  ]);

  y = renderTable(doc, {
    startY: y,
    columns: [
      { label: "Metric", width: 55 },
      { label: "Level", width: 35 },
      { label: "Score", width: 30, align: "right" },
      { label: "Drivers", width: 70 },
    ],
    rows,
    zebra: true,
  });

  return y + 6;
}

function renderForecastBlocks(
  doc: jsPDF,
  forecast: ForecastDTO,
  y: number
): number {
  y = addPageIfNeeded(doc, y, 16);
  setFont(doc, FONTS.h3, "bold");
  doc.text(
    `${forecast.metric} Forecast (${forecast.horizon_days}-day horizon)`,
    PAGE.marginX,
    y
  );
  y += 10;

  forecast.blocks.forEach((block, index) => {
    const icon = block.title.toLowerCase().includes("driver")
      ? "🔍"
      : block.title.toLowerCase().includes("monitor")
        ? "🛎️"
        : "🔮";

    y = renderCallout(doc, y, {
      title: block.title,
      icon,
      body: block.summary ?? undefined,
      bullets: block.bullets ?? [],
      background: BACKGROUNDS.info,
      borderColor: COLORS.primary,
    });

    if (block.table) {
      y = renderTable(doc, {
        startY: y,
        columns: block.table.headers.map((header, idx) => ({
          label: header,
          align: block.table?.columnAlign?.[idx],
        })),
        rows: block.table.rows,
        zebra: true,
      });
    }

    if (block.caption) {
      doc.setFontSize(FONTS.small);
      doc.setTextColor(...COLORS.muted);
      const captionResult = textBlock(
        doc,
        block.caption,
        PAGE.marginX,
        y,
        PAGE.width - PAGE.marginX * 2
      );
      y = captionResult.y + 4;
      doc.setTextColor(...COLORS.text);
    }
  });

  return drawDivider(doc, y);
}

function renderForecasting(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.forecasts?.length) return y;

  y = sectionHeader(doc, "Forecasting Insights", y);

  report.forecasts.forEach(forecast => {
    y = renderForecastBlocks(doc, forecast, y);
  });

  return y;
}

export async function buildPdfBuffer(report: ClientReportV2): Promise<Buffer> {
  const doc = new jsPDF();
  registerNotoSans(doc);
  setFont(doc, FONTS.body);
  doc.setTextColor(...COLORS.text);

  const brandColor = report.pdf_meta?.brandColor ?? DEFAULT_BRAND;
  drawHeaderBand(doc, report, brandColor);

  let y = 48;
  y = renderExecutiveSummary(doc, report, y);
  y = renderInsights(doc, report, y);
  y = renderMetricsTable(doc, report, y);
  y = renderSpendChange(doc, report, y);
  y = renderForecasting(doc, report, y);
  y = renderRecommendations(doc, report, y);
  y = renderConfidenceSummary(doc, report, y);
  y = renderDataWarnings(doc, report, y);
  y = renderAnalystNotes(doc, report, y);
  y = renderMethodology(doc, report, y);

  applyFooter(doc, report.pdf_meta?.footerTagline);

  const pdfOutput = doc.output("arraybuffer");
  return Buffer.from(pdfOutput);
}

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { report } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    const reportV2 = adaptReportToV2(report);

    return buildPdfBuffer(reportV2)
      .then(buffer =>
        res.status(200).json({
          success: true,
          pdf: buffer.toString("base64"),
          filename: `${reportV2.client_name.replace(/\s+/g, "_")}_Report_${new Date().toISOString().split("T")[0]}.pdf`,
        })
      )
      .catch(error => {
        console.error("PDF generation error:", error);
        res.status(500).json({ error: "Failed to generate PDF" });
      });
  } catch (error) {
    console.error("PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate PDF" });
  }
}
