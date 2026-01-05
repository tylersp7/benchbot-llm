/**
 * Accuracy Report PDF Generation
 *
 * Generates PDF reports for forecast accuracy data using jsPDF.
 * Follows patterns from pdf-layout.ts for consistency.
 */

import jsPDF from "jspdf";
import type {
  AccuracyReportData,
  AccuracyMetric,
} from "@/types/accuracy-report";
import {
  PAGE,
  COLORS,
  FONTS,
  BACKGROUNDS,
  setFont,
  addPageIfNeeded,
  sectionHeader,
  renderTable,
  renderBullets,
} from "./pdf-layout";

interface AccuracyPdfOptions {
  reportData: AccuracyReportData;
  orgName: string;
  includeMethodology?: boolean;
  brandingColor?: string;
}

/**
 * Get badge color based on badge type
 */
function getBadgeColor(badge: string): [number, number, number] {
  switch (badge) {
    case "good":
      return COLORS.good;
    case "fair":
      return COLORS.warning;
    case "poor":
      return COLORS.bad;
    default:
      return COLORS.muted;
  }
}

/**
 * Get trend arrow and color
 */
function getTrendDisplay(trend: string): {
  arrow: string;
  color: [number, number, number];
} {
  switch (trend) {
    case "improving":
      return { arrow: "↑", color: COLORS.good };
    case "declining":
      return { arrow: "↓", color: COLORS.bad };
    default:
      return { arrow: "→", color: COLORS.muted };
  }
}

/**
 * Format metric name for display
 */
function formatMetricName(metric: AccuracyMetric): string {
  return metric.charAt(0).toUpperCase() + metric.slice(1);
}

/**
 * Generate accuracy report PDF
 */
