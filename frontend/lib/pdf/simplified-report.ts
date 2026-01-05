/**
 * Simplified PDF Report Generator
 *
 * Creates a 1-page TL;DR PDF with:
 * - Branded header with logo
 * - 6 key KPI cards in a 3x2 grid
 * - AI-simplified executive summary
 * - Mini trend chart
 * - Top 3 recommendations
 * - Branded footer
 *
 * Uses SimplifyReportContent for plain-language conversion.
 */

import jsPDF from "jspdf";
import {
  PAGE,
  COLORS,
  FONTS,
  setFont,
  textBlock,
  drawDivider,
} from "../pdf-layout";
import { renderLineChart } from "../pdf-charts";
import type { ClientReportV2, MetricEntry } from "../report-dto";

// Simplified report branding settings
interface SimplifiedPdfBranding {
  primaryColor?: string;
  logoUrl?: string;
  companyName?: string;
}

// Simplified recommendation for display
interface SimpleRecommendation {
  title: string;
  reason: string;
  emoji?: string;
}

// Helper to convert hex color to RGB array
function hexToRgb(hex: string): [number, number, number] {
  if (!hex || typeof hex !== "string") return COLORS.primary;
  const shorthandRegex = /^#?([a-f\d])([a-f\d])([a-f\d])$/i;
  hex = hex.replace(shorthandRegex, (_, r, g, b) => r + r + g + g + b + b);
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? [
        parseInt(result[1], 16),
        parseInt(result[2], 16),
        parseInt(result[3], 16),
      ]
    : COLORS.primary;
}

// Helper to load image as base64
async function loadImageAsBase64(url: string): Promise<string | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

// Format metric value for display
function formatMetricValue(entry: MetricEntry): string {
  const value = entry.current;
  const label = entry.label.toLowerCase();

  // Currency formatting
  if (
    label.includes("spend") ||
    label.includes("cost") ||
    label.includes("revenue") ||
    label.includes("cpa") ||
    label.includes("cpl") ||
    label.includes("cpc")
  ) {
    if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
    if (value >= 1000) return `$${(value / 1000).toFixed(1)}K`;
    return `$${value.toFixed(2)}`;
  }

  // Percentage formatting
  if (
    label.includes("rate") ||
    label.includes("ctr") ||
    label.includes("cvr") ||
    label.includes("roas")
  ) {
    return label.includes("roas")
      ? `${value.toFixed(2)}x`
      : `${value.toFixed(2)}%`;
  }

  // Large number formatting
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;

  return value.toFixed(value % 1 === 0 ? 0 : 2);
}

// Get trend color based on metric and direction
function getTrendColor(entry: MetricEntry): [number, number, number] {
  const change = entry.pct_change ?? 0;
  const label = entry.label.toLowerCase();

  // Inverted metrics (lower is better)
  const invertedMetrics = ["cpa", "cpl", "cpc", "cost", "bounce"];
  const isInverted = invertedMetrics.some(m => label.includes(m));

  if (change === 0) return COLORS.muted;
  if (isInverted) {
    return change < 0 ? COLORS.good : COLORS.bad;
  }
  return change > 0 ? COLORS.good : COLORS.bad;
}

// Select top 6 KPIs for the simplified view
function selectTopKPIs(metrics: MetricEntry[]): MetricEntry[] {
  // Priority order for KPIs
  const priorityLabels = [
    "total spend",
    "spend",
    "conversions",
    "leads",
    "cpa",
    "cost per acquisition",
    "cpl",
    "roas",
    "return on ad spend",
    "ctr",
    "click-through rate",
    "impressions",
    "clicks",
  ];

  const sortedMetrics = [...metrics].sort((a, b) => {
    const aLabel = a.label.toLowerCase();
    const bLabel = b.label.toLowerCase();
    const aIndex = priorityLabels.findIndex(p => aLabel.includes(p));
    const bIndex = priorityLabels.findIndex(p => bLabel.includes(p));

    if (aIndex === -1 && bIndex === -1) return 0;
    if (aIndex === -1) return 1;
    if (bIndex === -1) return -1;
    return aIndex - bIndex;
  });

  return sortedMetrics.slice(0, 6);
}

