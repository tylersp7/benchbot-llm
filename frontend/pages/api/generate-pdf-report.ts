
import { NextApiRequest, NextApiResponse } from "next";
import jsPDF from "jspdf";
import { readFileSync, existsSync } from "fs";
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
const FONT_REGULAR_PUBLIC = path.join(process.cwd(), "public", "fonts", "NotoSans-Regular.ttf");
const FONT_BOLD_PUBLIC = path.join(process.cwd(), "public", "fonts", "NotoSans-Bold.ttf");
const FONT_REGULAR_FALLBACK = "next/dist/compiled/@vercel/og/noto-sans-v27-latin-regular.ttf";

function loadFontSource(candidates: string[]): string {
  for (const candidate of candidates) {
    try {
      if (candidate.endsWith(".ttf") && existsSync(candidate)) {
        return readFileSync(candidate, "base64");
      }

      const resolved = require.resolve(candidate);
      return readFileSync(path.resolve(resolved), "base64");
    } catch {
      // try next candidate
    }
  }

  throw new Error(`Unable to load font from candidates: ${candidates.join(", ")}`);
}

const cachedFonts: { regular?: string; bold?: string } = {};

function registerNotoSans(doc: jsPDF) {
  if (!cachedFonts.regular) {
    cachedFonts.regular = loadFontSource([
      FONT_REGULAR_PATH,
      FONT_REGULAR_PUBLIC,
      FONT_REGULAR_FALLBACK,
    ]);
  }

  if (!cachedFonts.bold) {
    cachedFonts.bold = loadFontSource([
      FONT_BOLD_PATH,
      FONT_BOLD_PUBLIC,
      FONT_REGULAR_FALLBACK,
    ]);
  }

  doc.addFileToVFS("NotoSans-Regular.ttf", cachedFonts.regular!);
  doc.addFont("NotoSans-Regular.ttf", "NotoSans", "normal");
  doc.addFileToVFS("NotoSans-Bold.ttf", cachedFonts.bold!);
  doc.addFont("NotoSans-Bold.ttf", "NotoSans", "bold");
  doc.setFont("NotoSans", "normal");
}

/**
 * Sanitize text for PDF rendering
 * Removes markdown, control characters, and problematic Unicode that may not render correctly
 *
 * SECURITY: Prevents XSS via markdown links and control character injection
 * PERFORMANCE: Single-pass string processing with Unicode normalization
 *
 * @param value - Text to sanitize (may be undefined)
 * @returns Clean, PDF-safe text string
 */
const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#\d+|#x[a-f0-9]+|[a-z]+);/gi, (_match, entity) => {
    if (entity[0] === "#") {
      const code =
        entity[1] === "x" || entity[1] === "X"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1), 10);
      if (Number.isFinite(code)) {
        return String.fromCodePoint(code);
      }
      return "";
    }
    const key = entity.toLowerCase();
    return HTML_ENTITIES[key] ?? `&${entity};`;
  });
}

function sanitizeText(value: string | undefined | null): string {
  if (!value) return "";

  // Step 1: Normalize Unicode to composed form (NFC) for consistent rendering
  let cleaned = decodeHtmlEntities(value).normalize("NFC");

  // Step 2: Fix common encoding corruption FIRST (before other operations)
  // These patterns appear when UTF-8 is decoded as Latin-1 then re-encoded as UTF-8
  cleaned = cleaned
    .replace(/â€"/g, "—") // Em dash
    .replace(/â€“/g, "–") // En dash
    .replace(/â€™/g, "'") // Right single quote
    .replace(/â€œ/g, '"') // Left double quote
    .replace(/â€/g, '"') // Right double quote
    .replace(/Ã—/g, "×") // Multiplication sign
    .replace(/Ã·/g, "÷") // Division sign
    .replace(/Â°/g, "°"); // Degree sign

  // Step 3: Remove control characters and invalid Unicode
  cleaned = cleaned
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, "") // Control chars (preserve \t, \n, \r)
    .replace(/\uFFFD/g, "") // Replacement character (invalid UTF-8)
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // Zero-width characters
    .replace(/[\u2028\u2029]/g, " ") // Line and paragraph separators
    .replace(/[\r\n\t]+/g, " "); // Normalize all whitespace to spaces (PDF context)

  // Step 4: Remove markdown formatting (after encoding fixes to prevent breaking multi-byte sequences)
  cleaned = cleaned
    .replace(/\*\*(.*?)\*\*/g, "$1") // Bold **text**
    .replace(/\*(.*?)\*/g, "$1") // Italic *text*
    .replace(/__(.*?)__/g, "$1") // Bold __text__
    .replace(/_(.*?)_/g, "$1") // Italic _text_
    .replace(/`(.*?)`/g, "$1") // Code `text`
    .replace(/~~(.*?)~~/g, "$1") // Strikethrough ~~text~~
    .replace(/\[([^\]]+)\]\([^\)]+\)/g, "$1"); // Links [text](url) - XSS prevention

  // Step 5: Final whitespace normalization
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  // Remove stray punctuation prefixes introduced by encoding bugs
  return cleaned.replace(/^[^\p{L}\p{N}]+/u, "").trim();
}

// Alias for backward compatibility
function stripMarkdown(value: string | undefined): string {
  return sanitizeText(value);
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

  const sanitizedBody = stripMarkdown(bodyText);
  y = renderCallout(doc, y, {
    title: "Executive Summary",
    icon: "💡",
    body: sanitizedBody || undefined,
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

  const normalizeZero = (value: number, epsilon = 1e-6) =>
    Math.abs(value) < epsilon ? 0 : value;

  const formatChange = (value: number | null | undefined): { label: string; numeric: number | null } => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return { label: "—", numeric: null };
    }
    const normalized = normalizeZero(value);
    if (normalized === 0) {
      return { label: "0.0%", numeric: 0 };
    }
    const sign = normalized > 0 ? "+" : "";
    return { label: `${sign}${normalized.toFixed(1)}%`, numeric: normalized };
  };

  y = sectionHeader(doc, "Key Performance Metrics", y, {
    subtitle: "Current vs previous period with direction of travel",
  });

  const rows = report.high_level.map(metric => {
    const change =
      metric.pct_change === null || metric.pct_change === undefined
        ? null
        : metric.pct_change;
    const changeFormatting = formatChange(change);
    return {
      metric: metric.label,
      current: formatMetricValue(metric.label, metric.current),
      previous: formatMetricValue(metric.label, metric.previous),
      changeLabel: changeFormatting.label,
      changeValue: changeFormatting.numeric,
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
      body: confidence || undefined,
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
  const sanitizedNotes = stripMarkdown(report.analyst_notes);
  y = renderCallout(doc, y, {
    title: "Analyst Commentary",
    icon: "🧾",
    body: sanitizedNotes || "",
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

  forecast.blocks.forEach((block) => {
    const icon = block.title.toLowerCase().includes("driver")
      ? "🔍"
      : block.title.toLowerCase().includes("monitor")
        ? "🛎️"
        : "🔮";

    y = renderCallout(doc, y, {
      title: block.title,
      icon,
      body: block.summary || undefined,
      bullets: block.bullets || [],
      background: BACKGROUNDS.info,
      borderColor: COLORS.primary,
    });

    if (block.table) {
      y = renderTable(doc, {
        startY: y,
        columns: block.table.headers.map((header, idx) => ({
          label: header,
          align: block.table?.columnAlign?.[idx] || "left",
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
  renderMethodology(doc, report, y);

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
