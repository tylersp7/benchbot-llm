/**
 * Demo data for the BenchBot dashboard
 * Shows realistic sample data to help users understand what they'll see
 * when they connect their actual data sources.
 */

import type {
  SimplifiedDashboardData,
  SimplifiedRecommendation,
} from "../types/simplified-dashboard";

/**
 * Demo performance summary showing realistic marketing metrics
 */
const demoPerformanceSummary: SimplifiedDashboardData["performanceSummary"] = {
  traffic: {
    value: "12,450",
    change: "+8.3%",
    changeType: "increase",
  },
  costEfficiency: {
    status: "Above Average",
    details: "Your CPA of $24.50 is 15% better than industry average",
  },
  roiForecast: {
    value: "3.2x",
    period: "Next 30 days",
  },
  focusToday: "Your Meta campaigns are outperforming - consider increasing budget by 10%",
};

/**
 * Demo forecast block with realistic projections
 */
const demoForecastBlock: SimplifiedDashboardData["forecastBlock"] = {
  sevenDay: {
    metric: "Conversions",
    projection: "85-95",
    trend: "up",
    value: 90,
    confidence: 82,
  },
  thirtyDay: {
    metric: "Revenue",
    projection: "$24,500-$28,000",
    trend: "up",
    value: 26250,
    confidence: 75,
  },
  explanation:
    "Based on your current trajectory and seasonal patterns, we expect continued growth. Meta Ads are your strongest performer.",
  confidence: 78,
  isReady: true,
  readinessMessage: "Forecast ready with 45 days of data",
  dataPointsAvailable: 45,
  minDataPointsRequired: 7,
};

/**
 * Demo recommendations showcasing different recommendation types
 */
const demoRecommendations: SimplifiedRecommendation[] = [
  {
    id: 1,
    title: "Increase Meta Ads budget by 15%",
    estimatedImpact: "High - +$3,200/month revenue",
    reason:
      "Your Meta campaigns have a ROAS of 4.2x, significantly above your account average of 2.8x.",
    priority: 1,
    category: "budget",
    impactScore: 5,
    confidenceScore: 4,
    urgency: "medium",
    riskLevel: "low",
    explainability: {
      dataSignal: "Meta ROAS 50% above account average for 14 consecutive days",
      methodology:
        "Compared Meta performance to other channels and historical baseline over rolling 30-day window",
      confidence: 85,
      supportingMetrics: [
        { name: "ROAS", value: "4.2x", trend: "up" },
        { name: "CPA", value: "$18.50", trend: "down" },
        { name: "CTR", value: "2.8%", trend: "up" },
      ],
    },
    evidence: [
      "ROAS consistently above 4x for 2 weeks",
      "CPA trending down while conversions increase",
      "Strong CTR indicates audience resonance",
    ],
    expectedOutcome: {
      metric: "ROAS",
      direction: "improve",
      rangePct: [10, 20],
    },
    action: {
      label: "Adjust Budget",
      type: "link",
      url: "/settings/budget",
    },
  },
  {
    id: 2,
    title: "Reduce Google Search spend on underperforming keywords",
    estimatedImpact: "Medium - Save $450/month",
    reason:
      "5 keywords are consuming 30% of budget but generating only 8% of conversions.",
    priority: 2,
    category: "budget",
    impactScore: 3,
    confidenceScore: 5,
    urgency: "low",
    riskLevel: "low",
    explainability: {
      dataSignal:
        "Keyword efficiency analysis detected significant spend/conversion mismatch",
      methodology:
        "Analyzed cost-per-conversion by keyword over 30 days with 95% statistical confidence",
      confidence: 92,
      supportingMetrics: [
        { name: "Wasted Spend", value: "$450/mo", trend: "stable" },
        { name: "Low-CPA Keywords", value: "12", trend: "up" },
      ],
    },
    evidence: [
      "Keywords have CPA 3x above account average",
      "No conversion improvement trend despite impressions",
      "Budget reallocation would improve overall ROAS",
    ],
    expectedOutcome: {
      metric: "CPA",
      direction: "reduce_waste",
      rangePct: [5, 15],
    },
  },
  {
    id: 3,
    title: "Test new audience segment: Lookalike from top 10% customers",
    estimatedImpact: "Medium - +15% reach",
    reason:
      "Your best customers share distinct characteristics that could identify new high-value prospects.",
    priority: 3,
    category: "targeting",
    impactScore: 4,
    confidenceScore: 3,
    urgency: "low",
    riskLevel: "medium",
    explainability: {
      dataSignal: "Customer LTV analysis revealed actionable segmentation",
      methodology:
        "Analyzed top 10% customers by lifetime value to identify common attributes",
      confidence: 72,
      supportingMetrics: [
        { name: "Top 10% LTV", value: "$850+", trend: "stable" },
        { name: "Similar Audience Size", value: "125K", trend: "up" },
      ],
    },
  },
  {
    id: 4,
    title: "A/B test: New headline emphasizing speed of delivery",
    estimatedImpact: "Low-Medium - Potential +12% CTR",
    reason:
      "Competitor analysis shows speed messaging resonating strongly in your market.",
    priority: 4,
    category: "ab_test",
    impactScore: 3,
    confidenceScore: 3,
    urgency: "low",
    riskLevel: "low",
    abTestDetails: {
      testElement: "Ad Headline",
      controlVariant: "Premium Quality Products for Your Home",
      testVariant: "Same-Day Delivery on Premium Products",
      hypothesis:
        "Speed-focused messaging will increase CTR and conversions based on market trends",
      primaryMetric: "CTR",
      recommendedDuration: 14,
      minSampleSize: 5000,
      trafficSplit: "50/50",
    },
    explainability: {
      dataSignal: "Market trend analysis indicates speed messaging gaining traction",
      methodology: "Analyzed competitor ad creative and industry benchmarks",
      confidence: 68,
    },
  },
];

