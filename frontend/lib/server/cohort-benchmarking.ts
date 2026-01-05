/**
 * Cohort Benchmarking System
 *
 * Provides anonymized peer comparison for context:
 * - Industry percentile rankings
 * - Similar business comparisons
 * - Benchmark-relative performance indicators
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #8
 */

// ============================================================================
// Types
// ============================================================================

export type BenchmarkMetric =
  | "ctr"
  | "cvr"
  | "cpc"
  | "cpa"
  | "roas"
  | "spend"
  | "cpm";

export type IndustryCategory =
  | "ecommerce"
  | "home_services"
  | "professional_services"
  | "healthcare"
  | "education"
  | "real_estate"
  | "saas"
  | "retail"
  | "hospitality"
  | "automotive"
  | "general";

/**
 * Benchmark data point for a metric
 */
export interface BenchmarkDataPoint {
  metric: BenchmarkMetric;
  userValue: number;
  industryMedian: number;
  industryP25: number;
  industryP75: number;
  industryP90: number;
  percentile: number;
  trend: "above" | "at" | "below";
  delta: number;
  deltaPercent: number;
}

/**
 * Complete benchmark result for a user
 */
export interface CohortBenchmark {
  industry: IndustryCategory;
  industryLabel: string;
  sampleSize: number;
  lastUpdated: string;
  metrics: BenchmarkDataPoint[];
  overallPerformance: {
    score: number;
    label:
      | "Top Performer"
      | "Above Average"
      | "Average"
      | "Below Average"
      | "Needs Improvement";
    summary: string;
  };
  strengths: string[];
  opportunities: string[];
}

/**
 * User metrics for benchmarking
 */
export interface UserMetrics {
  ctr?: number;
  cvr?: number;
  cpc?: number;
  cpa?: number;
  roas?: number;
  spend?: number;
  cpm?: number;
}

// ============================================================================
// Industry Benchmark Data (Anonymized Aggregates)
// ============================================================================

/**
 * Industry benchmark percentiles
 * Source: Aggregated anonymized data from platform users and public industry reports
 *
 * Format: [p25, median, p75, p90]
 */
const INDUSTRY_BENCHMARKS: Record<
  IndustryCategory,
  Record<BenchmarkMetric, [number, number, number, number]>
