import {
  dashboardConfigSchema,
  type DashboardConfig,
} from "@/lib/schemas/dashboard-config";
import { PROVIDERS, type ProviderCategory } from "../providers-registry";
import type { NormalizedCoverage } from "./coverage";

type Mode = "essentials" | "pro" | "simplified";

type GeneratorInput = {
  industry?: string;
  geography?: string;
  goals: string[];
  experienceLevel?: string;
  dataSources?: string[];
  mode?: Mode;
  qualityWarnings?: string[];
  hasForecastData?: boolean;
  normalizedCoverage?: NormalizedCoverage;
};

const INDUSTRY_WIDGET_PRESETS: Record<string, string[]> = {
  home_services: ["w_calls", "w_leads", "w_geo_map"],
  ecommerce: ["w_roas", "w_revenue_trend", "w_cart_funnel"],
  professional_services: ["w_leads_forecast", "w_cost_curve", "w_top_channels"],
};

const GOAL_KPI_MAP: Record<string, string[]> = {
  leads: ["leads", "cpl", "conversion_rate"],
  revenue: ["revenue", "roas", "conversion_rate"],
  roas: ["roas", "revenue", "cost"],
  "lower ad cost": ["cpc", "cpm", "roas"],
  "get better customer targeting": ["conversion_rate", "cpa", "ctr"],
  "track performance more clearly": ["revenue", "cost", "conversion_rate"],
};

const DEFAULT_WIDGETS: string[] = ["w_revenue_trend", "w_top_channels"];

const QUALITY_BLOCKERS = new Set(["no_data", "missing_date"]);

const CATEGORY_WIDGETS: Record<ProviderCategory, string[]> = {
  ads: ["w_roas", "w_cost_curve", "w_conversions", "w_top_channels"],
  analytics: ["w_web_traffic", "w_engagement"],
  ecommerce: ["w_revenue_trend", "w_cart_funnel", "w_aov"],
  crm: ["w_pipeline", "w_leads"],
  email: ["w_email_engagement", "w_deliverability"],
  payments: ["w_cashflow"],
  public: ["w_market_trends"],
  social: ["w_social_reach"],
};

const providerCategory = (code: string): ProviderCategory | null =>
  PROVIDERS.find(p => p.code === code)?.category ?? null;

const WIDGET_REQUIREMENTS: Record<
  string,
  { categories?: ProviderCategory[]; metrics?: string[] }
> = {
  w_roas: { categories: ["ads"], metrics: ["spend", "revenue", "conversions"] },
  w_cost_curve: { categories: ["ads"], metrics: ["spend", "clicks"] },
  w_conversions: { categories: ["ads"], metrics: ["conversions"] },
  w_top_channels: { categories: ["ads", "analytics", "social"] },
  w_web_traffic: { categories: ["analytics"], metrics: ["clicks", "impressions"] },
  w_engagement: { categories: ["analytics"], metrics: ["clicks", "impressions"] },
  w_revenue_trend: { categories: ["ecommerce"], metrics: ["revenue"] },
  w_cart_funnel: { categories: ["ecommerce"], metrics: ["conversions", "revenue"] },
  w_aov: { categories: ["ecommerce"], metrics: ["revenue"] },
  w_pipeline: { categories: ["crm"], metrics: ["leads", "conversions"] },
  w_leads: { categories: ["crm"], metrics: ["leads"] },
  w_email_engagement: { categories: ["email"], metrics: ["conversions", "clicks"] },
  w_deliverability: { categories: ["email"] },
  w_cashflow: { categories: ["payments"], metrics: ["revenue"] },
  w_market_trends: { categories: ["public"] },
  w_social_reach: { categories: ["social"], metrics: ["impressions", "clicks"] },
};

const pickIndustryWidgets = (industry?: string): string[] => {
  if (!industry) return [];
  const key = industry.toLowerCase().replace(/\s+/g, "_");
  return INDUSTRY_WIDGET_PRESETS[key] ?? [];
};

