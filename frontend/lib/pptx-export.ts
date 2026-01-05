import PptxGenJS from "pptxgenjs";
import { ClientReportV2, DataReadiness, formatMetricValue } from "./report-dto";

// Re-export types and constants from pptx-types.ts for server-side use
// (Client-side code should import directly from pptx-types.ts to avoid bundling PptxGenJS)
export type { SlideType, SlideConfig, PptxExportConfig } from "./pptx-types";
export { DEFAULT_SLIDE_CONFIG, PRESET_TEMPLATES } from "./pptx-types";
import {
  type SlideType,
  type PptxExportConfig,
  DEFAULT_SLIDE_CONFIG,
} from "./pptx-types";

// =============================================================================
// TYPES
// =============================================================================

export interface BrandingSettings {
  logo_url: string | null;
  brand_primary_color: string | null;
}

interface SlideTheme {
  primary: string;
  accent: string;
  success: string;
  warning: string;
  danger: string;
  text: string;
  muted: string;
  light: string;
  background: string;
}

// Context passed to each slide builder function
interface SlideContext {
  pptx: PptxGenJS;
  report: ClientReportV2;
  theme: SlideTheme;
  logoBase64: string | null;
  pageNum: number;
}

// =============================================================================
// CONSTANTS & HELPERS
// =============================================================================

const DEFAULT_THEME: SlideTheme = {
  primary: "1F4E79", // Dark Blue
  accent: "4472C4", // Blue
  success: "10B981", // Green
  warning: "F59E0B", // Amber
  danger: "EF4444", // Red
  text: "1F2937", // Gray 800
  muted: "6B7280", // Gray 500
  light: "F3F4F6", // Gray 100
  background: "FFFFFF",
};

