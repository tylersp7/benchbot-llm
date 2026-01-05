/**
 * PDF Generation API with Clerk Authentication
 *
 * SECURITY:
 * - Requires authenticated Clerk user session
 * - Validates user is signed in before generating PDF
 * - Rate limiting recommended in production
 */

import type { NextApiRequest, NextApiResponse } from "next";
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
  ForecastDTO,
  ReliabilityWarning,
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
  // NOTE: Using standard character class instead of Unicode properties (\p{L}\p{N})
  // for Babel compatibility (Babel doesn't support Unicode property escapes without plugin)
  return cleaned.replace(/^[^a-zA-Z0-9]+/, "").trim();
}

// Alias for backward compatibility
function stripMarkdown(value: string | undefined): string {
  return sanitizeText(value);
}

const COST_METRICS = new Set(["CPL", "CPA", "CPC", "CPM"]);
const normalizeZero = (value: number, epsilon = 1e-6) =>
  Math.abs(value) < epsilon ? 0 : value;

const tidySentence = (input?: string | null) =>
  sanitizeText(input || "")
    .replace(/\s*-\s*/g, " — ")
    .replace(/\s{2,}/g, " ")
    .replace(/(Efficiency|Interpretation)\s+/g, "$1. ")
    .replace(/-0\.0%/g, "0.0%")
    .trim();

const fmtPercent = (value?: number | null) => {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const normalized = normalizeZero(value);
  if (normalized === 0) return "0.0%";
  const sign = normalized > 0 ? "+" : "−";
  return `${sign}${(Math.abs(normalized) * 100).toFixed(1)}%`;
};

const levelFromScore = (score: number) => {
  if (score >= 80) return "High";
  if (score >= 60) return "Moderate";
  return "Low";
};

const uniqueSentences = (source: string[] = [], cap = 4) => {
  const parts = source
    .flatMap(item => item.split(/[.,•;]\s*/))
    .map(part => sanitizeText(part))
    .filter(Boolean);
  return Array.from(new Set(parts)).slice(0, cap);
};

const RELIABILITY_STYLES: Record<
  ReliabilityWarning["level"],
  {
    background: [number, number, number];
    border: [number, number, number];
    icon: string;
  }
> = {
  info: { background: BACKGROUNDS.info, border: COLORS.info, icon: "ℹ️" },
  caution: { background: [255, 251, 235], border: COLORS.warning, icon: "⚠️" },
  critical: { background: [254, 242, 242], border: COLORS.bad, icon: "⛔" },
};

function highestReliabilityLevel(
  reasons: ReliabilityWarning[]
): ReliabilityWarning["level"] {
  if (reasons.some(reason => reason.level === "critical")) return "critical";
  if (reasons.some(reason => reason.level === "caution")) return "caution";
  return "info";
}

function ensurePage(doc: jsPDF, y: number, neededHeight: number): number {
  const limit = doc.internal.pageSize.getHeight() - PAGE.marginY;
  if (y + neededHeight > limit) {
    doc.addPage();
    return PAGE.marginY;
  }
  return y;
}

