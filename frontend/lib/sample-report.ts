import {
  ClientReportV2,
  ConfidenceExplanation,
  ForecastDTO,
  MetricEntry,
} from "./report-dto";

export const SAMPLE_REPORT_SEED = 1337;

type Rng = () => number;

export function mulberry32(seed: number = SAMPLE_REPORT_SEED): Rng {
  return function rng() {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng: Rng, min: number, max: number, decimals = 2): number {
  const value = min + (max - min) * rng();
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

function pickInt(rng: Rng, min: number, max: number): number {
  return Math.round(pick(rng, min, max, 0));
}

function pctChange(current: number, previous: number): number | null {
  if (!isFinite(previous) || previous === 0) {
    return null;
  }
  return ((current - previous) / previous) * 100;
}

function trendFromChange(change: number | null): "up" | "down" | "flat" {
  if (change === null) return "flat";
  if (change > 1) return "up";
  if (change < -1) return "down";
  return "flat";
}

type MetricLabel =
  | "Spend"
  | "Impressions"
  | "Clicks"
  | "Leads"
  | "Conversions"
  | "CTR"
  | "CVR"
  | "CPC"
  | "CPL"
  | "CPM";

interface MetricConfig {
  label: MetricLabel;
  previousRange: [number, number];
  multiplierRange: [number, number];
  decimals?: number;
  minimum?: number;
}

const METRIC_CONFIGS: MetricConfig[] = [
  {
    label: "Spend",
    previousRange: [2600, 3300],
    multiplierRange: [1.08, 1.15],
  },
  {
    label: "Impressions",
    previousRange: [100000, 140000],
    multiplierRange: [1.05, 1.12],
    decimals: 0,
  },
  {
    label: "Clicks",
    previousRange: [3200, 3600],
    multiplierRange: [1.04, 1.1],
    decimals: 0,
  },
  {
    label: "Leads",
    previousRange: [190, 230],
    multiplierRange: [1.1, 1.22],
    decimals: 0,
  },
  {
    label: "Conversions",
    previousRange: [150, 200],
    multiplierRange: [1.08, 1.18],
    decimals: 0,
  },
  {
    label: "CTR",
    previousRange: [0.026, 0.032],
    multiplierRange: [0.98, 1.03],
    decimals: 4,
  },
  {
    label: "CVR",
    previousRange: [0.048, 0.058],
    multiplierRange: [1.0, 1.05],
    decimals: 4,
  },
  {
    label: "CPC",
    previousRange: [0.7, 0.9],
    multiplierRange: [1.0, 1.08],
    decimals: 3,
  },
  { label: "CPL", previousRange: [11.5, 13.5], multiplierRange: [0.9, 0.98] },
  { label: "CPM", previousRange: [22, 27], multiplierRange: [1.02, 1.1] },
];

function buildMetrics(rng: Rng): MetricEntry[] {
  return METRIC_CONFIGS.map(config => {
    const previous = pick(
      rng,
      config.previousRange[0],
      config.previousRange[1],
      config.decimals ?? 2
    );
    const multiplier = pick(
      rng,
      config.multiplierRange[0],
      config.multiplierRange[1],
      4
    );
    const current = Math.max(
      config.minimum ?? 0,
      Math.round(previous * multiplier * Math.pow(10, config.decimals ?? 2)) /
        Math.pow(10, config.decimals ?? 2)
    );
    const change = pctChange(current, previous);
    const trend_direction = trendFromChange(change);

    const score = pickInt(rng, 72, 92);
    const band = score >= 85 ? "high" : score >= 75 ? "medium" : "low";

    return {
      label: config.label,
      current,
      previous,
      pct_change: change === null ? null : Math.round(change * 10) / 10,
      trend_direction,
      confidence: band,
      confidence_score: score,
      confidence_factors: [
        `Volume holding at ${(pick(rng, 0.78, 0.94) * 100).toFixed(0)}% of benchmark`,
        `Stability index ${(pick(rng, 0.65, 0.82) * 100).toFixed(0)}%`,
        `Recent change ${(pick(rng, -0.1, 0.15) * 100).toFixed(1)}% week over week`,
      ],
      reliability: {
        isReliable: true,
        reasons: [],
      },
    };
  });
}

function formatDate(date: Date): string {
  const [isoDate] = date.toISOString().split("T");
  return isoDate ?? date.toISOString();
}

function addDays(base: Date, days: number): Date {
  const copy = new Date(base);
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function buildForecast(
  metric: MetricEntry,
  rng: Rng,
  startDate: Date
): ForecastDTO {
  const horizon = 28;
  const baseline = metric.current / 7;
  const dates: string[] = [];
  const q10: number[] = [];
  const q50: number[] = [];
  const q90: number[] = [];
  const rows: (string | number)[][] = [];

  for (let i = 0; i < horizon; i += 1) {
    const targetDate = addDays(startDate, i + 1);
    dates.push(formatDate(targetDate));
    const drift = 1 + i * pick(rng, 0.002, 0.006);
    const expected = baseline * drift;
    const p50 = Math.round(expected * 100) / 100;
    const spread = pick(rng, 0.08, 0.12);
    const lower = Math.max(0, p50 * (1 - spread));
    const upper = p50 * (1 + spread);
    q10.push(Math.round(lower * 100) / 100);
    q50.push(Math.round(p50 * 100) / 100);
    q90.push(Math.round(upper * 100) / 100);
    rows.push([
      formatDate(targetDate),
      Math.round(lower),
      Math.round(p50),
      Math.round(upper),
    ]);
  }

  const forecast: ForecastDTO = {
    metric: metric.label.toLowerCase(),
    horizon_days: horizon,
    dates,
    blocks: [
      {
        title: "28-Day Outlook",
        summary: `${metric.label} is projected to grow ${(pick(rng, 0.08, 0.14) * 100).toFixed(0)}% over the next month.`,
        bullets: [
          (() => {
            const terminalMedian = q50[q50.length - 1] ?? q50[0] ?? 0;
            return `Median daily values trend toward ${terminalMedian.toFixed(0)} by day 28.`;
          })(),
          (() => {
            const terminalUpper = q90[q90.length - 1] ?? q90[0] ?? q50[0] ?? 0;
            return `Upside scenario peaks around ${terminalUpper.toFixed(0)} with strong spend alignment.`;
          })(),
        ],
      },
      {
        title: "Drivers & Monitoring",
        bullets: [
          "Recent creative refresh lifted CTR and downstream CVR.",
          "Maintain budget pacing; alerts trigger if CVR falls below P10 for 2 consecutive days.",
          "Watch weekend volatility — previous anomalies occurred on Sundays.",
        ],
      },
      {
        title: "Forecast Table (next 7 days)",
        table: {
          headers: ["Date", "P10", "P50", "P90"],
          rows: rows.slice(0, 7),
          columnAlign: ["left", "right", "right", "right"],
        },
        caption:
          "Forecast generated from FunnelLIFT AI trend ensemble · coverage 0.88 · sMAPE 0.14",
      },
    ],
  };

  if (metric.reliability) {
    forecast.reliability = metric.reliability;
  }

  return forecast;
}

export function buildSampleReport(
  seed: number = SAMPLE_REPORT_SEED
): ClientReportV2 {
  const rng = mulberry32(seed);
  const generatedAt = new Date("2025-10-11T12:00:00Z");
  const currentEnd = formatDate(generatedAt);
  const currentStart = formatDate(addDays(generatedAt, -6));
  const previousEnd = formatDate(addDays(generatedAt, -7));
  const previousStart = formatDate(addDays(generatedAt, -13));

  const metrics = buildMetrics(rng);
  const highLevel: MetricEntry[] = metrics.map(metric => ({
    ...metric,
    trend_direction: metric.trend_direction ?? "flat",
  }));

  const confidenceEntries = metrics.reduce<
    Record<string, ClientReportV2["confidence"][string]>
  >((acc, metric) => {
    const explanation: ConfidenceExplanation = {
      score: metric.confidence_score ?? 78,
      band: (metric.confidence ?? "medium") as "high" | "medium" | "low",
      factors: metric.confidence_factors ?? [],
    };
    if (metric.trend_direction === "down") {
      explanation.notes = "Short-term volatility detected";
    }
    acc[metric.label] = explanation;
    return acc;
  }, {});

  const leadsMetric =
    highLevel.find(m => m.label === "Leads") ?? highLevel[3] ?? highLevel[0];
  const forecastStart = addDays(generatedAt, 0);
  const forecasts = leadsMetric
    ? [buildForecast(leadsMetric, rng, forecastStart)]
    : [];

  const report: ClientReportV2 = {
    report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
    client_name: "Acme Inc. (Sample)",
    client_slug: "acme-inc-sample",
    created_at: generatedAt.toISOString(),
    period_label: "Last 7 days",
    period_dates: {
      current: `${currentStart} to ${currentEnd}`,
      previous: `${previousStart} to ${previousEnd}`,
    },
    timezone: "America/Denver",
    data_freshness: "Last updated: 2025-10-11 12:00 UTC",
    high_level: highLevel,
    interpretation:
      "Performance remained strong this week with efficient acquisition costs and a healthy pipeline. Conversions grew despite higher CPC, indicating improved lead quality.",
    spend_change_analysis: [
      {
        reason: "Scaled high-performing campaign to new geo",
        likelihood: "confirmed",
        details: "Budget redistributed from paused legacy search campaign.",
      },
      {
        reason: "Creative rotation lifted CTR and downstream CVR",
        likelihood: "likely",
        details: "New creative set delivered +12% CTR over the legacy assets.",
      },
    ],
    data_warnings: [
      {
        severity: "medium",
        type: "low_sample",
        message:
          "Two ad sets recorded < 40 conversions — Bayesian smoothing applied to CVR.",
        affected_metrics: ["CVR", "Conversions"],
      },
      {
        severity: "low",
        type: "anomaly",
        message:
          "Spend spike on Tuesday flagged for manual review (auto-adjusted in aggregates).",
        affected_metrics: ["Spend"],
      },
    ],
    analyst_notes:
      "CVR remains stable despite higher CPC, suggesting lead qualification efforts are paying off. Continue monitoring downstream SQL quality before scaling further.",
    insights: [
      "Leads grew 18% week over week while CPL dropped below the $13 target.",
      "Creative refresh unlocked +11% CTR uplift, boosting top-of-funnel volume.",
      "Forecast aligns with growth plan — upside scenario keeps pace with pipeline goals.",
    ],
    recommendations: [
      {
        horizon: "immediate",
        title: "Increase Campaign A budget +10%",
        actions: [
          "Raise daily cap by $150 for top-performing ad set",
          "Maintain current bid strategy while monitoring CPL daily",
          "Set automated alert if CPL exceeds $14 for two consecutive days",
        ],
        success_metric: "Hold CPL ≤ $14 over the next 14 days",
        confidence: 0.87,
      },
      {
        horizon: "short_term",
        title: "Optimize landing page speed",
        actions: [
          "Implement CDN for hero media",
          "Compress hero and testimonial images",
          "Defer non-critical scripts to improve TTI",
        ],
        success_metric: "Improve CVR by 10% in 21 days",
        confidence: 0.78,
      },
      {
        horizon: "mid_term",
        title: "Launch nurture sequence for warm leads",
        actions: [
          "Build drip campaign highlighting case studies",
          "Segment audiences by industry vertical",
          "Track SQL conversion rate uplift vs. control group",
        ],
        success_metric: "Increase SQL conversion by 6% within 45 days",
        confidence: 0.74,
      },
    ],
    methodology: [
      {
        title: "CVR Calculation",
        description:
          "Conversions ÷ Clicks with Bayesian smoothing (α=1, β=20) for low-volume ad sets.",
        reference: "FunnelLIFT AI Bayesian smoothing playbook",
      },
      {
        title: "CTR Definition",
        description:
          "Clicks ÷ Impressions with winsorization (p1–p99) to mitigate outliers.",
      },
      {
        title: "Forecast Model",
        description:
          "ETS additive trend blended with FunnelLIFT AI ensemble. Coverage validated at 0.88.",
      },
    ],
    confidence: confidenceEntries,
    pdf_meta: {
      brandColor: [79, 70, 229],
      footerTagline: "FunnelLIFT AI • Sample performance report",
    },
    ai: {
      executive_summary: {
        what_happened: [
          "Leads climbed 18% WoW with CPL dropping 9%, driven by optimized creative and budget shifts.",
          "CTR hit 3.0% following the new creative rotation, lifting top-of-funnel efficiency.",
          "Forecast projects sustained growth with upside scenarios pacing to stretch targets.",
        ],
        efficiency:
          "Efficiency remained strong: CPL closed at $12.80 (-9% WoW) while CVR held steady at 5.6%.",
        interpretation:
          "Marketing efficiency improved across the funnel. Maintain investment in the high-performing campaign while addressing landing page performance to unlock additional conversion gains.",
      },
    },
  };

  if (forecasts.length > 0) {
    report.forecasts = forecasts;
  }

  return report;
}

export const SAMPLE_REPORT: ClientReportV2 = buildSampleReport();
