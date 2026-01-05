/**
 * Goal-Widget Mapping
 *
 * Maps user goals from onboarding to prioritized widget selections.
 * Ensures Essentials mode users see widgets most relevant to their objectives.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #2
 */

/**
 * Primary goals from onboarding
 */
export type PrimaryGoal =
  | "leads"
  | "sales"
  | "revenue"
  | "roas"
  | "awareness"
  | "calls"
  | "store_visits"
  | "cost_optimization"
  | "channel_optimization";

/**
 * Widget configuration with priority
 */
export interface GoalWidget {
  id: string;
  priority: number; // 1 = highest priority
  required: boolean; // Must be shown if data available
  essentialsOnly: boolean; // Only show in Essentials mode
}

/**
 * Goal-to-widget priority mapping
 *
 * Each goal has a prioritized list of widgets. Higher priority widgets
 * are shown first in Essentials mode (limited to 7 widgets).
 */
export const GOAL_WIDGET_PRIORITY: Record<PrimaryGoal, GoalWidget[]> = {
  leads: [
    { id: "w_leads", priority: 1, required: true, essentialsOnly: false },
    { id: "w_cpl_trend", priority: 2, required: false, essentialsOnly: false },
    {
      id: "w_lead_quality",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_funnel_conversion",
      priority: 4,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_top_channels",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  sales: [
    {
      id: "w_revenue_trend",
      priority: 1,
      required: true,
      essentialsOnly: false,
    },
    { id: "w_conversions", priority: 2, required: true, essentialsOnly: false },
    { id: "w_aov", priority: 3, required: false, essentialsOnly: false },
    {
      id: "w_cart_funnel",
      priority: 4,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_top_channels",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  revenue: [
    {
      id: "w_revenue_trend",
      priority: 1,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_revenue_forecast",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_channel_revenue",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_aov", priority: 4, required: false, essentialsOnly: false },
    { id: "w_forecast", priority: 5, required: false, essentialsOnly: false },
    {
      id: "w_top_channels",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  roas: [
    { id: "w_roas", priority: 1, required: true, essentialsOnly: false },
    {
      id: "w_roas_by_platform",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_spend_efficiency",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_cost_curve", priority: 4, required: false, essentialsOnly: false },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_budget_pacing",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  awareness: [
    {
      id: "w_reach_frequency",
      priority: 1,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_impression_share",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_brand_search",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_audience_growth",
      priority: 4,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_social_reach",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_top_channels",
      priority: 7,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 8,
      required: true,
      essentialsOnly: true,
    },
  ],

  calls: [
    { id: "w_calls", priority: 1, required: true, essentialsOnly: false },
    {
      id: "w_cost_per_call",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_call_quality",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_peak_hours", priority: 4, required: false, essentialsOnly: false },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    { id: "w_geo_map", priority: 6, required: false, essentialsOnly: false },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  store_visits: [
    {
      id: "w_store_visits",
      priority: 1,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_cost_per_visit",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    { id: "w_geo_map", priority: 3, required: true, essentialsOnly: false },
    {
      id: "w_local_performance",
      priority: 4,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    { id: "w_peak_hours", priority: 6, required: false, essentialsOnly: false },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],

  cost_optimization: [
    { id: "w_cost_curve", priority: 1, required: true, essentialsOnly: false },
    {
      id: "w_spend_efficiency",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_wasted_spend",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_cpc_trends", priority: 4, required: false, essentialsOnly: false },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_budget_pacing",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    { id: "w_roas", priority: 7, required: false, essentialsOnly: false },
    {
      id: "w_recommendations",
      priority: 8,
      required: true,
      essentialsOnly: true,
    },
  ],

  channel_optimization: [
    {
      id: "w_top_channels",
      priority: 1,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_channel_comparison",
      priority: 2,
      required: true,
      essentialsOnly: false,
    },
    {
      id: "w_roas_by_platform",
      priority: 3,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_platform_recommendations",
      priority: 4,
      required: true,
      essentialsOnly: false,
    },
    { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
    {
      id: "w_budget_allocation",
      priority: 6,
      required: false,
      essentialsOnly: false,
    },
    {
      id: "w_recommendations",
      priority: 7,
      required: true,
      essentialsOnly: true,
    },
  ],
};

/**
 * Default widget fallback for unknown goals
 */
const DEFAULT_GOAL_WIDGETS: GoalWidget[] = [
  { id: "w_revenue_trend", priority: 1, required: true, essentialsOnly: false },
  { id: "w_top_channels", priority: 2, required: true, essentialsOnly: false },
  { id: "w_conversions", priority: 3, required: false, essentialsOnly: false },
  { id: "w_cost_curve", priority: 4, required: false, essentialsOnly: false },
  { id: "w_forecast", priority: 5, required: true, essentialsOnly: false },
  { id: "w_roas", priority: 6, required: false, essentialsOnly: false },
  {
    id: "w_recommendations",
    priority: 7,
    required: true,
    essentialsOnly: true,
  },
];

/**
 * Widget display names for UI
 */
export const WIDGET_DISPLAY_NAMES: Record<string, string> = {
  w_leads: "Lead Volume",
  w_cpl_trend: "Cost Per Lead Trend",
  w_lead_quality: "Lead Quality Score",
  w_funnel_conversion: "Funnel Conversion",
  w_revenue_trend: "Revenue Trend",
  w_revenue_forecast: "Revenue Forecast",
  w_channel_revenue: "Revenue by Channel",
  w_conversions: "Conversions",
  w_aov: "Average Order Value",
  w_cart_funnel: "Cart Funnel",
  w_roas: "Return on Ad Spend",
  w_roas_by_platform: "ROAS by Platform",
  w_spend_efficiency: "Spend Efficiency",
  w_cost_curve: "Cost Curve",
  w_budget_pacing: "Budget Pacing",
  w_reach_frequency: "Reach & Frequency",
  w_impression_share: "Impression Share",
  w_brand_search: "Brand Search Volume",
  w_audience_growth: "Audience Growth",
  w_social_reach: "Social Reach",
  w_calls: "Call Volume",
  w_cost_per_call: "Cost Per Call",
  w_call_quality: "Call Quality",
  w_peak_hours: "Peak Hours",
  w_store_visits: "Store Visits",
  w_cost_per_visit: "Cost Per Visit",
  w_local_performance: "Local Performance",
  w_geo_map: "Geographic Map",
  w_wasted_spend: "Wasted Spend",
  w_cpc_trends: "CPC Trends",
  w_top_channels: "Top Channels",
  w_channel_comparison: "Channel Comparison",
  w_platform_recommendations: "Platform Recommendations",
  w_budget_allocation: "Budget Allocation",
  w_forecast: "Forecast",
  w_recommendations: "Recommendations",
  w_market_trends: "Market Trends",
};

/**
 * Normalize goal string to PrimaryGoal type
 */
export function normalizeGoal(goal: string): PrimaryGoal | null {
  const normalized = goal.toLowerCase().replace(/[\s-_]+/g, "_");

  // Direct matches
  if (normalized in GOAL_WIDGET_PRIORITY) {
    return normalized as PrimaryGoal;
  }

  // Aliases
  const aliases: Record<string, PrimaryGoal> = {
    lead_generation: "leads",
    generate_leads: "leads",
    more_leads: "leads",
    increase_leads: "leads",
    increase_revenue: "revenue",
    grow_revenue: "revenue",
    more_sales: "sales",
    increase_sales: "sales",
    improve_roas: "roas",
    better_roas: "roas",
    return_on_ad_spend: "roas",
    brand_awareness: "awareness",
    increase_awareness: "awareness",
    more_calls: "calls",
    phone_calls: "calls",
    foot_traffic: "store_visits",
    in_store_visits: "store_visits",
    reduce_costs: "cost_optimization",
    lower_costs: "cost_optimization",
    cut_costs: "cost_optimization",
    optimize_channels: "channel_optimization",
    channel_mix: "channel_optimization",
  };

  return aliases[normalized] ?? null;
}

/**
 * Get prioritized widget list for a goal
 *
 * Returns widgets sorted by priority, filtered by mode if needed.
 */
export function getGoalWidgets(
  goal: string | null | undefined,
  mode: "essentials" | "pro" = "essentials"
): GoalWidget[] {
  const normalizedGoal = goal ? normalizeGoal(goal) : null;
  const widgets = normalizedGoal
    ? GOAL_WIDGET_PRIORITY[normalizedGoal]
    : DEFAULT_GOAL_WIDGETS;

  // Filter out essentials-only widgets for pro mode
  const filtered =
    mode === "pro" ? widgets.filter(w => !w.essentialsOnly) : widgets;

  // Sort by priority
  return [...filtered].sort((a, b) => a.priority - b.priority);
}

/**
 * Get widget IDs for a goal, limited by count
 *
 * Primary function used by dashboard generator.
 */
export function pickGoalWidgets(
  goal: string | null | undefined,
  limit: number = 7,
  mode: "essentials" | "pro" = "essentials"
): string[] {
  const widgets = getGoalWidgets(goal, mode);
  return widgets.slice(0, limit).map(w => w.id);
}

/**
 * Merge goal widgets with other widget sources
 *
 * Combines goal-based priorities with industry and data source widgets,
 * ensuring goal widgets take priority while preserving variety.
 */
export function mergeWidgetSources(
  goalWidgets: string[],
  industryWidgets: string[],
  sourceWidgets: string[],
  limit: number = 7
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  // Add goal widgets first (highest priority)
  for (const w of goalWidgets) {
    if (!seen.has(w)) {
      seen.add(w);
      result.push(w);
    }
  }

  // Add industry widgets next
  for (const w of industryWidgets) {
    if (!seen.has(w)) {
      seen.add(w);
      result.push(w);
    }
  }

  // Add source widgets last
  for (const w of sourceWidgets) {
    if (!seen.has(w)) {
      seen.add(w);
      result.push(w);
    }
  }

  return result.slice(0, limit);
}

/**
 * Get recommended widgets for multiple goals
 *
 * When user has multiple goals, combines and deduplicates widgets.
 */
export function pickMultiGoalWidgets(
  goals: string[],
  limit: number = 7,
  mode: "essentials" | "pro" = "essentials"
): string[] {
  if (!goals || goals.length === 0) {
    return pickGoalWidgets(null, limit, mode);
  }

  // Get widgets for each goal
  const allWidgets: GoalWidget[] = [];
  for (const goal of goals) {
    const goalWidgets = getGoalWidgets(goal, mode);
    allWidgets.push(...goalWidgets);
  }

  // Deduplicate and re-sort by average priority
  const widgetPriorities = new Map<string, number[]>();
  for (const w of allWidgets) {
    if (!widgetPriorities.has(w.id)) {
      widgetPriorities.set(w.id, []);
    }
    widgetPriorities.get(w.id)!.push(w.priority);
  }

  // Calculate average priority for each widget
  const sortedWidgets = Array.from(widgetPriorities.entries())
    .map(([id, priorities]) => ({
      id,
      avgPriority: priorities.reduce((a, b) => a + b, 0) / priorities.length,
    }))
    .sort((a, b) => a.avgPriority - b.avgPriority);

  return sortedWidgets.slice(0, limit).map(w => w.id);
}

/**
 * Validate widget availability
 *
 * Filters widgets based on available data sources and metrics.
 */
export function filterAvailableWidgets(
  widgets: string[],
  availableCategories: string[],
  availableMetrics: string[]
): string[] {
  // Widget requirements (simplified version)
  const requirements: Record<
    string,
    { categories?: string[]; metrics?: string[] }
  > = {
    w_roas: { categories: ["ads"], metrics: ["spend", "revenue"] },
    w_leads: { categories: ["crm", "ads"], metrics: ["leads"] },
    w_calls: { metrics: ["calls"] },
    w_revenue_trend: { metrics: ["revenue"] },
    w_conversions: { metrics: ["conversions"] },
    w_forecast: { metrics: ["revenue", "conversions", "leads"] },
  };

  return widgets.filter(w => {
    const req = requirements[w];
    if (!req) return true; // No requirements = always show

    const categoryOk =
      !req.categories ||
      req.categories.some(c => availableCategories.includes(c));
    const metricOk =
      !req.metrics || req.metrics.some(m => availableMetrics.includes(m));

    return categoryOk || metricOk;
  });
}