// Extract top 3 recommendations
function extractTopRecommendations(
  report: ClientReportV2
): SimpleRecommendation[] {
  const recommendations: SimpleRecommendation[] = [];

  if (report.recommendations) {
    for (const rec of report.recommendations.slice(0, 3)) {
      recommendations.push({
        title: rec.title || "Recommendation",
        reason: rec.actions?.[0] || "",
        emoji: getRecommendationEmoji(rec.title || ""),
      });
    }
  }

  // Fallback if no recommendations
  if (recommendations.length === 0 && report.insights) {
    for (const insight of report.insights.slice(0, 3)) {
      recommendations.push({
        title: insight.split(".")[0] || insight,
        reason: insight.split(".").slice(1).join(".").trim() || "",
        emoji: "💡",
      });
    }
  }

  return recommendations;
}

// Get emoji for recommendation type
function getRecommendationEmoji(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes("budget") || lower.includes("spend")) return "💰";
  if (lower.includes("bid") || lower.includes("auction")) return "📊";
  if (lower.includes("audience") || lower.includes("target")) return "🎯";
  if (lower.includes("creative") || lower.includes("ad")) return "🎨";
  if (lower.includes("landing") || lower.includes("page")) return "🌐";
  if (lower.includes("keyword")) return "🔑";
  if (lower.includes("test") || lower.includes("experiment")) return "🧪";
  if (lower.includes("scale") || lower.includes("grow")) return "📈";
  if (lower.includes("reduce") || lower.includes("cut")) return "✂️";
  return "💡";
}

// Generate simplified executive summary
function generateSimplifiedSummary(report: ClientReportV2): string {
  // Use AI-generated summary if available
  if (report.ai?.executive_summary?.what_happened?.length) {
    return report.ai.executive_summary.what_happened.slice(0, 2).join(" ");
  }

  // Fall back to interpretation
  if (report.interpretation) {
    const sentences = report.interpretation
      .split(/[.!?]+/)
      .filter(s => s.trim());
    return sentences.slice(0, 2).join(". ").trim() + ".";
  }

  // Generate basic summary from metrics
  const topMetrics = selectTopKPIs(report.high_level).slice(0, 3);
  const summaryParts: string[] = [];

  for (const metric of topMetrics) {
    const change = metric.pct_change ?? 0;
    const direction =
      change > 0 ? "increased" : change < 0 ? "decreased" : "remained stable";
    summaryParts.push(
      `${metric.label} ${direction} by ${Math.abs(change).toFixed(1)}%`
    );
  }

  return `This period, ${summaryParts.join(", ")}.`;
}

// Extract trend data for mini chart
function extractTrendData(report: ClientReportV2): { x: string; y: number }[] {
  // Try to get spend or conversion trend from forecasting data
  if (report.forecasting_data?.trend_projections) {
    const spendProjection = report.forecasting_data.trend_projections.find(p =>
      p.metric_name.toLowerCase().includes("spend")
    );
    if (spendProjection && spendProjection.projected_values.length > 0) {
      // Use projected values array directly for the trend chart
      const values = spendProjection.projected_values.slice(0, 7);
      return values.map((y, i) => ({
        x: `Day ${i + 1}`,
        y,
      }));
    }
  }

  // Fall back to creating synthetic trend from current/previous
  const topMetrics = selectTopKPIs(report.high_level).slice(0, 1);
  if (topMetrics[0]) {
    const metric = topMetrics[0];
    const current = metric.current;
    const previous = metric.previous;
    const step = (current - previous) / 6;

    return Array.from({ length: 7 }, (_, i) => ({
      x: i === 0 ? "Prev" : i === 6 ? "Now" : `W${i}`,
      y: previous + step * i,
    }));
  }

  return [];
}

