/**
 * Dashboard Templates for FunnelLIFT Simplified
 *
 * Per spec: Create 2-3 templates per industry category with opinionated widget defaults
 */

export type WidgetType =
  | "kpi_tile"
  | "line_chart"
  | "bar_chart"
  | "forecast_card"
  | "recommendations"
  | "map_widget";

export interface WidgetTemplate {
  id: string;
  type: WidgetType;
  title: string;
  metrics: string[];
  config?: Record<string, unknown>;
}

export interface DashboardTemplate {
  id: string;
  name: string;
  description: string;
  industries: string[];
  goals: string[];
  widgets: WidgetTemplate[];
  defaultKpis: string[];
}

// Widget definitions reusable across templates
const WIDGET_LIBRARY: Record<string, WidgetTemplate> = {
  // KPI Tiles
  spend_kpi: {
    id: "spend_kpi",
    type: "kpi_tile",
    title: "Total Spend",
    metrics: ["spend"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  leads_kpi: {
    id: "leads_kpi",
    type: "kpi_tile",
    title: "Total Leads",
    metrics: ["conversions"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  cpl_kpi: {
    id: "cpl_kpi",
    type: "kpi_tile",
    title: "Cost per Lead",
    metrics: ["cpl"],
    config: { showDelta: true, deltaCompare: "7d", lowerIsBetter: true },
  },
  revenue_kpi: {
    id: "revenue_kpi",
    type: "kpi_tile",
    title: "Revenue",
    metrics: ["revenue"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  roas_kpi: {
    id: "roas_kpi",
    type: "kpi_tile",
    title: "ROAS",
    metrics: ["roas"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  orders_kpi: {
    id: "orders_kpi",
    type: "kpi_tile",
    title: "Orders",
    metrics: ["orders"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  sessions_kpi: {
    id: "sessions_kpi",
    type: "kpi_tile",
    title: "Website Sessions",
    metrics: ["sessions"],
    config: { showDelta: true, deltaCompare: "7d" },
  },
  calls_kpi: {
    id: "calls_kpi",
    type: "kpi_tile",
    title: "Phone Calls",
    metrics: ["calls"],
    config: { showDelta: true, deltaCompare: "7d" },
  },

  // Line Charts
  spend_trend: {
    id: "spend_trend",
    type: "line_chart",
    title: "Spend Over Time",
    metrics: ["spend"],
    config: { timeRange: "30d" },
  },
  leads_trend: {
    id: "leads_trend",
    type: "line_chart",
    title: "Leads Over Time",
    metrics: ["conversions"],
    config: { timeRange: "30d" },
  },
  revenue_trend: {
    id: "revenue_trend",
    type: "line_chart",
    title: "Revenue Over Time",
    metrics: ["revenue"],
    config: { timeRange: "30d" },
  },
  traffic_trend: {
    id: "traffic_trend",
    type: "line_chart",
    title: "Website Traffic",
    metrics: ["sessions", "pageviews"],
    config: { timeRange: "30d" },
  },

  // Bar Charts
  channel_comparison: {
    id: "channel_comparison",
    type: "bar_chart",
    title: "Performance by Channel",
    metrics: ["spend", "conversions", "roas"],
    config: { groupBy: "source_type" },
  },
  campaign_comparison: {
    id: "campaign_comparison",
    type: "bar_chart",
    title: "Top Campaigns",
    metrics: ["spend", "conversions"],
    config: { groupBy: "campaign", limit: 5 },
  },

  // Forecast Cards
  leads_forecast: {
    id: "leads_forecast",
    type: "forecast_card",
    title: "Lead Forecast",
    metrics: ["conversions"],
    config: { horizonDays: 7, showConfidence: true },
  },
  revenue_forecast: {
    id: "revenue_forecast",
    type: "forecast_card",
    title: "Revenue Forecast",
    metrics: ["revenue"],
    config: { horizonDays: 7, showConfidence: true },
  },
  spend_forecast: {
    id: "spend_forecast",
    type: "forecast_card",
    title: "Spend Forecast",
    metrics: ["spend"],
    config: { horizonDays: 7, showConfidence: true },
  },

  // Recommendations
  recommendations: {
    id: "recommendations",
    type: "recommendations",
    title: "Recommendations",
    metrics: [],
    config: { maxItems: 3 },
  },

  // Map Widget (optional V1)
  geo_performance: {
    id: "geo_performance",
    type: "map_widget",
    title: "Performance by Region",
    metrics: ["conversions", "cpl"],
    config: { mapType: "state" },
  },
};

// Industry-specific dashboard templates
export const DASHBOARD_TEMPLATES: DashboardTemplate[] = [
  // Local Services Template (HVAC, Plumbing, Roofing, etc.)
  {
    id: "local_services",
    name: "Local Services",
    description:
      "For home services businesses like HVAC, plumbing, roofing, and contractors",
    industries: [
      "home_services",
      "automotive",
      "fitness_wellness",
      "restaurant_food",
    ],
    goals: ["leads", "calls", "store_visits"],
    widgets: [
      WIDGET_LIBRARY.leads_kpi,
      WIDGET_LIBRARY.cpl_kpi,
      WIDGET_LIBRARY.spend_kpi,
      WIDGET_LIBRARY.leads_trend,
      WIDGET_LIBRARY.leads_forecast,
      WIDGET_LIBRARY.channel_comparison,
      WIDGET_LIBRARY.recommendations,
    ],
    defaultKpis: ["Leads", "CPL", "Spend", "Clicks", "CTR"],
  },

  // Ecommerce Template
  {
    id: "ecommerce",
    name: "Ecommerce",
    description: "For online retail and ecommerce businesses",
    industries: ["ecommerce"],
    goals: ["sales"],
    widgets: [
      WIDGET_LIBRARY.revenue_kpi,
      WIDGET_LIBRARY.roas_kpi,
      WIDGET_LIBRARY.orders_kpi,
      WIDGET_LIBRARY.spend_kpi,
      WIDGET_LIBRARY.revenue_trend,
      WIDGET_LIBRARY.revenue_forecast,
      WIDGET_LIBRARY.channel_comparison,
      WIDGET_LIBRARY.recommendations,
    ],
    defaultKpis: ["Revenue", "ROAS", "Orders", "AOV", "Spend"],
  },

  // Professional Services Template (B2B SaaS, Consulting, Legal, etc.)
  {
    id: "professional_services",
    name: "Professional Services",
    description:
      "For B2B, SaaS, consulting, legal, and professional service businesses",
    industries: [
      "b2b_saas",
      "b2b_services",
      "legal",
      "financial_services",
      "healthcare",
      "professional_services",
      "education",
      "real_estate",
    ],
    goals: ["leads"],
    widgets: [
      WIDGET_LIBRARY.leads_kpi,
      WIDGET_LIBRARY.cpl_kpi,
      WIDGET_LIBRARY.spend_kpi,
      WIDGET_LIBRARY.sessions_kpi,
      WIDGET_LIBRARY.leads_trend,
      WIDGET_LIBRARY.leads_forecast,
      WIDGET_LIBRARY.channel_comparison,
      WIDGET_LIBRARY.traffic_trend,
      WIDGET_LIBRARY.recommendations,
    ],
    defaultKpis: ["Leads", "CPL", "Spend", "Sessions", "Conversion Rate"],
  },

  // Awareness/Brand Template
  {
    id: "awareness",
    name: "Brand Awareness",
    description: "For businesses focused on reach and brand awareness",
    industries: ["nonprofit", "hospitality"],
    goals: ["awareness"],
    widgets: [
      WIDGET_LIBRARY.sessions_kpi,
      WIDGET_LIBRARY.spend_kpi,
      WIDGET_LIBRARY.traffic_trend,
      WIDGET_LIBRARY.spend_trend,
      WIDGET_LIBRARY.channel_comparison,
      WIDGET_LIBRARY.recommendations,
    ],
    defaultKpis: ["Impressions", "Reach", "Clicks", "CTR", "Spend"],
  },
];

// Default template when no match is found
export const DEFAULT_TEMPLATE: DashboardTemplate = {
  id: "default",
  name: "Standard Dashboard",
  description: "A balanced dashboard for general use",
  industries: [],
  goals: [],
  widgets: [
    WIDGET_LIBRARY.spend_kpi,
    WIDGET_LIBRARY.leads_kpi,
    WIDGET_LIBRARY.spend_trend,
    WIDGET_LIBRARY.leads_forecast,
    WIDGET_LIBRARY.channel_comparison,
    WIDGET_LIBRARY.recommendations,
  ],
  defaultKpis: ["Spend", "Clicks", "Conversions", "CPA"],
};

/**
 * Select the best dashboard template based on industry and primary goal
 */
export function selectDashboardTemplate(
  industry?: string,
  primaryGoal?: string
): DashboardTemplate {
  // First, try to match by primary goal
  if (primaryGoal) {
    const goalMatch = DASHBOARD_TEMPLATES.find(t =>
      t.goals.includes(primaryGoal)
    );
    if (goalMatch) return goalMatch;
  }

  // Then, try to match by industry
  if (industry) {
    const industryMatch = DASHBOARD_TEMPLATES.find(t =>
      t.industries.includes(industry)
    );
    if (industryMatch) return industryMatch;
  }

  // Fall back to default
  return DEFAULT_TEMPLATE;
}

/**
 * Generate widgets based on template and connected data sources
 */
export function generateWidgetsForDashboard(
  template: DashboardTemplate,
  connectedSources: string[],
  options: {
    includeForecasting?: boolean;
    includeGeoMap?: boolean;
    budgetRange?: string;
  } = {}
): Array<{ id: string; position: number; config?: Record<string, unknown> }> {
  const widgets: Array<{
    id: string;
    position: number;
    config?: Record<string, unknown>;
  }> = [];
  let position = 1;

  // Add widgets from template
  for (const widget of template.widgets) {
    widgets.push({
      id: widget.id,
      position: position++,
      config: widget.config,
    });
  }

  // Add source-specific widgets if connected
  if (connectedSources.includes("ga4") || connectedSources.includes("gsc")) {
    if (!widgets.some(w => w.id === "traffic_trend")) {
      widgets.push({
        id: "traffic_trend",
        position: position++,
        config: WIDGET_LIBRARY.traffic_trend.config,
      });
    }
  }

  // Add geo map for local businesses with higher budgets
  if (
    options.includeGeoMap &&
    options.budgetRange &&
    ["2k_10k", "10k_plus"].includes(options.budgetRange)
  ) {
    if (!widgets.some(w => w.id === "geo_performance")) {
      widgets.push({
        id: "geo_performance",
        position: position++,
        config: WIDGET_LIBRARY.geo_performance.config,
      });
    }
  }

  return widgets;
}

/**
 * Get default KPIs based on template and connected sources
 */
export function getDefaultKpis(
  template: DashboardTemplate,
  connectedSources: string[]
): string[] {
  const kpis = [...template.defaultKpis];

  // Add source-specific KPIs
  if (connectedSources.includes("shopify") && !kpis.includes("Orders")) {
    kpis.push("Orders", "AOV");
  }
  if (
    (connectedSources.includes("ga4") || connectedSources.includes("gsc")) &&
    !kpis.includes("Sessions")
  ) {
    kpis.push("Sessions");
  }

  // Deduplicate and limit to 6 KPIs for simplified view
  return [...new Set(kpis)].slice(0, 6);
}