/**
 * Demo context signals for external factors
 */
const demoContextSignals: SimplifiedDashboardData["contextSignals"] = [
  {
    type: "seasonality",
    label: "Q1 Planning Season",
    impact: "positive",
    details: "B2B budgets typically increase 15-20% in January",
  },
  {
    type: "economic",
    label: "Consumer Confidence Up",
    impact: "positive",
    details: "Recent reports show 3% increase in consumer spending",
  },
];

/**
 * Demo weekly tips
 */
const demoWeeklyTips: SimplifiedDashboardData["weeklyTips"] = [
  {
    id: "tip-1",
    text: "Review your negative keywords list - outdated exclusions might be blocking valuable traffic",
    category: "targeting",
    reason: "Many accounts have stale negative keyword lists",
  },
  {
    id: "tip-2",
    text: "Check your ad scheduling - your best conversion hours might have shifted",
    category: "timing",
    reason: "Conversion patterns change seasonally",
  },
];

/**
 * Complete demo dashboard data export
 */
export const demoDashboardData: SimplifiedDashboardData = {
  performanceSummary: demoPerformanceSummary,
  forecastBlock: demoForecastBlock,
  recommendations: demoRecommendations,
  contextSignals: demoContextSignals,
  weeklyTips: demoWeeklyTips,
  turboRecommendation: demoRecommendations[0], // Top priority as turbo
};

/**
 * Demo dashboard configuration
 */
export const demoDashboardConfig = {
  mode: "essentials" as const,
  industry: "ecommerce",
  geo: "national",
  data_sources: ["google_ads", "meta_ads"],
  selection: [
    "performance-summary",
    "forecast-block",
    "recommendations",
    "context-signals",
  ],
  order: [
    "performance-summary",
    "forecast-block",
    "recommendations",
    "context-signals",
  ],
  llmStrategy: {
    uiTone: "balanced" as const,
    nextSteps: [
      "Connect your Google Ads account for personalized recommendations",
      "Link Meta Ads to see cross-channel insights",
      "Add conversion tracking for accurate attribution",
    ],
    recommendedDataSources: ["google_ads", "meta_ads", "google_analytics"],
  },
};
