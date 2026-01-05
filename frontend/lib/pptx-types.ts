/**
 * PowerPoint Export Types and Configuration
 *
 * Shared types used by both client (modal) and server (generation) code.
 * Kept separate from pptx-export.ts to avoid bundling Node.js-only code
 * (PptxGenJS) into client-side bundles.
 */

// =============================================================================
// SLIDE CONFIGURATION TYPES
// =============================================================================

export type SlideType =
  | "title"
  | "executive_summary"
  | "kpi_overview"
  | "forecast"
  | "recommendations"
  | "data_quality"
  | "confidence"
  | "methodology"
  | "analyst_notes"
  | "closing";

export interface SlideConfig {
  type: SlideType;
  enabled: boolean;
  order: number;
  label: string;
}

export interface PptxExportConfig {
  slides: SlideConfig[];
}

// =============================================================================
// DEFAULT CONFIGURATION
// =============================================================================

export const DEFAULT_SLIDE_CONFIG: SlideConfig[] = [
  { type: "title", enabled: true, order: 0, label: "Title Slide" },
  {
    type: "executive_summary",
    enabled: true,
    order: 1,
    label: "Executive Summary",
  },
  { type: "kpi_overview", enabled: true, order: 2, label: "KPI Overview" },
  { type: "forecast", enabled: true, order: 3, label: "Forecast Charts" },
  {
    type: "recommendations",
    enabled: true,
    order: 4,
    label: "Recommendations",
  },
  { type: "data_quality", enabled: true, order: 5, label: "Data Quality" },
  { type: "confidence", enabled: true, order: 6, label: "Confidence Summary" },
  { type: "methodology", enabled: true, order: 7, label: "Methodology" },
  { type: "analyst_notes", enabled: true, order: 8, label: "Analyst Notes" },
  { type: "closing", enabled: true, order: 99, label: "Closing Slide" },
];

// =============================================================================
// PRESET TEMPLATES
// =============================================================================

export const PRESET_TEMPLATES: Record<
  string,
  { label: string; slides: SlideConfig[] }
> = {
  full_report: {
    label: "Full Report",
    slides: DEFAULT_SLIDE_CONFIG,
  },
  executive_only: {
    label: "Executive Summary",
    slides: DEFAULT_SLIDE_CONFIG.map(s => ({
      ...s,
      enabled: [
        "title",
        "executive_summary",
        "kpi_overview",
        "closing",
      ].includes(s.type),
    })),
  },
  kpis_and_forecasts: {
    label: "KPIs + Forecasts",
    slides: DEFAULT_SLIDE_CONFIG.map(s => ({
      ...s,
      enabled: ["title", "kpi_overview", "forecast", "closing"].includes(
        s.type
      ),
    })),
  },
  data_deep_dive: {
    label: "Data Deep Dive",
    slides: DEFAULT_SLIDE_CONFIG.map(s => ({
      ...s,
      enabled: [
        "title",
        "kpi_overview",
        "data_quality",
        "confidence",
        "methodology",
        "closing",
      ].includes(s.type),
    })),
  },
};
