import type { MetricMethodology } from "./types";
import { safeDivide } from "../../data-readiness";

// Metric definitions with tooltips (enhanced from backend)
export const METRIC_DEFINITIONS = {
  Spend: "Total advertising spend",
  Impressions: "Number of times ads were shown",
  Clicks: "Number of clicks on ads",
  Leads: "Number of leads generated",
  Conversions: "Number of conversions/sales",
  CTR: "Click-Through Rate (Clicks ÷ Impressions)",
  CVR: "Conversion Rate (Conversions ÷ Clicks)",
  CPL: "Cost Per Lead (Spend ÷ Leads)",
  CPA: "Cost Per Acquisition (Spend ÷ Conversions)",
  CPC: "Cost Per Click (Spend ÷ Clicks)", // NEW
  CPM: "Cost Per Mille/Thousand Impressions (Spend ÷ Impressions × 1000)", // NEW
};

export const METRIC_METHODS: Record<string, MetricMethodology> = {
  Spend: {
    formula: "Sum of daily advertising spend",
    adjustments:
      "Outlier days capped at the 2nd and 98th percentile before aggregation to prevent spikes from skewing trends.",
    why_it_matters:
      "Stable spend baselines make budget shifts and efficiency swings easier to interpret.",
  },
  Impressions: {
    formula: "Sum of daily impressions",
    adjustments:
      "Winsorization trims extreme delivery days so reach trends reflect typical performance.",
  },
  Clicks: {
    formula: "Sum of daily clicks",
    adjustments:
      "Outlier filtering avoids short-lived traffic spikes overwhelming engagement trends.",
  },
  Leads: {
    formula: "Sum of daily qualified leads",
    adjustments:
      "Stabilized lead totals prevent single campaign bursts from distorting CPL readings.",
  },
  Conversions: {
    formula: "Sum of daily conversions or sales",
    adjustments:
      "Outlier suppression and tracking anomaly checks keep downstream efficiency metrics reliable.",
  },
  CTR: {
    formula: "Clicks ÷ Impressions",
    adjustments:
      "Calculated from winsorized daily totals; anomaly-flagged days reduce the confidence score.",
    why_it_matters:
      "Shows creative and targeting effectiveness at the top of the funnel.",
  },
  CVR: {
    formula: "Conversions ÷ Clicks",
    adjustments:
      "Applies Bayesian smoothing (α=1, β=20) when click volume is thin; anomaly days are flagged.",
    why_it_matters:
      "Signals landing page strength and message-market fit; smoothing avoids misleading swings.",
  },
  CPL: {
    formula: "Spend ÷ Leads",
    adjustments:
      "Uses stabilized spend and lead totals so acquisition costs trend reliably.",
  },
  CPA: {
    formula: "Spend ÷ Conversions",
    adjustments:
      "Outlier handling guards against one-off conversions inflating cost per acquisition.",
  },
  CPC: {
    formula: "Spend ÷ Clicks",
    adjustments:
      "Derived from smoothed spend and click totals for steady efficiency tracking.",
  },
  CPM: {
    formula: "Spend ÷ (Impressions ÷ 1000)",
    adjustments:
      "Removes delivery spikes so reach efficiency comparisons stay trustworthy.",
  },
};

export const METRIC_UNITS: Record<string, string> = {
  Spend: "USD",
  Impressions: "impressions",
  Clicks: "clicks",
  Leads: "leads",
  Conversions: "conversions",
  CTR: "%",
  CVR: "%",
  CPL: "USD",
  CPA: "USD",
  CPC: "USD",
  CPM: "USD",
};

export const METRIC_VOLUME_THRESHOLDS: Record<string, number> = {
  Spend: 5000,
  Impressions: 50000,
  Clicks: 1000,
  Leads: 80,
  Conversions: 40,
  CTR: 50000,
  CVR: 800,
  CPL: 80,
  CPA: 40,
  CPC: 1000,
  CPM: 50000,
};

export const METRIC_VOLUME_SOURCES: Record<
  string,
  (totals: Record<string, number>) => number
> = {
  Spend: totals => totals.Spend ?? 0,
  Impressions: totals => totals.Impressions ?? 0,
  Clicks: totals => totals.Clicks ?? 0,
  Leads: totals => totals.Leads ?? 0,
  Conversions: totals => totals.Conversions ?? 0,
  CTR: totals => totals.Impressions ?? 0,
  CVR: totals => totals.Clicks ?? 0,
  CPL: totals => totals.Leads ?? 0,
  CPA: totals => totals.Conversions ?? 0,
  CPC: totals => totals.Clicks ?? 0,
  CPM: totals => totals.Impressions ?? 0,
};

export const METRIC_ANOMALY_BASE: Record<string, string> = {
  CTR: "Impressions",
  CVR: "Clicks",
  CPL: "Leads",
  CPA: "Conversions",
  CPC: "Clicks",
  CPM: "Impressions",
};

// Safe ratio for backward compatibility
export const safeRatio = (num: number, den: number): number => {
  const result = safeDivide(num, den);
  return result ?? 0;
};
