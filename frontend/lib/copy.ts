/**
 * FunnelLIFT AI Messaging & Sales Readiness Copy (Spec #4)
 *
 * Centralized copy tokens for disclaimers and sales objection handling.
 * Used by both web UI and PDF generation to ensure consistent messaging.
 *
 * DESIGN DECISIONS:
 * - Single source of truth for all user-facing messaging
 * - Concise copy (≤ 2-3 sentences) for compact callouts
 * - Style tokens match visual hierarchy (info/caution/muted)
 * - FAQ tagged for filtering and context
 */

export type DisclaimerStyle = "info" | "caution" | "muted";

export type FAQTag = "forecast" | "tracking" | "confidence" | "data" | "method";

export interface DisclaimerContent {
  title: string;
  body: string;
  style: DisclaimerStyle;
}

export interface FAQItem {
  q: string;
  a: string;
  tag: FAQTag;
}

/**
 * Core disclaimer messages for forecasts, data readiness, confidence, etc.
 *
 * USAGE:
 * - Server decides which disclaimers to include based on report state
 * - Frontend renders with appropriate styling and placement
 * - PDF uses same copy for consistency
 */
export const DISCLAIMERS = {
  forecasts_are_projections: {
    title: "Forecasts are projections",
    body: "FunnelLIFT AI uses historical performance and current trends to project likely outcomes. Actual results can vary due to market conditions, competition, or tracking changes. We monitor accuracy weekly and auto-adjust confidence accordingly.",
    style: "info" as DisclaimerStyle,
  },
  data_readiness_gathering: {
    title: "Data readiness affects reliability",
    body: "Insufficient samples this period (e.g., low clicks/leads). Derived metrics are temporarily unavailable. We will surface insights once thresholds are met.",
    style: "caution" as DisclaimerStyle,
  },
  data_readiness_limited: {
    title: "Data readiness affects reliability",
    body: "Low sample size — interpret results with caution. Additional data may change trends.",
    style: "caution" as DisclaimerStyle,
  },
  confidence_adjusts: {
    title: "Confidence adapts to recent accuracy",
    body: "If recent forecasts were off, FunnelLIFT AI lowers confidence. If accuracy improves, confidence recovers. You can view accuracy and interval coverage for transparency.",
    style: "info" as DisclaimerStyle,
  },
  external_factors: {
    title: "External factors may skew results",
    body: "Seasonality, competitor actions, or promotions can affect performance. Where detected, FunnelLIFT AI annotates the report.",
    style: "info" as DisclaimerStyle,
  },
  methodology_summary: {
    title: "How this is calculated",
    body: "Key rates use stabilized formulas (e.g., CVR with minimum-sample rules). Forecasts report median (P50) with upside/downside bands (P10–P90) and backtests for accuracy.",
    style: "muted" as DisclaimerStyle,
  },
} as const;

/**
 * Sales objection handling FAQ entries.
 *
 * USAGE:
 * - Display in sidebar panel (web) or compact page at end (PDF)
 * - Tag filtering allows contextual FAQ display
 * - Direct, short answers that build trust
 */
export const SALES_FAQ: FAQItem[] = [
  {
    q: "Your forecast was wrong — why trust it?",
    a: "FunnelLIFT AI shows both accuracy and confidence. If recent error increases, confidence decreases automatically and intervals widen. We also flag low-data periods. That transparency helps decide when to act and when to wait.",
    tag: "forecast",
  },
  {
    q: "We had zero leads — is the tracking broken?",
    a: 'The report marks zero-lead periods as "Gathering data" and suppresses derived metrics like CPL. FunnelLIFT AI also checks for anomalies and missing days to catch tracking issues early.',
    tag: "tracking",
  },
  {
    q: "What drives the confidence score?",
    a: "Sample size, stability, backtested forecast accuracy (MAPE), and interval coverage. The score updates weekly with new evidence.",
    tag: "confidence",
  },
  {
    q: "Do you account for seasonality or competitor changes?",
    a: "We annotate detected external factors and reduce confidence when they likely skew results. Optional integrations (SEMrush/Moz/Ahrefs) expand this signal.",
    tag: "method",
  },
  {
    q: "Can we see the math?",
    a: "Yes — the report includes a brief methodology and the web app offers a deeper view: rate formulas, smoothing, and forecast backtests.",
    tag: "method",
  },
  {
    q: "Is this a guarantee?",
    a: "No. It is a model-based projection with quantified uncertainty. We recommend monitoring and adjusting according to confidence and reliability.",
    tag: "forecast",
  },
];