// Convert hex color (#RRGGBB or RRGGBB) to clean hex without #
function cleanHex(hex: string | null | undefined): string {
  if (!hex) return DEFAULT_THEME.primary;
  return hex.replace(/^#/, "").toUpperCase();
}

// Sanitize text for PowerPoint
function clean(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .replace(/[\x00-\x1F\x7F]/g, "") // Remove control characters
    .replace(/\*\*/g, "") // Remove markdown bold
    .replace(/\*/g, "") // Remove markdown italic
    .replace(/`/g, "") // Remove code backticks
    .trim();
}

// Get readiness label and color
function getReadinessInfo(readiness?: DataReadiness): {
  label: string;
  color: string;
  icon: string;
} {
  switch (readiness) {
    case "ready":
      return {
        label: "Data Ready",
        color: DEFAULT_THEME.success,
        icon: "Ready",
      };
    case "limited":
      return {
        label: "Limited Data",
        color: DEFAULT_THEME.warning,
        icon: "Caution",
      };
    case "gathering":
      return {
        label: "Gathering Data",
        color: DEFAULT_THEME.muted,
        icon: "Building",
      };
    default:
      return { label: "Unknown", color: DEFAULT_THEME.muted, icon: "" };
  }
}

// Get confidence badge info
function getConfidenceBadge(score?: number): { label: string; color: string } {
  if (score === null || score === undefined)
    return { label: "N/A", color: DEFAULT_THEME.muted };
  if (score >= 80) return { label: "High", color: DEFAULT_THEME.success };
  if (score >= 60) return { label: "Medium", color: DEFAULT_THEME.warning };
  return { label: "Low", color: DEFAULT_THEME.danger };
}

// Get trend symbol and color (reserved for future use)
function _getTrendInfo(
  direction?: "up" | "down" | "flat",
  isPositiveGood = true
): { symbol: string; color: string } {
  if (direction === "up") {
    return {
      symbol: "24px",
      color: isPositiveGood ? DEFAULT_THEME.success : DEFAULT_THEME.danger,
    };
  }
  if (direction === "down") {
    return {
      symbol: "25px",
      color: isPositiveGood ? DEFAULT_THEME.danger : DEFAULT_THEME.success,
    };
  }
  return { symbol: "2192", color: DEFAULT_THEME.muted };
}

// =============================================================================
// SLIDE BUILDERS
// =============================================================================

function addMasterFooter(
  slide: PptxGenJS.Slide,
  theme: SlideTheme,
  pageNum?: number
): void {
  slide.addText("Generated via FunnelLift AI", {
    x: 0.5,
    y: 7.0,
    w: 4,
    h: 0.3,
    fontSize: 9,
    color: theme.muted,
  });

  if (pageNum !== null && pageNum !== undefined) {
    slide.addText(`${pageNum}`, {
      x: 9,
      y: 7.0,
      w: 0.5,
      h: 0.3,
      fontSize: 9,
      color: theme.muted,
      align: "right",
    });
  }
}

function addSlideTitle(
  slide: PptxGenJS.Slide,
  title: string,
  theme: SlideTheme
): void {
  slide.addText(title, {
    x: 0.5,
    y: 0.3,
    w: 9,
    h: 0.6,
    fontSize: 24,
    color: theme.primary,
    bold: true,
  });
}

async function loadLogoAsBase64(url: string): Promise<string | null> {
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

// =============================================================================
// SLIDE BUILDER FUNCTIONS
// =============================================================================

function buildTitleSlide(ctx: SlideContext): number {
  const { pptx, report, theme, logoBase64 } = ctx;
  const titleSlide = pptx.addSlide();
  titleSlide.background = { color: theme.light };

  // Logo (if available)
  if (logoBase64) {
    titleSlide.addImage({
      data: logoBase64,
      x: 0.5,
      y: 0.5,
      w: 1.5,
      h: 0.75,
      sizing: { type: "contain", w: 1.5, h: 0.75 },
    });
  }

  // Title
  titleSlide.addText("Marketing Performance Report", {
    x: 0.5,
    y: 2.2,
    w: 9,
    h: 0.8,
    fontSize: 40,
    color: theme.primary,
    bold: true,
  });

  // Client Name
  titleSlide.addText(clean(report.client_name), {
    x: 0.5,
    y: 3.2,
    w: 9,
    h: 0.6,
    fontSize: 28,
    color: theme.text,
  });

  // Period
  titleSlide.addText(clean(report.period_label), {
    x: 0.5,
    y: 3.9,
    w: 9,
    h: 0.5,
    fontSize: 20,
    color: theme.muted,
  });

  // Data Readiness Badge
  if (report.globalReadiness) {
    const readiness = getReadinessInfo(report.globalReadiness);
    titleSlide.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: 5,
      w: 2.5,
      h: 0.5,
      fill: { color: readiness.color },
      line: { color: readiness.color },
    });
    titleSlide.addText(readiness.label, {
      x: 0.5,
      y: 5,
      w: 2.5,
      h: 0.5,
      fontSize: 14,
      color: "FFFFFF",
      align: "center",
      valign: "middle",
      bold: true,
    });
  }

  // Generation date
  titleSlide.addText(
    `Generated ${new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    })}`,
    {
      x: 0.5,
      y: 6.5,
      w: 9,
      h: 0.4,
      fontSize: 12,
      color: theme.muted,
    }
  );

  return ctx.pageNum + 1;
}

function buildExecutiveSummarySlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.interpretation && !report.ai?.executive_summary) {
    return ctx.pageNum; // Skip if no content
  }

  const summarySlide = pptx.addSlide();
  addSlideTitle(summarySlide, "Executive Summary", theme);

  let yPos = 1.2;

  // AI executive summary sections (if available)
  if (report.ai?.executive_summary) {
    const exec = report.ai.executive_summary;

    // Efficiency summary as headline
    if (exec.efficiency) {
      summarySlide.addText(clean(exec.efficiency), {
        x: 0.5,
        y: yPos,
        w: 9,
        h: 0.6,
        fontSize: 18,
        color: theme.text,
        bold: true,
      });
      yPos += 0.7;
    }

    // What happened as key points
    if (exec.what_happened?.length) {
      summarySlide.addText("Key Highlights", {
        x: 0.5,
        y: yPos,
        w: 9,
        h: 0.4,
        fontSize: 14,
        color: theme.primary,
        bold: true,
      });
      yPos += 0.5;

      exec.what_happened.slice(0, 4).forEach(point => {
        summarySlide.addText(`\u2022 ${clean(point)}`, {
          x: 0.7,
          y: yPos,
          w: 8.5,
          h: 0.4,
          fontSize: 14,
          color: theme.text,
        });
        yPos += 0.45;
      });
      yPos += 0.3;
    }

    // Interpretation
    if (exec.interpretation) {
      summarySlide.addText(clean(exec.interpretation), {
        x: 0.5,
        y: yPos,
        w: 9,
        h: 1,
        fontSize: 13,
        color: theme.muted,
        italic: true,
      });
    }
  } else if (report.interpretation) {
    // Fallback to plain interpretation
    const lines = clean(report.interpretation)
      .split("\n")
      .filter(l => l.trim());
    lines.slice(0, 10).forEach(line => {
      summarySlide.addText(line, {
        x: 0.5,
        y: yPos,
        w: 9,
        h: 0.4,
        fontSize: 14,
        color: theme.text,
      });
      yPos += 0.45;
    });
  }

  addMasterFooter(summarySlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildKpiOverviewSlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.high_level?.length) {
    return ctx.pageNum; // Skip if no KPIs
  }

  const kpiSlide = pptx.addSlide();
  addSlideTitle(kpiSlide, "Key Performance Indicators", theme);

  const headerStyle = {
    fill: { color: theme.accent },
    color: "FFFFFF",
    bold: true as const,
    align: "center" as const,
  };

  const kpiRows: PptxGenJS.TableRow[] = [
    [
      { text: "Metric", options: { ...headerStyle, align: "left" as const } },
      { text: "Current", options: headerStyle },
      { text: "Previous", options: headerStyle },
      { text: "Change", options: headerStyle },
      { text: "Confidence", options: headerStyle },
    ],
  ];

  (report.high_level ?? []).forEach(kpi => {
    if (kpi.suppressed) return; // Skip suppressed metrics

    const current = formatMetricValue(kpi.label, kpi.current);
    const previous = formatMetricValue(kpi.label, kpi.previous);

    const changeVal = kpi.pct_change ?? 0;
    const changeText = `${changeVal >= 0 ? "+" : ""}${changeVal.toFixed(1)}%`;
    const changeColor =
      changeVal > 0
        ? theme.success
        : changeVal < 0
          ? theme.danger
          : theme.muted;

    const confidence = getConfidenceBadge(kpi.confidence_score);

    kpiRows.push([
      { text: kpi.label, options: { bold: true as const } },
      { text: current, options: { align: "right" as const } },
      {
        text: previous,
        options: { align: "right" as const, color: theme.muted },
      },
      {
        text: changeText,
        options: {
          align: "center" as const,
          color: changeColor,
          bold: true as const,
        },
      },
      {
        text: confidence.label,
        options: { align: "center" as const, color: confidence.color },
      },
    ]);
  });

  kpiSlide.addTable(kpiRows, {
    x: 0.5,
    y: 1.2,
    w: 9,
    fontSize: 12,
    border: { pt: 0.5, color: "E5E7EB" },
    fill: { color: "FFFFFF" },
    rowH: 0.45,
    colW: [2.5, 1.5, 1.5, 1.5, 2],
  });

  addMasterFooter(kpiSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildForecastSlides(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;
  let pageNum = ctx.pageNum;

  (report.forecasts ?? []).forEach(forecast => {
    const forecastSlide = pptx.addSlide();
    addSlideTitle(
      forecastSlide,
      `${forecast.metric} Forecast (${forecast.horizon_days}d)`,
      theme
    );

    // Summary text from blocks
    const summaryBlock = forecast.blocks?.find(b => b.summary);
    if (summaryBlock?.summary) {
      forecastSlide.addText(clean(summaryBlock.summary), {
        x: 0.5,
        y: 1.1,
        w: 9,
        h: 0.5,
        fontSize: 13,
        color: theme.text,
        italic: true,
      });
    }

    // Chart from table data
    const tableBlock = forecast.blocks?.find(
      b => b.table !== null && b.table !== undefined
    );
    if (tableBlock?.table?.rows?.length) {
      const rows = tableBlock.table.rows;
      const labels = rows.map(r => String(r[0]));
      const p10 = rows.map(r => Number(r[1]) || 0);
      const p50 = rows.map(r => Number(r[2]) || 0);
      const p90 = rows.map(r => Number(r[3]) || 0);

      const chartData = [
        { name: "High (P90)", labels, values: p90 },
        { name: "Expected (P50)", labels, values: p50 },
        { name: "Low (P10)", labels, values: p10 },
      ];

      forecastSlide.addChart(pptx.ChartType.line, chartData, {
        x: 0.5,
        y: 1.7,
        w: 9,
        h: 4.3,
        showLegend: true,
        legendPos: "b",
        lineSmooth: true,
        chartColors: [theme.success, theme.accent, theme.danger],
        lineDataSymbol: "none",
        lineSize: 2.5,
        showTitle: false,
        catAxisTitle: "Date",
        valAxisTitle: forecast.metric,
        catAxisLabelColor: theme.muted,
        valAxisLabelColor: theme.muted,
        catAxisLabelFontSize: 9,
        valAxisLabelFontSize: 9,
      });
    } else {
      forecastSlide.addText("Chart data unavailable for this forecast", {
        x: 0.5,
        y: 3,
        w: 9,
        h: 0.5,
        fontSize: 14,
        color: theme.muted,
        align: "center",
      });
    }

    // Accuracy summary if available
    if (forecast.accuracySummary) {
      const acc = forecast.accuracySummary;
      const accText = `Accuracy: sMAPE ${(acc.avgsMAPE * 100).toFixed(1)}% | Coverage ${(acc.avgCoverage * 100).toFixed(0)}%`;
      forecastSlide.addText(accText, {
        x: 0.5,
        y: 6.2,
        w: 9,
        h: 0.3,
        fontSize: 10,
        color: theme.muted,
        align: "right",
      });
    }

    addMasterFooter(forecastSlide, theme, pageNum++);
  });

  return pageNum;
}

function buildRecommendationsSlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.recommendations?.length) {
    return ctx.pageNum; // Skip if no recommendations
  }

  const recsSlide = pptx.addSlide();
  addSlideTitle(recsSlide, "Strategic Recommendations", theme);

  let yPos = 1.2;
  const maxRecs = 4;

  report.recommendations.slice(0, maxRecs).forEach((rec, idx) => {
    const confidence = getConfidenceBadge(
      rec.confidence !== null && rec.confidence !== undefined
        ? rec.confidence * 100
        : undefined
    );

    // Recommendation number badge
    recsSlide.addShape(pptx.ShapeType.ellipse, {
      x: 0.5,
      y: yPos,
      w: 0.4,
      h: 0.4,
      fill: { color: theme.accent },
    });
    recsSlide.addText(`${idx + 1}`, {
      x: 0.5,
      y: yPos,
      w: 0.4,
      h: 0.4,
      fontSize: 14,
      color: "FFFFFF",
      align: "center",
      valign: "middle",
      bold: true,
    });

    // Title
    recsSlide.addText(clean(rec.title), {
      x: 1.0,
      y: yPos,
      w: 7.5,
      h: 0.4,
      fontSize: 16,
      color: theme.text,
      bold: true,
    });

    // Confidence badge
    recsSlide.addText(confidence.label, {
      x: 8.6,
      y: yPos,
      w: 1,
      h: 0.35,
      fontSize: 10,
      color: confidence.color,
      align: "center",
    });

    yPos += 0.5;

    // Actions
    if (rec.actions?.length) {
      rec.actions.slice(0, 3).forEach(action => {
        recsSlide.addText(`  \u2022 ${clean(action)}`, {
          x: 1.0,
          y: yPos,
          w: 8.5,
          h: 0.35,
          fontSize: 12,
          color: theme.muted,
        });
        yPos += 0.35;
      });
    }

    yPos += 0.3;
  });

  if (report.recommendations.length > maxRecs) {
    recsSlide.addText(
      `+ ${report.recommendations.length - maxRecs} more recommendations...`,
      {
        x: 0.5,
        y: 6.2,
        w: 9,
        h: 0.3,
        fontSize: 11,
        color: theme.muted,
        italic: true,
      }
    );
  }

  addMasterFooter(recsSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildDataQualitySlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.data_warnings?.length && !report.reliabilityConfig) {
    return ctx.pageNum; // Skip if no warnings or config
  }

  const warningsSlide = pptx.addSlide();
  addSlideTitle(warningsSlide, "Data Quality & Reliability", theme);

  let yPos = 1.2;

  // Reliability config callout
  if (report.reliabilityConfig) {
    const rc = report.reliabilityConfig;
    warningsSlide.addShape(pptx.ShapeType.roundRect, {
      x: 0.5,
      y: yPos,
      w: 9,
      h: 0.8,
      fill: { color: "F0F9FF" },
      line: { color: theme.accent, pt: 1 },
    });
    warningsSlide.addText(
      `Reliability Thresholds: Min ${rc.minClicks ?? 100} clicks | Min ${rc.minConversions ?? 10} conversions | Min ${rc.minWindowDays ?? 7} days`,
      {
        x: 0.7,
        y: yPos + 0.2,
        w: 8.6,
        h: 0.4,
        fontSize: 12,
        color: theme.text,
      }
    );
    yPos += 1.1;
  }

  // Data warnings
  if (report.data_warnings?.length) {
    warningsSlide.addText("Data Warnings", {
      x: 0.5,
      y: yPos,
      w: 9,
      h: 0.4,
      fontSize: 16,
      color: theme.warning,
      bold: true,
    });
    yPos += 0.5;

    report.data_warnings.slice(0, 6).forEach(warning => {
      const icon =
        warning.severity === "block"
          ? "\u26D4"
          : warning.severity === "warn"
            ? "\u26A0"
            : "\u2139";
      const color =
        warning.severity === "block"
          ? theme.danger
          : warning.severity === "warn"
            ? theme.warning
            : theme.muted;

      warningsSlide.addText(`${icon} ${clean(warning.message)}`, {
        x: 0.5,
        y: yPos,
        w: 9,
        h: 0.4,
        fontSize: 12,
        color,
      });
      yPos += 0.45;
    });
  }

  addMasterFooter(warningsSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildConfidenceSlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.confidence || Object.keys(report.confidence).length === 0) {
    return ctx.pageNum; // Skip if no confidence data
  }

  const confSlide = pptx.addSlide();
  addSlideTitle(confSlide, "Confidence Summary", theme);

  const headerStyle = {
    fill: { color: theme.primary },
    color: "FFFFFF",
    bold: true as const,
    align: "center" as const,
  };

  const confRows: PptxGenJS.TableRow[] = [
    [
      { text: "Metric", options: { ...headerStyle, align: "left" as const } },
      { text: "Score", options: headerStyle },
      {
        text: "Key Factors",
        options: { ...headerStyle, align: "left" as const },
      },
    ],
  ];

  Object.entries(report.confidence).forEach(([metric, conf]) => {
    const badge = getConfidenceBadge(conf.score);
    const factors = conf.factors?.slice(0, 2).join("; ") ?? "";

    confRows.push([
      { text: metric, options: { bold: true as const } },
      {
        text: `${conf.score?.toFixed(0) ?? "N/A"}%`,
        options: {
          align: "center" as const,
          color: badge.color,
          bold: true as const,
        },
      },
      { text: clean(factors), options: { fontSize: 10, color: theme.muted } },
    ]);
  });

  confSlide.addTable(confRows, {
    x: 0.5,
    y: 1.2,
    w: 9,
    fontSize: 11,
    border: { pt: 0.5, color: "E5E7EB" },
    fill: { color: "FFFFFF" },
    rowH: 0.5,
    colW: [2.5, 1.5, 5],
  });

  addMasterFooter(confSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildMethodologySlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.methodology?.length) {
    return ctx.pageNum; // Skip if no methodology
  }

  const methSlide = pptx.addSlide();
  addSlideTitle(methSlide, "Methodology", theme);

  let yPos = 1.2;

  report.methodology.slice(0, 5).forEach(note => {
    methSlide.addText(clean(note.title), {
      x: 0.5,
      y: yPos,
      w: 9,
      h: 0.4,
      fontSize: 14,
      color: theme.primary,
      bold: true,
    });
    yPos += 0.45;

    methSlide.addText(clean(note.description), {
      x: 0.5,
      y: yPos,
      w: 9,
      h: 0.5,
      fontSize: 11,
      color: theme.text,
    });
    yPos += 0.6;
  });

  addMasterFooter(methSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildAnalystNotesSlide(ctx: SlideContext): number {
  const { pptx, report, theme } = ctx;

  if (!report.analyst_notes) {
    return ctx.pageNum; // Skip if no notes
  }

  const notesSlide = pptx.addSlide();
  addSlideTitle(notesSlide, "Analyst Notes", theme);

  notesSlide.addText(clean(report.analyst_notes), {
    x: 0.5,
    y: 1.2,
    w: 9,
    h: 5.5,
    fontSize: 13,
    color: theme.text,
    valign: "top",
  });

  addMasterFooter(notesSlide, theme, ctx.pageNum);
  return ctx.pageNum + 1;
}

function buildClosingSlide(ctx: SlideContext): void {
  const { pptx, report, theme, logoBase64 } = ctx;
  const closingSlide = pptx.addSlide();
  closingSlide.background = { color: theme.light };

  if (logoBase64) {
    closingSlide.addImage({
      data: logoBase64,
      x: 4,
      y: 2,
      w: 2,
      h: 1,
      sizing: { type: "contain", w: 2, h: 1 },
    });
  }

  closingSlide.addText("Thank You", {
    x: 0.5,
    y: 3.5,
    w: 9,
    h: 0.8,
    fontSize: 36,
    color: theme.primary,
    bold: true,
    align: "center",
  });

  closingSlide.addText(clean(report.client_name), {
    x: 0.5,
    y: 4.5,
    w: 9,
    h: 0.5,
    fontSize: 20,
    color: theme.text,
    align: "center",
  });

  closingSlide.addText("Powered by FunnelLift AI", {
    x: 0.5,
    y: 6.5,
    w: 9,
    h: 0.4,
    fontSize: 12,
    color: theme.muted,
    align: "center",
  });
}

// Map slide types to their builder functions
const SLIDE_BUILDERS: Record<SlideType, (ctx: SlideContext) => number> = {
  title: buildTitleSlide,
  executive_summary: buildExecutiveSummarySlide,
  kpi_overview: buildKpiOverviewSlide,
  forecast: buildForecastSlides,
  recommendations: buildRecommendationsSlide,
  data_quality: buildDataQualitySlide,
  confidence: buildConfidenceSlide,
  methodology: buildMethodologySlide,
  analyst_notes: buildAnalystNotesSlide,
  closing: ctx => {
    buildClosingSlide(ctx);
    return ctx.pageNum;
  },
};

// =============================================================================
// MAIN EXPORT FUNCTION
// =============================================================================

export async function buildPptxBuffer(
  report: ClientReportV2,
  branding?: BrandingSettings,
  config?: PptxExportConfig
): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.title = `${report.client_name ?? "Marketing"} Performance Report`;
  pptx.author = "FunnelLift AI";
  pptx.company = report.client_name ?? "FunnelLift";

  // Build theme from branding
  const theme: SlideTheme = {
    ...DEFAULT_THEME,
    primary: cleanHex(branding?.brand_primary_color),
  };

  // Load logo if available
  let logoBase64: string | null = null;
  if (branding?.logo_url) {
    logoBase64 = await loadLogoAsBase64(branding.logo_url);
  }

  let pageNum = 1;

  // Create shared context for all slide builders
  const ctx: SlideContext = {
    pptx,
    report,
    theme,
    logoBase64,
    pageNum,
  };

  // Get slide configuration (use defaults if not provided)
  const slideConfig = config?.slides ?? DEFAULT_SLIDE_CONFIG;
  const enabledSlides = slideConfig
    .filter(s => s.enabled)
    .sort((a, b) => a.order - b.order);

  // Always build title slide first (regardless of config order)
  pageNum = buildTitleSlide(ctx);
  ctx.pageNum = pageNum;

  // Build slides in configured order (skip title and closing - handled separately)
  for (const slide of enabledSlides) {
    if (slide.type === "title" || slide.type === "closing") {
      continue; // Title is always first, closing is always last
    }

    const builder = SLIDE_BUILDERS[slide.type];
    if (builder) {
      pageNum = builder({ ...ctx, pageNum });
      ctx.pageNum = pageNum;
    }
  }

  // Always build closing slide last (if enabled, which it should be by default)
  const closingEnabled = enabledSlides.some(s => s.type === "closing");
  if (closingEnabled) {
    buildClosingSlide({ ...ctx, pageNum });
  }

  // Generate buffer
  const buffer = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
  return buffer;
}