function drawPagedCallout(
  doc: jsPDF,
  startY: number,
  options: {
    title: string;
    body?: string;
    bullets?: string[];
  }
): number {
  const title = sanitizeText(options.title);
  const body = sanitizeText(options.body || "");
  const bullets = (options.bullets || [])
    .map(b => sanitizeText(b))
    .filter(Boolean);

  const x = PAGE.marginX;
  const width = PAGE.width - PAGE.marginX * 2;
  const pad = 4;
  const lineHeight = 5;
  const radius = 3;

  const titleLines = doc.splitTextToSize(title, width - 12);
  const bodyLines = body ? doc.splitTextToSize(body, width - 12) : [];
  const bulletLines = bullets.flatMap(item =>
    doc.splitTextToSize(`• ${item}`, width - 12)
  );

  let cursorY = startY;

  // Render title block
  const titleHeight = pad * 2 + titleLines.length * lineHeight;
  cursorY = ensurePage(doc, cursorY, titleHeight);
  doc.setFillColor(...BACKGROUNDS.info);
  doc.setDrawColor(...COLORS.info);
  doc.setLineWidth(2.5);
  doc.roundedRect(x, cursorY, width, titleHeight, radius, radius, "FD");
  doc.line(x + 4, cursorY + 4, x + 4, cursorY + titleHeight - 4);
  doc.setTextColor(...COLORS.text);
  setFont(doc, FONTS.h3, "bold");
  doc.text(titleLines, x + 10, cursorY + pad + 4, { lineHeightFactor: 1.25 });
  cursorY += titleHeight + 4;

  const renderSection = (lines: string[], extraGap = 6) => {
    if (!lines.length) return;
    const height = pad * 2 + lines.length * lineHeight;
    cursorY = ensurePage(doc, cursorY, height);
    doc.setFillColor(...BACKGROUNDS.info);
    doc.setDrawColor(...COLORS.info);
    doc.setLineWidth(2.5);
    doc.roundedRect(x, cursorY, width, height, radius, radius, "FD");
    doc.line(x + 4, cursorY + 4, x + 4, cursorY + height - 4);
    doc.setTextColor(...COLORS.text);
    setFont(doc, FONTS.body);
    doc.text(lines, x + 10, cursorY + pad + 4, { lineHeightFactor: 1.3 });
    cursorY += height + extraGap;
  };

  if (bodyLines.length) {
    renderSection(bodyLines);
  }

  if (bulletLines.length) {
    renderSection(bulletLines);
  }

  doc.setLineWidth(0.2);
  doc.setDrawColor(...COLORS.light);
  return cursorY;
}

function renderExecutiveSummary(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const summary = report.ai?.executive_summary;
  const interpretation = stripMarkdown(report.interpretation);

  const bulletPoints = summary?.what_happened?.map(tidySentence) ?? [];
  const bodyCandidates = [
    summary?.efficiency,
    summary?.interpretation,
    interpretation,
  ]
    .map(tidySentence)
    .filter(Boolean);

  if (bulletPoints.length === 0 && bodyCandidates.length === 0) {
    return y;
  }

  y = drawPagedCallout(doc, y, {
    title: "Executive Summary",
    body: bodyCandidates.join("\n\n"),
    bullets: uniqueSentences(bulletPoints, 5),
  });

  return drawDivider(doc, y);
}

/**
 * SPEC #3: Render global readiness banner
 * Shows data maturity state at top of report
 */
function renderGlobalReadinessBanner(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const readiness = report.globalReadiness;
  if (!readiness || readiness === "ready") return y;

  const config = {
    gathering: {
      background: [255, 251, 235] as [number, number, number], // amber-50
      border: [245, 158, 11] as [number, number, number], // amber-500
      icon: "⚠️",
      title: "Gathering Data",
      body: "Some metrics are suppressed until enough samples are collected. Derived KPIs (CPL, CVR) will appear once minimum data thresholds are met.",
    },
    limited: {
      background: [254, 252, 232] as [number, number, number], // yellow-50
      border: [234, 179, 8] as [number, number, number], // yellow-600
      icon: "ℹ️",
      title: "Limited Data",
      body: "Small sample sizes detected. Interpret derived metrics with caution as they may change significantly as more data accumulates.",
    },
  };

  const settings = config[readiness];
  y = renderCallout(doc, y, {
    title: settings.title,
    icon: settings.icon,
    body: settings.body,
    background: settings.background,
    borderColor: settings.border,
  });

  return drawDivider(doc, y);
}

function renderZeroLeadGuidance(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  const guidance = report.zeroLeadGuidance;
  if (!guidance) return y;

  const variantStyles = {
    gathering: {
      background: [255, 251, 235] as [number, number, number],
      border: [217, 119, 6] as [number, number, number],
      icon: "🚦",
    },
    limited: {
      background: [254, 252, 232] as [number, number, number],
      border: [202, 138, 4] as [number, number, number],
      icon: "⏳",
    },
  };

  const styles =
    variantStyles[guidance.readinessState] ?? variantStyles.gathering;

  const footnote =
    guidance.actions.length > 0
      ? guidance.actions
          .map((action, index) => `${index + 1}. ${action}`)
          .join("\n")
      : undefined;

  y = renderCallout(doc, y, {
    title: guidance.headline,
    icon: styles.icon,
    bullets: guidance.bullets,
    body: guidance.actions.length ? "Suggested next steps:" : undefined,
    footnote,
    background: styles.background,
    borderColor: styles.border,
  });

  return drawDivider(doc, y);
}