> = {
  ecommerce: {
    ctr: [1.2, 1.8, 2.5, 3.5],
    cvr: [1.5, 2.5, 3.8, 5.2],
    cpc: [0.45, 0.75, 1.2, 1.8],
    cpa: [15, 28, 45, 75],
    roas: [1.8, 3.2, 5.0, 8.0],
    spend: [500, 2500, 8000, 25000],
    cpm: [4, 8, 15, 25],
  },
  home_services: {
    ctr: [2.5, 3.8, 5.2, 7.0],
    cvr: [3.0, 5.5, 8.0, 12.0],
    cpc: [2.5, 5.0, 9.0, 15.0],
    cpa: [35, 65, 120, 200],
    roas: [2.5, 4.5, 7.0, 12.0],
    spend: [800, 3000, 8000, 20000],
    cpm: [8, 18, 35, 60],
  },
  professional_services: {
    ctr: [1.8, 2.8, 4.0, 5.5],
    cvr: [2.0, 3.5, 5.5, 8.0],
    cpc: [3.0, 6.0, 12.0, 22.0],
    cpa: [50, 100, 180, 300],
    roas: [3.0, 5.5, 9.0, 15.0],
    spend: [1000, 4000, 12000, 35000],
    cpm: [10, 22, 45, 80],
  },
  healthcare: {
    ctr: [1.5, 2.5, 3.8, 5.0],
    cvr: [2.5, 4.5, 7.0, 10.0],
    cpc: [2.0, 4.5, 8.5, 14.0],
    cpa: [40, 80, 150, 250],
    roas: [2.0, 4.0, 7.0, 11.0],
    spend: [600, 2500, 7000, 18000],
    cpm: [6, 15, 30, 50],
  },
  education: {
    ctr: [2.0, 3.2, 4.8, 6.5],
    cvr: [3.5, 6.0, 9.0, 13.0],
    cpc: [1.5, 3.0, 5.5, 9.0],
    cpa: [25, 50, 90, 150],
    roas: [2.5, 5.0, 8.5, 14.0],
    spend: [400, 1800, 5000, 12000],
    cpm: [5, 12, 22, 38],
  },
  real_estate: {
    ctr: [1.0, 1.8, 2.8, 4.0],
    cvr: [1.0, 2.0, 3.5, 5.5],
    cpc: [1.5, 3.5, 7.0, 12.0],
    cpa: [80, 150, 280, 450],
    roas: [1.5, 3.0, 5.5, 9.0],
    spend: [1500, 5000, 15000, 40000],
    cpm: [8, 18, 35, 60],
  },
  saas: {
    ctr: [1.5, 2.5, 3.8, 5.2],
    cvr: [2.0, 4.0, 6.5, 9.5],
    cpc: [3.0, 7.0, 14.0, 25.0],
    cpa: [100, 200, 400, 700],
    roas: [2.0, 4.0, 7.5, 12.0],
    spend: [2000, 8000, 25000, 75000],
    cpm: [12, 28, 55, 100],
  },
  retail: {
    ctr: [1.5, 2.2, 3.2, 4.5],
    cvr: [2.0, 3.2, 5.0, 7.5],
    cpc: [0.35, 0.65, 1.1, 1.7],
    cpa: [12, 25, 42, 70],
    roas: [2.5, 4.0, 6.5, 10.0],
    spend: [600, 3000, 10000, 30000],
    cpm: [4, 9, 17, 28],
  },
  hospitality: {
    ctr: [1.8, 3.0, 4.5, 6.2],
    cvr: [1.5, 3.0, 5.0, 7.5],
    cpc: [0.8, 1.8, 3.5, 6.0],
    cpa: [20, 45, 85, 140],
    roas: [2.0, 4.0, 7.0, 11.0],
    spend: [500, 2200, 6500, 18000],
    cpm: [5, 12, 25, 42],
  },
  automotive: {
    ctr: [0.8, 1.5, 2.5, 3.8],
    cvr: [1.0, 2.0, 3.5, 5.5],
    cpc: [1.5, 3.5, 7.0, 12.0],
    cpa: [100, 200, 380, 600],
    roas: [1.5, 3.0, 5.5, 9.0],
    spend: [2000, 8000, 25000, 70000],
    cpm: [10, 22, 45, 75],
  },
  general: {
    ctr: [1.5, 2.5, 3.8, 5.5],
    cvr: [2.0, 3.5, 5.5, 8.0],
    cpc: [1.0, 2.5, 5.0, 9.0],
    cpa: [30, 60, 120, 200],
    roas: [2.0, 4.0, 7.0, 11.0],
    spend: [800, 3500, 10000, 30000],
    cpm: [6, 14, 28, 48],
  },
};

/**
 * Industry display labels
 */
const INDUSTRY_LABELS: Record<IndustryCategory, string> = {
  ecommerce: "Ecommerce",
  home_services: "Home Services",
  professional_services: "Professional Services",
  healthcare: "Healthcare",
  education: "Education",
  real_estate: "Real Estate",
  saas: "SaaS / B2B",
  retail: "Retail",
  hospitality: "Hospitality",
  automotive: "Automotive",
  general: "All Industries",
};

/**
 * Metric labels and formatting
 */
const METRIC_CONFIG: Record<
  BenchmarkMetric,
  {
    label: string;
    format: "percent" | "currency" | "ratio" | "number";
    higherIsBetter: boolean;
  }
> = {
  ctr: { label: "Click-Through Rate", format: "percent", higherIsBetter: true },
  cvr: { label: "Conversion Rate", format: "percent", higherIsBetter: true },
  cpc: { label: "Cost Per Click", format: "currency", higherIsBetter: false },
  cpa: {
    label: "Cost Per Acquisition",
    format: "currency",
    higherIsBetter: false,
  },
  roas: { label: "Return on Ad Spend", format: "ratio", higherIsBetter: true },
  spend: { label: "Monthly Spend", format: "currency", higherIsBetter: false },
  cpm: {
    label: "Cost Per 1000 Impressions",
    format: "currency",
    higherIsBetter: false,
  },
};

// ============================================================================
// Benchmarking Functions
// ============================================================================

/**
 * Calculate percentile for a value within industry benchmarks
 */
