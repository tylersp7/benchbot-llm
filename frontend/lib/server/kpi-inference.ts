import { PROVIDERS, type ProviderCategory } from "@/lib/providers-registry";

type KPIInferenceInput = {
  goals: string[];
  industry?: string;
  dataSources?: string[];
};

type KPIInferenceResult = {
  kpis: string[];
  widgetHints: string[];
};

const GOAL_KPI_MAP: Record<string, string[]> = {
  leads: ["leads", "cpl", "conversion_rate"],
  revenue: ["revenue", "roas", "conversion_rate"],
  roas: ["roas", "revenue", "cost"],
  "lower ad cost": ["cpc", "cpm", "roas"],
  "get better customer targeting": ["conversion_rate", "cpa", "ctr"],
  "track performance more clearly": ["revenue", "cost", "conversion_rate"],
};

const INDUSTRY_KPI_MAP: Record<string, string[]> = {
  ecommerce: ["revenue", "roas", "aov"],
  "home services": ["leads", "roi", "calls"],
  "professional services": ["pipeline", "cpl", "conversion_rate"],
  finance: ["revenue", "mrr", "cashflow"],
};

const DATASOURCE_KPI_MAP: Record<string, string[]> = {
  shopify: ["revenue", "conversion_rate", "aov"],
  woocommerce: ["revenue", "conversion_rate"],
  bigcommerce: ["revenue", "conversion_rate"],
  ga4: ["sessions", "bounce_rate", "conversion_rate"],
  gsc: ["impressions", "clicks", "ctr"],
  hubspot: ["leads", "pipeline", "conversion_rate"],
  salesforce: ["pipeline", "win_rate", "revenue"],
  mailchimp: ["opens", "clicks", "conversions"],
  constant_contact: ["opens", "clicks"],
  quickbooks: ["cashflow", "revenue", "expenses"],
  xero: ["cashflow", "revenue"],
  stripe: ["payments", "processed_value"],
  paypal: ["payments"],
};

const CATEGORY_WIDGET_HINTS: Record<ProviderCategory, string[]> = {
  ads: ["Add ad spend + ROAS widgets"],
  analytics: ["Highlight web traffic and engagement"],
  ecommerce: ["Surface cart + sales trends"],
  crm: ["Show pipeline and lead flow"],
  email: ["Include email engagement summaries"],
  payments: ["Add cash flow / revenue clarity"],
  public: ["Overlay economic baselines"],
  social: ["Expose social reach + impressions"],
};

const sliceMax = <T>(items: T[], max = 8): T[] => items.slice(0, max);

const providerCategoriesByCode = new Map<string, ProviderCategory>();
PROVIDERS.forEach(provider => providerCategoriesByCode.set(provider.code, provider.category));

export function inferKPIs(input: KPIInferenceInput): KPIInferenceResult {
  const { goals, industry, dataSources = [] } = input;
  const targets = new Set<string>();
  const widgetHints = new Set<string>();

  const addKpis = (items: readonly string[] | undefined) => {
    items?.forEach(item => targets.add(item));
  };

  const addHints = (items: readonly string[] | undefined) => {
    items?.forEach(hint => widgetHints.add(hint));
  };

  const normalizedGoals = goals.map(goal => goal.toLowerCase());
  normalizedGoals.forEach(goal => addKpis(GOAL_KPI_MAP[goal]));

  if (industry) {
    const key = industry.toLowerCase();
    Object.keys(INDUSTRY_KPI_MAP).forEach(rule => {
      if (key.includes(rule)) {
        addKpis(INDUSTRY_KPI_MAP[rule]);
        addHints([`Lean on ${industry} presets`] as string[]);
      }
    });
  }

  dataSources.forEach(source => {
    addKpis(DATASOURCE_KPI_MAP[source]);
    const category = providerCategoriesByCode.get(source);
    addHints(CATEGORY_WIDGET_HINTS[category ?? "ads"]);
  });

  // Always include baseline KPIs
  addKpis(["revenue", "cost", "conversion_rate"]);

  const kpis = sliceMax(Array.from(targets));
  return {
    kpis:
      kpis.length > 0
        ? kpis
        : ["revenue", "cost", "conversion_rate"],
    widgetHints: sliceMax(Array.from(widgetHints), 4),
  };
}