function renderInsights(doc: jsPDF, report: ClientReportV2, y: number): number {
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

function renderMetricsTable(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
  if (!Array.isArray(report.high_level) || report.high_level.length === 0) {
    return y;
  }

  const normalizeZero = (value: number, epsilon = 1e-6) =>
    Math.abs(value) < epsilon ? 0 : value;

  const formatChange = (
    value: number | null | undefined
  ): { label: string; numeric: number | null } => {
    if (value === null || value === undefined || !Number.isFinite(value)) {
      return { label: "—", numeric: null };
    }
    const normalized = normalizeZero(value);
    return { label: fmtPercent(value), numeric: normalized };
  };

  y = sectionHeader(doc, "Key Performance Metrics", y, {
    subtitle: "Current vs previous period with direction of travel",
  });

  const rows = report.high_level.map(metric => {
    // SPEC #3: Use backend suppression flags instead of deriving from reliability
    const suppressValues = metric.suppressed ?? false;
    const isGatheringData =
      metric.readiness === "gathering" && metric.current === 0;

    const change =
      metric.pct_change === null || metric.pct_change === undefined
        ? null
        : metric.pct_change;
    const changeFormatting = suppressValues
      ? { label: "N/A", numeric: null }
      : formatChange(change);

    // SPEC #3: Show "—" for gathering data, "N/A" for suppressed
    let currentDisplay = suppressValues
      ? "N/A"
      : isGatheringData
        ? "—"
        : formatMetricValue(metric.label, metric.current);
    let previousDisplay = suppressValues
      ? "N/A"
      : formatMetricValue(metric.label, metric.previous);

    // Legacy: Handle zero cost metrics
    if (
      COST_METRICS.has(metric.label) &&
      normalizeZero(metric.current ?? 0) === 0 &&
      !suppressValues
    ) {
      currentDisplay = "N/A";
    }

    if (
      COST_METRICS.has(metric.label) &&
      normalizeZero(metric.previous ?? 0) === 0 &&
      !suppressValues
    ) {
      previousDisplay = "N/A";
    }

    return {
      metric: metric.label,
      current: currentDisplay,
      previous: previousDisplay,
      changeLabel: changeFormatting.label,
      changeValue: changeFormatting.numeric,
      trend: suppressValues ? "flat" : (metric.trend_direction ?? "flat"),
    };
  });

  y = renderKpiTable(doc, rows, y + 4);

  // SPEC #3: Show suppression reasons for suppressed metrics
  const suppressedMetrics =
    report.high_level?.filter(
      metric => metric.suppressed && metric.suppressedReason
    ) ?? [];

  suppressedMetrics.forEach(metric => {
    y = renderCallout(doc, y, {
      title: `${metric.label} — Data Gathering`,
      icon: "⚠️",
      body: metric.suppressedReason,
      background: [255, 251, 235], // amber-50
      borderColor: COLORS.warning,
    });
  });

  // Show reliability warnings for metrics that have reliability data
  const unreliableMetrics =
    report.high_level?.filter(
      metric => metric.reliability && metric.reliability.reasons.length > 0
    ) ?? [];

  unreliableMetrics.forEach(metric => {
    const reliability = metric.reliability!;
    const level = highestReliabilityLevel(reliability.reasons);
    const style = RELIABILITY_STYLES[level];
    const bullets = reliability.reasons.map(reason => {
      const details =
        reason.details && Object.keys(reason.details).length > 0
          ? Object.entries(reason.details)
              .map(([key, value]) => `${key}: ${String(value)}`)
              .join(" • ")
          : "";
      return details ? `${reason.message} (${details})` : reason.message;
    });

    y = renderCallout(doc, y, {
      title: `Data Reliability — ${metric.label}`,
      icon: style.icon,
      bullets,
      body: reliability.minSampleNote,
      background: style.background,
      borderColor: style.border,
    });
  });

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
  const reliabilityWarnings = report.globalWarnings ?? [];
  let hasRendered = false;

  if (warnings.length > 0) {
    const bullets = warnings.map(warning => {
      const severity = warning.severity
        ? `[${warning.severity.toUpperCase()}] `
        : "";
      const affected = warning.affected_metrics?.length
        ? ` (Affects: ${warning.affected_metrics.join(", ")})`
        : "";
      return `${severity}${warning.message}${affected}`;
    });

    y = renderCallout(doc, y, {
      title: "Data Quality Alerts",
      icon: "⚠️",
      bullets,
      background: [255, 247, 237],
      borderColor: COLORS.warning,
      footnote:
        "Check source platforms for tracking issues or reconcile anomalies before presenting.",
    });
    hasRendered = true;
  }

  if (reliabilityWarnings.length > 0) {
    const level = highestReliabilityLevel(reliabilityWarnings);
    const style = RELIABILITY_STYLES[level];
    const bullets = reliabilityWarnings.map(warning => {
      const details =
        warning.details && Object.keys(warning.details).length > 0
          ? Object.entries(warning.details)
              .map(([key, value]) => `${key}: ${String(value)}`)
              .join(" • ")
          : "";
      return details ? `${warning.message} (${details})` : warning.message;
    });

    y = renderCallout(doc, y, {
      title: "Data Reliability Notices",
      icon: style.icon,
      bullets,
      background: style.background,
      borderColor: style.border,
      footnote:
        "Use caution when sharing metrics flagged as unreliable; collect additional data if possible.",
    });
    hasRendered = true;
  }

  return hasRendered ? drawDivider(doc, y) : y;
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
  const unreliableMetrics = new Set(
    (report.high_level ?? [])
      .filter(metric => metric.reliability && !metric.reliability.isReliable)
      .map(metric => metric.label.toLowerCase())
  );

  const referencesUnreliableMetric = (
    content?: string | string[] | null
  ): boolean => {
    if (!content || unreliableMetrics.size === 0) return false;
    const values = Array.isArray(content) ? content : [content];
    return values.some(text => {
      const normalized = text.toLowerCase();
      return Array.from(unreliableMetrics).some(metric =>
        normalized.includes(metric)
      );
    });
  };

  report.recommendations.forEach((rec, index) => {
    const icon = numberIcons[index] ?? "🔹";
    const actions =
      rec.actions?.map(action => action.trim()).filter(Boolean) ?? [];
    const bullets =
      actions.length > 0
        ? actions
        : rec.success_metric
          ? [rec.success_metric]
          : [];
    const confidence =
      typeof rec.confidence === "number"
        ? `Confidence: ${(rec.confidence > 1
            ? rec.confidence
            : rec.confidence * 100
          ).toFixed(0)}%`
        : undefined;
    const baseTitle = rec.title || actions[0] || "Recommendation";
    const horizonSuffix = rec.horizon ? ` (${rec.horizon})` : "";
    const needsReliabilityTag =
      referencesUnreliableMetric(baseTitle) ||
      referencesUnreliableMetric(rec.success_metric) ||
      referencesUnreliableMetric(actions);
    const titleWithReliability =
      needsReliabilityTag &&
      !baseTitle.toLowerCase().includes("data reliability: low")
        ? `${baseTitle}${horizonSuffix} (data reliability: low)`
        : `${baseTitle}${horizonSuffix}`;

    y = renderCallout(doc, y, {
      title: titleWithReliability,
      icon,
      bullets,
      body: confidence || undefined,
      footnote: rec.success_metric
        ? `Target: ${rec.success_metric}`
        : undefined,
      background: BACKGROUNDS.neutral,
      borderColor: COLORS.primary,
    });
  });

  return drawDivider(doc, y);
}

function renderAnalystNotes(
  doc: jsPDF,
  report: ClientReportV2,
  y: number
): number {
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
    entries.reduce((total, [, entry]) => total + entry.score, 0) /
    entries.length;

  y = sectionHeader(doc, "Confidence Summary", y, {
    subtitle: `Average confidence score ${averageScore.toFixed(0)} across ${entries.length} metrics`,
  });

  y = renderCallout(doc, y, {
    title: "Highlights",
    icon: "🛡️",
    bullets: entries.slice(0, 3).map(([metric, entry]) => {
      const bandLabel = levelFromScore(entry.score);
      return `${metric}: ${bandLabel} (${entry.score.toFixed(0)})`;
    }),
    background: BACKGROUNDS.accent,
    borderColor: COLORS.primary,
  });

  const rows = entries.map(([metric, entry]) => [
    metric,
    levelFromScore(entry.score).toUpperCase(),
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

  forecast.blocks.forEach(block => {
    const titleLower = block.title.toLowerCase();
    const icon = titleLower.includes("driver")
      ? "🔍"
      : titleLower.includes("monitor")
        ? "🛎️"
        : "🔮";

    const sanitizedSummary = tidySentence(block.summary);
    const isDriverBlock =
      titleLower.includes("driver") || titleLower.includes("note");
    const bulletList = block.bullets
      ? isDriverBlock
        ? uniqueSentences(block.bullets)
        : block.bullets.map(tidySentence)
      : [];

    y = renderCallout(doc, y, {
      title: block.title,
      icon,
      body: sanitizedSummary || undefined,
      bullets: bulletList,
      background: BACKGROUNDS.info,
      borderColor: COLORS.primary,
    });

    if (block.table) {
      const MAX_ROWS = 7;
      const totalRows = block.table.rows.length;
      const trimmedRows = block.table.rows.slice(0, MAX_ROWS);

      y = renderTable(doc, {
        startY: y,
        columns: block.table.headers.map((header, idx) => ({
          label: header,
          align: block.table?.columnAlign?.[idx] || "left",
        })),
        rows: trimmedRows,
        zebra: true,
      });

      if (totalRows > MAX_ROWS) {
        setFont(doc, FONTS.small);
        doc.setTextColor(...COLORS.muted);
        doc.text(
          `+ ${totalRows - MAX_ROWS} additional rows available in the full web report`,
          PAGE.marginX,
          y
        );
        doc.setTextColor(...COLORS.text);
        y += 6;
      }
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
    if (forecast.reliability && forecast.reliability.reasons.length > 0) {
      const level = highestReliabilityLevel(forecast.reliability.reasons);
      const style = RELIABILITY_STYLES[level];
      const bullets = forecast.reliability.reasons.map(reason => {
        const details =
          reason.details && Object.keys(reason.details).length > 0
            ? Object.entries(reason.details)
                .map(([key, value]) => `${key}: ${String(value)}`)
                .join(" • ")
            : "";
        return details ? `${reason.message} (${details})` : reason.message;
      });

      y = renderCallout(doc, y, {
        title: `Forecast Reliability — ${forecast.metric}`,
        icon: style.icon,
        bullets,
        body: forecast.reliability.minSampleNote,
        background: style.background,
        borderColor: style.border,
      });
    }
    y = renderForecastBlocks(doc, forecast, y);
  });

  return y;
}

export async function buildPdfBuffer(
  report: ClientReportV2,
  brandingSettings?: {
    logo_url: string | null;
    brand_primary_color: string | null;
  }
): Promise<Buffer> {
  const doc = new jsPDF();
  registerNotoSans(doc);
  setFont(doc, FONTS.body);
  doc.setTextColor(...COLORS.text);

  // drawHeaderBand expects hex string; use brandingSettings or fallback to default hex
  const brandColorHex = brandingSettings?.brand_primary_color ?? "#4F46E5";
  await drawHeaderBand(doc, report, brandColorHex, brandingSettings?.logo_url);

  let y = 48;
  // SPEC #3: Show global readiness banner first if data is not ready
  y = renderGlobalReadinessBanner(doc, report, y);
  y = renderZeroLeadGuidance(doc, report, y);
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

    const { report } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    validateOrgScopedRequest(report, auth);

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
      console.error("Failed to fetch org branding settings for PDF:", dbError);
      // Continue without custom branding if fetching fails
    }

    const reportV2 = adaptReportToV2(report);
    const buffer = await buildPdfBuffer(reportV2, brandingSettings);
    const filename = `${(reportV2.client_name ?? "FunnelLIFT AI")
      .replace(/\s+/g, "_")
      .replace(/[^A-Za-z0-9_]/g, "")}_Report_${
      new Date().toISOString().split("T")[0]
    }.pdf`;

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "report.download",
      resource: "report",
      refId: reportV2.report_id ?? undefined,
      meta: {
        format: "pdf",
        filename,
      },
    });

    return res.status(200).json({
      success: true,
      pdf: buffer.toString("base64"),
      filename,
    });
  } catch (error) {
    console.error("PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate PDF" });
  }
}
