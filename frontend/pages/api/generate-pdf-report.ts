import { NextApiRequest, NextApiResponse } from "next";
import jsPDF from "jspdf";
import {
  drawHeaderBand,
  sectionHeader,
  renderTable,
  renderBullets,
  textBlock,
  addPageIfNeeded,
  applyFooter,
  drawDivider,
  COLORS,
  PAGE,
  FONTS,
} from "../../lib/pdf-layout";
import {
  adaptReportToV2,
  formatMetricValue,
  ClientReportV2,
  DEFAULT_BRAND,
  ForecastDTO,
} from "../../lib/report-dto";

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

  if (!summary && !interpretation) {
    return y;
  }

  y = sectionHeader(doc, "Executive Summary", y);

  if (summary?.what_happened?.length) {
    y = renderBullets(doc, summary.what_happened, y);
  }

  if (summary?.efficiency) {
    const result = textBlock(
      doc,
      stripMarkdown(summary.efficiency),
      PAGE.marginX,
      y,
      PAGE.width - PAGE.marginX * 2
    );
    y = result.y + 6;
  }

  const interpretationText =
    summary?.interpretation || interpretation || undefined;
  if (interpretationText) {
    const result = textBlock(
      doc,
      stripMarkdown(interpretationText),
      PAGE.marginX,
      y,
      PAGE.width - PAGE.marginX * 2
    );
    y = result.y + 8;
  }

  return drawDivider(doc, y);
}

function renderMetricsTable(doc: jsPDF, report: ClientReportV2, y: number): number {
  if (!Array.isArray(report.high_level) || report.high_level.length === 0) {
    return y;
  }

  y = sectionHeader(doc, "Key Performance Metrics", y);

  const rows = report.high_level.map(metric => [
    metric.label,
    formatMetricValue(metric.label, metric.current),
    formatMetricValue(metric.label, metric.previous),
    metric.pct_change === null || metric.pct_change === undefined
      ? "N/A"
      : `${metric.pct_change >= 0 ? "+" : ""}${metric.pct_change.toFixed(1)}%`,
    metric.trend_direction === "up"
      ? "↑"
      : metric.trend_direction === "down"
        ? "↓"
        : "→",
  ]);

  y = renderTable(doc, {
    startY: y,
    columns: [
      { label: "Metric", width: 50 },
      { label: "Current", width: 40, align: "right" },
      { label: "Previous", width: 40, align: "right" },
      { label: "Change", width: 35, align: "right" },
      { label: "Trend", width: 25, align: "center" },
    ],
    rows,
    zebra: true,
  });

  return y + 6;
}

function renderSpendChange(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!report.spend_change_analysis?.length) {
    return y;
  }

  y = sectionHeader(doc, "Spend Change Analysis", y);
  const bullets = report.spend_change_analysis.map(reason =>
    [
      reason.reason,
      reason.likelihood ? `Likelihood: ${reason.likelihood}` : undefined,
      reason.details,
    ]
      .filter(Boolean)
      .join(" — ")
  );
  y = renderBullets(doc, bullets, y);
  return drawDivider(doc, y);
}

function renderDataWarnings(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const warnings = report.data_warnings ?? [];
  if (warnings.length === 0) return y;

  y = sectionHeader(doc, "Data Quality Warnings", y, {
    subtitle: "Potential anomalies detected during ingestion",
    color: COLORS.warning,
  });

  const bullets = warnings.map(
    warning =>
      `${warning.severity ? `[${warning.severity}] ` : ""}${warning.message}`
  );
  y = renderBullets(doc, bullets, y);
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

  y = sectionHeader(doc, "Strategic Recommendations", y);

  const bullets = report.recommendations.map(rec => {
    const label = rec.title || rec.actions?.[0] || "Recommendation";
    const horizon = rec.horizon ? `[${rec.horizon}] ` : "";
    const actions =
      rec.actions?.length && rec.actions.length > 1
        ? `Actions: ${rec.actions
            .slice(1)
            .map(action => action.trim())
            .join("; ")}`
        : rec.actions?.[0];
    return [horizon + label, actions, rec.success_metric]
      .filter(Boolean)
      .join(" — ");
  });

  y = renderBullets(doc, bullets, y);
  return drawDivider(doc, y);
}

function renderAnalystNotes(doc: jsPDF, report: ClientReportV2, y: number): number {
  if (!report.analyst_notes) return y;

  y = sectionHeader(doc, "Analyst Notes", y);
  const result = textBlock(
    doc,
    stripMarkdown(report.analyst_notes),
    PAGE.marginX,
    y,
    PAGE.width - PAGE.marginX * 2
  );
  return drawDivider(doc, result.y + 6);
}

function renderConfidenceSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const entries = Object.entries(report.confidence);
  if (!entries.length) return y;

  y = sectionHeader(doc, "Confidence Summary", y);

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
  doc.setFontSize(FONTS.h3);
  doc.setFont(undefined, "bold");
  doc.text(
    `${forecast.metric} Forecast (${forecast.horizon_days} day horizon)`,
    PAGE.marginX,
    y
  );
  y += 8;
  doc.setFont(undefined, "normal");
  doc.setFontSize(FONTS.body);

  forecast.blocks.forEach((block, index) => {
    y = addPageIfNeeded(doc, y, 12);
    doc.setFont(undefined, "bold");
    doc.text(block.title, PAGE.marginX, y);
    y += 6;
    doc.setFont(undefined, "normal");

    if (block.summary) {
      const result = textBlock(
        doc,
        block.summary,
        PAGE.marginX,
        y,
        PAGE.width - PAGE.marginX * 2
      );
      y = result.y + 4;
    }

    if (block.bullets?.length) {
      y = renderBullets(doc, block.bullets, y);
    }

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

    if (index < forecast.blocks.length - 1) {
      y += 4;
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
    const brandColor = reportV2.pdf_meta?.brandColor ?? DEFAULT_BRAND;

    const doc = new jsPDF();
    drawHeaderBand(doc, reportV2, brandColor);

    let y = 48;
    y = renderExecutiveSummary(doc, reportV2, y);
    y = renderMetricsTable(doc, reportV2, y);
    y = renderConfidenceSummary(doc, reportV2, y);
    y = renderSpendChange(doc, reportV2, y);
    y = renderDataWarnings(doc, reportV2, y);
    y = renderRecommendations(doc, reportV2, y);
    y = renderAnalystNotes(doc, reportV2, y);
    y = renderForecasting(doc, reportV2, y);

    applyFooter(doc, reportV2.pdf_meta?.footerTagline);

    const pdfOutput = doc.output("arraybuffer");
    const buffer = Buffer.from(pdfOutput);

    return res.status(200).json({
      success: true,
      pdf: buffer.toString("base64"),
      filename: `${reportV2.client_name.replace(/\s+/g, "_")}_Report_${new Date().toISOString().split("T")[0]}.pdf`,
    });
  } catch (error) {
    console.error("PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate PDF" });
  }
}