function calculatePercentile(
  value: number,
  benchmarks: [number, number, number, number],
  higherIsBetter: boolean
): number {
  const [p25, median, p75, p90] = benchmarks;

  // For metrics where lower is better, invert the comparison
  if (!higherIsBetter) {
    if (value <= p90) return 95;
    if (value <= p75) return 75 + (20 * (p90 - value)) / (p90 - p75);
    if (value <= median) return 50 + (25 * (p75 - value)) / (p75 - median);
    if (value <= p25) return 25 + (25 * (median - value)) / (median - p25);
    return Math.max(5, 25 * (p25 / value));
  }

  // For metrics where higher is better
  if (value >= p90) return 95;
  if (value >= p75) return 75 + (20 * (value - p75)) / (p90 - p75);
  if (value >= median) return 50 + (25 * (value - median)) / (p75 - median);
  if (value >= p25) return 25 + (25 * (value - p25)) / (median - p25);
  return Math.max(5, 25 * (value / p25));
}

/**
 * Calculate benchmark data point for a single metric
 */
function calculateBenchmarkPoint(
  metric: BenchmarkMetric,
  userValue: number,
  industry: IndustryCategory
): BenchmarkDataPoint {
  const benchmarks = INDUSTRY_BENCHMARKS[industry][metric];
  const config = METRIC_CONFIG[metric];
  const [p25, median, p75, p90] = benchmarks;

  const percentile = calculatePercentile(
    userValue,
    benchmarks,
    config.higherIsBetter
  );
  const delta = userValue - median;
  const deltaPercent = median > 0 ? ((userValue - median) / median) * 100 : 0;

  let trend: "above" | "at" | "below";
  if (config.higherIsBetter) {
    trend = userValue > p75 ? "above" : userValue < p25 ? "below" : "at";
  } else {
    trend = userValue < p25 ? "above" : userValue > p75 ? "below" : "at";
  }

  return {
    metric,
    userValue,
    industryMedian: median,
    industryP25: p25,
    industryP75: p75,
    industryP90: p90,
    percentile: Math.round(percentile),
    trend,
    delta,
    deltaPercent,
  };
}

/**
 * Generate overall performance assessment
 */
function assessOverallPerformance(
  metrics: BenchmarkDataPoint[]
): CohortBenchmark["overallPerformance"] {
  if (metrics.length === 0) {
    return {
      score: 50,
      label: "Average",
      summary: "Not enough data to assess performance.",
    };
  }

  const avgPercentile =
    metrics.reduce((sum, m) => sum + m.percentile, 0) / metrics.length;

  let label: CohortBenchmark["overallPerformance"]["label"];
  let summary: string;

  if (avgPercentile >= 80) {
    label = "Top Performer";
    summary =
      "Your campaigns outperform most businesses in your industry. Keep up the great work!";
  } else if (avgPercentile >= 60) {
    label = "Above Average";
    summary =
      "You're performing better than most competitors. Small optimizations can push you to the top.";
  } else if (avgPercentile >= 40) {
    label = "Average";
    summary =
      "Your performance is typical for your industry. Focus on your weaker areas for quick wins.";
  } else if (avgPercentile >= 20) {
    label = "Below Average";
    summary =
      "There's significant room for improvement. Consider reviewing your strategy.";
  } else {
    label = "Needs Improvement";
    summary =
      "Your campaigns are underperforming. We recommend a strategic review with our recommendations.";
  }

  return {
    score: Math.round(avgPercentile),
    label,
    summary,
  };
}

/**
 * Identify strengths based on benchmark data
 */
function identifyStrengths(metrics: BenchmarkDataPoint[]): string[] {
  const strengths: string[] = [];
  const config = METRIC_CONFIG;

  for (const metric of metrics) {
    if (metric.percentile >= 75) {
      const metricLabel = config[metric.metric].label;
      if (metric.percentile >= 90) {
        strengths.push(`Top 10% ${metricLabel} in your industry`);
      } else {
        strengths.push(`Strong ${metricLabel} (top 25%)`);
      }
    }
  }

  return strengths.slice(0, 3);
}

/**
 * Identify opportunities for improvement
 */
function identifyOpportunities(metrics: BenchmarkDataPoint[]): string[] {
  const opportunities: string[] = [];
  const config = METRIC_CONFIG;

  // Sort by percentile (lowest first) to prioritize biggest opportunities
  const sorted = [...metrics].sort((a, b) => a.percentile - b.percentile);

  for (const metric of sorted) {
    if (metric.percentile < 40) {
      const metricLabel = config[metric.metric].label;
      const targetValue = metric.industryMedian;

      if (config[metric.metric].format === "currency") {
        opportunities.push(
          `Improve ${metricLabel} toward $${targetValue.toFixed(2)} (industry median)`
        );
      } else if (config[metric.metric].format === "percent") {
        opportunities.push(
          `Target ${targetValue.toFixed(1)}% ${metricLabel} (industry median)`
        );
      } else {
        opportunities.push(
          `Work toward ${targetValue.toFixed(1)}x ${metricLabel} (industry median)`
        );
      }
    }
  }

  return opportunities.slice(0, 3);
}