/**
 * Footer disclaimer for legal/governance.
 * Appears at bottom of both web reports and PDF.
 */
export const FOOTER_DISCLAIMER =
  "This report contains model-based projections for planning; results are not guaranteed.";

/**
 * Helper function to get disclaimer content by readiness state.
 *
 * @param readiness - Current data readiness state
 * @returns Appropriate disclaimer content for the state
 */
export function getReadinessDisclaimer(
  readiness: "gathering" | "limited"
): DisclaimerContent {
  return readiness === "gathering"
    ? DISCLAIMERS.data_readiness_gathering
    : DISCLAIMERS.data_readiness_limited;
}

/**
 * Helper function to format accuracy chip text.
 *
 * @param weeks - Number of weeks of accuracy data
 * @param smape - Symmetric MAPE percentage
 * @param coverage - Interval coverage ratio
 * @returns Formatted chip text
 */
export function formatAccuracyChip(
  weeks: number,
  smape: number,
  coverage: number
): string {
  return `Accuracy (${weeks}w): sMAPE ${smape.toFixed(0)}% • Coverage ${coverage.toFixed(2)}`;
}

// ============================================================================
// HOMEPAGE COPY (Phase 1B - Competitive Enhancement)
// ============================================================================

/**
 * Homepage hero section copy.
 * Outcome-driven messaging focused on value, not features.
 */
export const HOMEPAGE_HERO = {
  headline: "Know where to spend your next ad dollar",
  headlineAccent: "before you waste it",
  subheadline:
    "FunnelLIFT AI monitors your ads, forecasts outcomes, and tells you exactly what to change.",
  taglines: [
    "Built for founders, not media buyers",
    "Multi-platform. Plain English. Actionable.",
  ],
} as const;

/**
 * "How FunnelLIFT Thinks" explainer cards.
 * Shows the 3-step process in simple terms.
 */
export const HOW_IT_WORKS_CARDS = [
  {
    icon: "📊",
    title: "Ingest",
    description: "We pull performance data across your ad platforms",
  },
  {
    icon: "🔍",
    title: "Analyze",
    description: "FunnelLIFT AI detects inefficiencies, saturation, and spend decay",
  },
  {
    icon: "✅",
    title: "Recommend",
    description: "You get specific, ranked actions tied to expected impact",
  },
] as const;

/**
 * "Why FunnelLIFT?" comparison points.
 * Differentiators vs. traditional dashboards.
 */
export const COMPARISON_POINTS = [
  {
    traditional: "Dashboards only",
    funnellift: "Plain-English recommendations",
  },
  {
    traditional: "Manual analysis",
    funnellift: "Forecasting included",
  },
  {
    traditional: "Built for agencies",
    funnellift: "Built for founders",
  },
  {
    traditional: "Single platform",
    funnellift: "Multi-platform unified",
  },
] as const;

/**
 * Health check CTA copy.
 */
export const HEALTH_CHECK_CTA = {
  title: "Not ready to connect?",
  description: "Get a free health check on your ad spend in 60 seconds.",
  buttonText: "Run Free Health Check",
  link: "/free/health-check",
} as const;

/**
 * Screenshot strip section for landing page.
 * Shows key product views with outcome-driven captions.
 */
export const SCREENSHOT_STRIP = [
  {
    title: "Dashboard Overview",
    caption: "Find wasted ad spend at a glance",
    alt: "FunnelLIFT dashboard showing KPIs and spend analysis",
    mockColor: "from-blue-500 to-indigo-600",
  },
  {
    title: "Recommendations",
    caption: "Plain-English actions ranked by impact",
    alt: "AI recommendations with specific, actionable advice",
    mockColor: "from-emerald-500 to-teal-600",
  },
  {
    title: "Forecasting",
    caption: "Forecast outcomes before you change budgets",
    alt: "Predictive forecasts with confidence intervals",
    mockColor: "from-purple-500 to-pink-600",
  },
] as const;