const buildKpis = (goals: string[]): string[] => {
  const kpis = new Set<string>();
  goals.forEach(goal => {
    const mapped = GOAL_KPI_MAP[goal.toLowerCase()] ?? [];
    mapped.forEach(kpi => kpis.add(kpi));
  });
  if (kpis.size === 0) {
    ["revenue", "cost", "conversion_rate"].forEach(kpi => kpis.add(kpi));
  }
  return Array.from(kpis);
};

const withForecastWidget = (
  widgets: string[],
  hasForecastData?: boolean,
  qualityWarnings: string[] = []
): string[] => {
  if (widgets.includes("w_forecast")) return widgets;

  if (hasForecastData === false || qualityWarnings.some(w => QUALITY_BLOCKERS.has(w))) {
    return widgets; // skip if forecast not viable
  }

  return [...widgets, "w_forecast"];
};

const pickSourceWidgets = (dataSources: string[] = []): string[] => {
  const widgets = new Set<string>();
  dataSources.forEach(code => {
    const category = providerCategory(code);
    if (!category) return;
    CATEGORY_WIDGETS[category]?.forEach(w => widgets.add(w));
  });
  return Array.from(widgets);
};

const toCoverageCategories = (channels: string[]): ProviderCategory[] => {
  const categories = new Set<ProviderCategory>();
  channels.forEach(code => {
    const category = providerCategory(code);
    if (category) categories.add(category);
  });
  return Array.from(categories);
};

const filterWidgetsByCoverage = (
  widgetIds: string[],
  coverage?: NormalizedCoverage
): string[] => {
  if (!coverage) return widgetIds;

  const coverageCategories = new Set(toCoverageCategories(coverage.channels ?? []));
  const coverageMetrics = new Set(coverage.metrics ?? []);

  // If we have no coverage yet, return original widgets to avoid empty configs.
  if (coverageCategories.size === 0 && coverageMetrics.size === 0) {
    return widgetIds;
  }

  const filtered = widgetIds.filter(id => {
    const requirement = WIDGET_REQUIREMENTS[id];
    if (!requirement) return true;

    const categoryOk =
      !requirement.categories ||
      requirement.categories.some(category => coverageCategories.has(category));
    const metricsOk =
      !requirement.metrics ||
      requirement.metrics.some(metric => coverageMetrics.has(metric));

    return categoryOk && metricsOk;
  });

  return filtered.length > 0 ? filtered : widgetIds;
};

const normalizeMode = (inputMode?: Mode, experienceLevel?: string): Mode => {
  if (inputMode) return inputMode;
  if (experienceLevel?.toLowerCase() === "beginner") return "essentials";
  return "pro";
};

export function buildDashboardConfig(input: GeneratorInput): DashboardConfig {
  const mode = normalizeMode(input.mode, input.experienceLevel);

  const presetWidgets = pickIndustryWidgets(input.industry);
  const sourceWidgets = pickSourceWidgets(input.dataSources);
  const baseWidgets = [...DEFAULT_WIDGETS, ...presetWidgets, ...sourceWidgets];
  const uniqueWidgetIds = Array.from(
    new Set(
      withForecastWidget(
        baseWidgets,
        input.hasForecastData,
        input.qualityWarnings ?? []
      )
    )
  );

  const coverageAwareIds = filterWidgetsByCoverage(uniqueWidgetIds, input.normalizedCoverage);

  const cappedWidgetIds =
    mode === "essentials" || mode === "simplified"
      ? coverageAwareIds.slice(0, 7)
      : coverageAwareIds;

  const widgets = cappedWidgetIds.map((id, index) => ({
    id,
    position: index + 1,
    fallbackMessage:
      id === "w_forecast" ? "Collecting data for forecast" : undefined,
  }));

  const kpis = buildKpis(input.goals);

  const config: DashboardConfig = {
    mode,
    widgets,
    kpis,
    industry: input.industry ?? "general",
    geo: input.geography ?? "unspecified",
    data_sources: input.dataSources ?? [],
  };

  const validation = dashboardConfigSchema.safeParse(config);
  if (!validation.success) {
    throw new Error(`Invalid dashboard config: ${validation.error.message}`);
  }

  return config;
}