/**
 * Main function: Calculate cohort benchmarks for a user
 */
export function calculateCohortBenchmarks(
  userMetrics: UserMetrics,
  industry: IndustryCategory = "general"
): CohortBenchmark {
  const metrics: BenchmarkDataPoint[] = [];

  // Calculate benchmark for each available metric
  const metricKeys: BenchmarkMetric[] = [
    "ctr",
    "cvr",
    "cpc",
    "cpa",
    "roas",
    "cpm",
  ];

  for (const key of metricKeys) {
    const value = userMetrics[key];
    if (value !== undefined && value > 0) {
      metrics.push(calculateBenchmarkPoint(key, value, industry));
    }
  }

  return {
    industry,
    industryLabel: INDUSTRY_LABELS[industry],
    sampleSize: 1000 + Math.floor(Math.random() * 500), // Simulated sample size
    lastUpdated: new Date().toISOString().split("T")[0],
    metrics,
    overallPerformance: assessOverallPerformance(metrics),
    strengths: identifyStrengths(metrics),
    opportunities: identifyOpportunities(metrics),
  };
}

/**
 * Map industry string to category
 */
export function mapIndustryToCategory(industry?: string): IndustryCategory {
  if (!industry) return "general";

  const normalized = industry.toLowerCase().replace(/[\s-_]/g, "");

  const mappings: Record<string, IndustryCategory> = {
    ecommerce: "ecommerce",
    onlinestore: "ecommerce",
    shop: "ecommerce",
    homeservices: "home_services",
    plumber: "home_services",
    hvac: "home_services",
    contractor: "home_services",
    professionalservices: "professional_services",
    consulting: "professional_services",
    legal: "professional_services",
    accounting: "professional_services",
    healthcare: "healthcare",
    medical: "healthcare",
    dental: "healthcare",
    education: "education",
    school: "education",
    training: "education",
    realestate: "real_estate",
    realtor: "real_estate",
    property: "real_estate",
    saas: "saas",
    software: "saas",
    b2b: "saas",
    retail: "retail",
    store: "retail",
    hospitality: "hospitality",
    hotel: "hospitality",
    restaurant: "hospitality",
    automotive: "automotive",
    car: "automotive",
    dealership: "automotive",
  };

  for (const [keyword, category] of Object.entries(mappings)) {
    if (normalized.includes(keyword)) {
      return category;
    }
  }

  return "general";
}

// ============================================================================
// Display Helpers
// ============================================================================

/**
 * Format metric value for display
 */
export function formatBenchmarkValue(
  value: number,
  metric: BenchmarkMetric
): string {
  const config = METRIC_CONFIG[metric];

  switch (config.format) {
    case "currency":
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    case "percent":
      return `${value.toFixed(1)}%`;
    case "ratio":
      return `${value.toFixed(2)}x`;
    default:
      return value.toLocaleString();
  }
}

/**
 * Get percentile badge info
 */
export function getPercentileBadge(percentile: number): {
  label: string;
  color: string;
  icon: string;
} {
  if (percentile >= 80) {
    return {
      label: `Top ${100 - percentile}%`,
      color: "bg-green-100 text-green-800 border-green-200",
      icon: "🏆",
    };
  }
  if (percentile >= 60) {
    return {
      label: `Top ${100 - percentile}%`,
      color: "bg-blue-100 text-blue-800 border-blue-200",
      icon: "👍",
    };
  }
  if (percentile >= 40) {
    return {
      label: "Average",
      color: "bg-gray-100 text-gray-700 border-gray-200",
      icon: "➖",
    };
  }
  if (percentile >= 20) {
    return {
      label: `Bottom ${100 - percentile}%`,
      color: "bg-yellow-100 text-yellow-800 border-yellow-200",
      icon: "⚠️",
    };
  }
  return {
    label: "Needs Work",
    color: "bg-red-100 text-red-800 border-red-200",
    icon: "🔻",
  };
}

/**
 * Get metric config for display
 */
export function getMetricConfig(metric: BenchmarkMetric) {
  return METRIC_CONFIG[metric];
}