/**
 * Generate a simplified 1-page PDF report
 */
export async function generateSimplifiedPdf(
  report: ClientReportV2,
  branding?: SimplifiedPdfBranding,
  simplifiedSummary?: string,
  simplifiedRecommendations?: SimpleRecommendation[]
): Promise<ArrayBuffer> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const brandColor = branding?.primaryColor
    ? hexToRgb(branding.primaryColor)
    : COLORS.primary;

  let y = 0;

  // ============================================
  // HEADER BAND (38mm)
  // ============================================
  doc.setFillColor(...brandColor);
  doc.rect(0, 0, PAGE.width, 38, "F");

  let logoOffset = 0;
  if (branding?.logoUrl) {
    try {
      const logoData = await loadImageAsBase64(branding.logoUrl);
      if (logoData) {
        doc.addImage(logoData, "PNG", PAGE.marginX, 10, 25, 12);
        logoOffset = 30;
      }
    } catch {
      // Logo loading failed, continue without it
    }
  }

  // Title
  doc.setTextColor(255, 255, 255);
  setFont(doc, 20, "bold");
  const titleX = PAGE.marginX + logoOffset;
  doc.text("Performance Summary", titleX, 18);

  // Subtitle
  setFont(doc, FONTS.body);
  doc.text(`${report.client_name} • ${report.period_label}`, titleX, 26);

  // Date range
  setFont(doc, FONTS.small);
  doc.text(
    `${report.period_dates.current} vs ${report.period_dates.previous}`,
    titleX,
    32
  );

  doc.setTextColor(...COLORS.text);
  y = 46;

  // ============================================
  // KPI GRID (6 cards in 3x2 layout) - ~60mm
  // ============================================
  const topKPIs = selectTopKPIs(report.high_level);
  const cardWidth = (PAGE.width - PAGE.marginX * 2 - 10) / 3; // 3 columns with 5mm gaps
  const cardHeight = 28;
  const cardGapX = 5;
  const cardGapY = 4;

  for (let i = 0; i < Math.min(topKPIs.length, 6); i++) {
    const metric = topKPIs[i];
    if (!metric) continue;

    const row = Math.floor(i / 3);
    const col = i % 3;
    const cardX = PAGE.marginX + col * (cardWidth + cardGapX);
    const cardY = y + row * (cardHeight + cardGapY);

    const change = metric.pct_change ?? 0;
    const trendColor = getTrendColor(metric);

    // Card background
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(...trendColor);
    doc.setLineWidth(0.5);
    doc.roundedRect(cardX, cardY, cardWidth, cardHeight, 3, 3, "FD");

    // Accent bar on left
    doc.setFillColor(...trendColor);
    doc.rect(cardX, cardY + 3, 2.5, cardHeight - 6, "F");

    // Metric label
    setFont(doc, FONTS.small);
    doc.setTextColor(...COLORS.muted);
    const labelLines = doc.splitTextToSize(metric.label, cardWidth - 10);
    doc.text(labelLines[0] || metric.label, cardX + 6, cardY + 7);

    // Metric value
    setFont(doc, 18, "bold");
    doc.setTextColor(...COLORS.text);
    doc.text(formatMetricValue(metric), cardX + 6, cardY + 17);

    // Change indicator
    if (change !== 0) {
      setFont(doc, FONTS.small);
      doc.setTextColor(...trendColor);
      const arrow = change > 0 ? "↑" : "↓";
      doc.text(
        `${arrow} ${Math.abs(change).toFixed(1)}%`,
        cardX + 6,
        cardY + 24
      );
    } else {
      setFont(doc, FONTS.small);
      doc.setTextColor(...COLORS.muted);
      doc.text("→ No change", cardX + 6, cardY + 24);
    }
  }

  y += 2 * (cardHeight + cardGapY) + 8;
  doc.setTextColor(...COLORS.text);

  // ============================================
  // EXECUTIVE SUMMARY (~30mm)
  // ============================================
  y = drawDivider(doc, y);

  // Section header with icon
  setFont(doc, FONTS.h3, "bold");
  doc.setTextColor(...brandColor);
  doc.text("📋 Executive Summary", PAGE.marginX, y + 4);
  doc.setTextColor(...COLORS.text);
  y += 10;

  // Summary text (AI-simplified)
  const summary = simplifiedSummary || generateSimplifiedSummary(report);
  setFont(doc, FONTS.body);
  const summaryResult = textBlock(
    doc,
    summary,
    PAGE.marginX,
    y,
    PAGE.width - PAGE.marginX * 2,
    5
  );
  y = summaryResult.y + 6;

  // ============================================
  // MINI TREND CHART (~55mm)
  // ============================================
  y = drawDivider(doc, y);

  const trendData = extractTrendData(report);
  if (trendData.length > 0) {
    y = renderLineChart(doc, {
      title: "📈 Performance Trend",
      data: trendData,
      startY: y,
      height: 45,
      color: brandColor,
      showGrid: true,
      showLabels: true,
    });
  } else {
    y += 10; // Skip chart if no data
  }

  // ============================================
  // TOP 3 RECOMMENDATIONS (~55mm)
  // ============================================
  y = drawDivider(doc, y);

  setFont(doc, FONTS.h3, "bold");
  doc.setTextColor(...brandColor);
  doc.text("🎯 Key Recommendations", PAGE.marginX, y + 4);
  doc.setTextColor(...COLORS.text);
  y += 12;

  const recommendations =
    simplifiedRecommendations || extractTopRecommendations(report);

  for (let i = 0; i < Math.min(recommendations.length, 3); i++) {
    const rec = recommendations[i];
    if (!rec) continue;

    // Recommendation box
    const boxHeight = 16;
    doc.setFillColor(249, 250, 251);
    doc.setDrawColor(...COLORS.light);
    doc.roundedRect(
      PAGE.marginX,
      y,
      PAGE.width - PAGE.marginX * 2,
      boxHeight,
      2,
      2,
      "FD"
    );

    // Emoji and title
    setFont(doc, FONTS.body, "bold");
    doc.text(`${rec.emoji || "💡"} ${rec.title}`, PAGE.marginX + 4, y + 6);

    // Reason/action
    if (rec.reason) {
      setFont(doc, FONTS.small);
      doc.setTextColor(...COLORS.muted);
      const reasonLines = doc.splitTextToSize(
        rec.reason,
        PAGE.width - PAGE.marginX * 2 - 10
      );
      doc.text(reasonLines[0] || "", PAGE.marginX + 4, y + 12);
      doc.setTextColor(...COLORS.text);
    }

    y += boxHeight + 3;
  }

  // ============================================
  // FOOTER
  // ============================================
  const footerY = PAGE.height - 12;
  setFont(doc, FONTS.small);
  doc.setTextColor(...COLORS.muted);

  // Left side: branding
  const footerText = branding?.companyName
    ? `${branding.companyName} • Powered by FunnelLIFT AI`
    : "FunnelLIFT AI • Data-driven marketing intelligence";
  doc.text(footerText, PAGE.marginX, footerY);

  // Right side: date
  const generatedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  doc.text(`Generated: ${generatedDate}`, PAGE.width - PAGE.marginX, footerY, {
    align: "right",
  });

  // Thin accent line above footer
  doc.setDrawColor(...brandColor);
  doc.setLineWidth(0.5);
  doc.line(PAGE.marginX, footerY - 4, PAGE.width - PAGE.marginX, footerY - 4);

  return doc.output("arraybuffer");
}

export type { SimplifiedPdfBranding, SimpleRecommendation };