export async function generateAccuracyReportPdf(
  options: AccuracyPdfOptions
): Promise<Buffer> {
  const { reportData, orgName, includeMethodology = true } = options;
  const { summary, dataPoints, benchmarks, metric, period } = reportData;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  let y = PAGE.marginY;

  // ─────────────────────────────────────────────────────────────
  // Title Section
  // ─────────────────────────────────────────────────────────────
  setFont(doc, FONTS.h1, "bold");
  doc.setTextColor(...COLORS.text);
  doc.text("Forecast Accuracy Report", PAGE.marginX, y);
  y += 10;

  setFont(doc, FONTS.body);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    `${orgName} | ${formatMetricName(metric)} | ${period.start} to ${period.end}`,
    PAGE.marginX,
    y
  );
  y += 12;

  // ─────────────────────────────────────────────────────────────
  // Executive Summary Box
  // ─────────────────────────────────────────────────────────────
  const summaryBoxHeight = 35;
  doc.setFillColor(...BACKGROUNDS.neutral);
  doc.roundedRect(
    PAGE.marginX,
    y,
    PAGE.width - PAGE.marginX * 2,
    summaryBoxHeight,
    3,
    3,
    "F"
  );

  const summaryY = y + 8;
  const colWidth = (PAGE.width - PAGE.marginX * 2) / 5;

  // Current Accuracy
  let colX = PAGE.marginX + 5;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text("Current Accuracy", colX, summaryY);
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...COLORS.text);
  doc.text(`${(100 - summary.currentSmape).toFixed(1)}%`, colX, summaryY + 8);

  // Badge
  const badgeColor = getBadgeColor(summary.badge);
  setFont(doc, FONTS.small, "bold");
  doc.setTextColor(...badgeColor);
  doc.text(summary.badge.toUpperCase(), colX, summaryY + 15);

  // Trend
  colX += colWidth;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text("Trend", colX, summaryY);
  const trendDisplay = getTrendDisplay(summary.trend);
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...trendDisplay.color);
  doc.text(`${trendDisplay.arrow} ${summary.trend}`, colX, summaryY + 8);

  // sMAPE Change
  if (summary.smapeChange !== undefined) {
    setFont(doc, FONTS.small);
    doc.setTextColor(
      ...(summary.smapeChange < 0
        ? COLORS.good
        : summary.smapeChange > 0
          ? COLORS.bad
          : COLORS.muted)
    );
    doc.text(
      `${summary.smapeChange > 0 ? "+" : ""}${summary.smapeChange.toFixed(1)}% vs prior`,
      colX,
      summaryY + 15
    );
  }

  // Coverage
  colX += colWidth;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text("Interval Coverage", colX, summaryY);
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...COLORS.text);
  doc.text(`${summary.avgIntervalCoverage.toFixed(1)}%`, colX, summaryY + 8);
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    `Target: ${benchmarks.targetCoverage.min}-${benchmarks.targetCoverage.max}%`,
    colX,
    summaryY + 15
  );

  // Sample Count
  colX += colWidth;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text("Total Samples", colX, summaryY);
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...COLORS.text);
  doc.text(summary.sampleCount.toLocaleString(), colX, summaryY + 8);

  // Benchmark
  colX += colWidth;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text("Target sMAPE", colX, summaryY);
  setFont(doc, FONTS.h2, "bold");
  doc.setTextColor(...COLORS.info);
  doc.text(`<${benchmarks.targetSmape}%`, colX, summaryY + 8);
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);
  doc.text(
    `Industry avg: ${benchmarks.industryAvgSmape}%`,
    colX,
    summaryY + 15
  );

  y += summaryBoxHeight + 10;

  // ─────────────────────────────────────────────────────────────
  // Data Table Section
  // ─────────────────────────────────────────────────────────────
  y = sectionHeader(doc, "Detailed Metrics", y);

  // Sort data points by date (newest first)
  const sortedPoints = [...dataPoints].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  // Limit to 30 rows for PDF (to avoid excessive pages)
  const tableData = sortedPoints.slice(0, 30);

  y = renderTable(doc, {
    startY: y,
    columns: [
      { label: "Date", width: 35 },
      { label: "sMAPE", width: 25, align: "right" },
      { label: "MAPE", width: 25, align: "right" },
      { label: "Coverage", width: 30, align: "right" },
      { label: "Samples", width: 30, align: "right" },
    ],
    rows: tableData.map(point => [
      new Date(point.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      `${point.smape.toFixed(1)}%`,
      `${point.mape.toFixed(1)}%`,
      `${point.intervalCoverage.toFixed(1)}%`,
      point.sampleCount.toLocaleString(),
    ]),
    zebra: true,
  });

  if (sortedPoints.length > 30) {
    y += 5;
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Showing 30 of ${sortedPoints.length} data points. View full data online.`,
      PAGE.marginX,
      y
    );
    y += 8;
  }

  // ─────────────────────────────────────────────────────────────
  // Methodology Section (optional)
  // ─────────────────────────────────────────────────────────────
  if (includeMethodology) {
    y = addPageIfNeeded(doc, y, 60);
    y = sectionHeader(doc, "Methodology", y + 10);

    y = renderBullets(
      doc,
      [
        "sMAPE (Symmetric MAPE): Measures forecast error as a percentage, treating over and under-predictions symmetrically. Range: 0-200%, lower is better.",
        "MAPE (Mean Absolute Percentage Error): Traditional percentage error metric. Can be undefined for zero actuals.",
        `Interval Coverage: Percentage of actuals within the predicted confidence interval. Target: ${benchmarks.targetCoverage.min}-${benchmarks.targetCoverage.max}%.`,
        "Good accuracy: sMAPE < 20%, Coverage 70-95%",
        "Fair accuracy: sMAPE 20-40%, Coverage 60-95%",
        "Poor accuracy: sMAPE > 40% or Coverage < 60%",
      ],
      y
    );
  }

  // ─────────────────────────────────────────────────────────────
  // Footer
  // ─────────────────────────────────────────────────────────────
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.muted);
    doc.text(
      `Generated ${new Date().toLocaleDateString()} | Page ${i} of ${pageCount}`,
      PAGE.width / 2,
      PAGE.height - 10,
      { align: "center" }
    );
  }

  // Return as Buffer
  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}

export default generateAccuracyReportPdf;
