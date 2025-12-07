import {
  dashboardConfigSchema,
  type DashboardConfig,
} from "@/lib/schemas/dashboard-config";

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
const QUALITY_WARNINGS = new Set(["short_window", "missing_spend", "no_conversions"]);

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

const normalizeMode = (inputMode?: Mode, experienceLevel?: string): Mode => {
  if (inputMode) return inputMode;
  if (experienceLevel?.toLowerCase() === "beginner") return "essentials";
  return "pro";
};

export function buildDashboardConfig(input: GeneratorInput): DashboardConfig {
  const mode = normalizeMode(input.mode, input.experienceLevel);

  const presetWidgets = pickIndustryWidgets(input.industry);
  const baseWidgets = [...DEFAULT_WIDGETS, ...presetWidgets];
  const uniqueWidgetIds = Array.from(
    new Set(
      withForecastWidget(
        baseWidgets,
        input.hasForecastData,
        input.qualityWarnings ?? []
      )
    )
  );

  const cappedWidgetIds =
    mode === "essentials" || mode === "simplified"
      ? uniqueWidgetIds.slice(0, 7)
      : uniqueWidgetIds;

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
