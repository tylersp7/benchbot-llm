/**
 * Health Check Insight Generator
 *
 * Generates 3 actionable insights based on health check input and scores.
 * Always returns exactly 3 insights covering:
 * 1. Spend scale analysis
 * 2. Platform mix assessment
 * 3. Efficiency opportunity (or goal alignment if no metrics)
 */

import type {
  HealthCheckInput,
  Insight,
  NextStep,
  Industry,
  PrimaryGoal,
  Platform,
  Sentiment,
} from "@/types/health-check";
import {
  INDUSTRY_BENCHMARKS,
  GOAL_PLATFORM_FIT,
  type ScoreComponents,
} from "./scoring";

// ============================================================================
// INSIGHT 1: SPEND SCALE ANALYSIS
// ============================================================================

function generateSpendInsight(
  input: HealthCheckInput,
  scores: ScoreComponents
): Insight {
  const benchmarks = INDUSTRY_BENCHMARKS[input.industry];
  const { minEffectiveSpend, optimalSpendRange } = benchmarks;
  const [optimalMin, optimalMax] = optimalSpendRange;
  const spend = input.monthlyAdSpend;

  const industryLabel = formatIndustry(input.industry);

  // Under minimum effective spend
  if (spend < minEffectiveSpend) {
    const deficit = minEffectiveSpend - spend;
    return {
      category: "spend_scale",
      title: "Spend Below Effective Threshold",
      summary: `Your $${formatNumber(spend)}/mo spend is below the $${formatNumber(minEffectiveSpend)} minimum typically needed for ${industryLabel}.`,
      details: `At this spend level, you may struggle to gather enough data for algorithms to optimize effectively. Consider increasing by $${formatNumber(deficit)}/mo to reach the minimum threshold, or focus budget on a single high-intent campaign.`,
      sentiment: "negative",
    };
  }

  // In optimal range
  if (spend >= optimalMin && spend <= optimalMax) {
    return {
      category: "spend_scale",
      title: "Spend in Optimal Range",
      summary: `Your $${formatNumber(spend)}/mo spend is well-positioned for ${industryLabel} at scale.`,
      details: `This spend level typically provides enough data for algorithm optimization while maintaining efficient marginal returns. Focus on conversion rate optimization and audience refinement to maximize ROAS.`,
      sentiment: "positive",
    };
  }

  // Between minimum and optimal
  if (spend < optimalMin) {
    const toOptimal = optimalMin - spend;
    return {
      category: "spend_scale",
      title: "Room to Scale",
      summary: `Your $${formatNumber(spend)}/mo has room to grow before hitting diminishing returns.`,
      details: `${industryLabel} typically sees optimal returns between $${formatNumber(optimalMin)}-$${formatNumber(optimalMax)}/mo. You could scale by $${formatNumber(toOptimal)} before seeing significant efficiency drops.`,
      sentiment: "neutral",
    };
  }

  // Above optimal (diminishing returns)
  const overRatio = spend / optimalMax;
  if (overRatio <= 1.5) {
    return {
      category: "spend_scale",
      title: "Approaching Scale Limits",
      summary: `At $${formatNumber(spend)}/mo, you're above the typical optimal range for ${industryLabel}.`,
      details: `Consider auditing for audience saturation and frequency caps. Monitor marginal CPA closely as you may be experiencing diminishing returns.`,
      sentiment: "neutral",
    };
  }

  return {
    category: "spend_scale",
    title: "High Spend - Watch for Waste",
    summary: `Your $${formatNumber(spend)}/mo is significantly above typical ${industryLabel} accounts.`,
    details: `At this scale, diminishing returns are likely. Audit for audience overlap, frequency fatigue, and consider diversifying into new channels or markets.`,
    sentiment: "negative",
  };
}

// ============================================================================
// INSIGHT 2: PLATFORM MIX ASSESSMENT
// ============================================================================

function generatePlatformInsight(
  input: HealthCheckInput,
  scores: ScoreComponents
): Insight {
  const fit = GOAL_PLATFORM_FIT[input.primaryGoal];
  const goalLabel = formatGoal(input.primaryGoal);

  // Normalize platforms
  const hasBoth = input.platforms.includes("both");
  const hasGoogle = input.platforms.includes("google") || hasBoth;
  const hasMeta = input.platforms.includes("meta") || hasBoth;

  // Both platforms - check if goal warrants it
  if (hasGoogle && hasMeta) {
    if (fit.both >= 0.9) {
      return {
        category: "platform_mix",
        title: "Strong Multi-Platform Strategy",
        summary: `Running both Google and Meta is ideal for ${goalLabel}.`,
        details: `This combination provides full-funnel coverage: Google captures high-intent search traffic while Meta builds awareness and drives discovery. Ensure you're using proper cross-platform attribution.`,
        sentiment: "positive",
      };
    }

    // One platform might be underperforming for this goal
    const betterPlatform = fit.google > fit.meta ? "Google" : "Meta";
    const worserPlatform = fit.google > fit.meta ? "Meta" : "Google";
    return {
      category: "platform_mix",
      title: "Consider Platform Rebalancing",
      summary: `For ${goalLabel}, ${betterPlatform} typically outperforms ${worserPlatform}.`,
      details: `While multi-platform is generally good, consider shifting more budget to ${betterPlatform} for this goal. Test a 70/30 split before committing.`,
      sentiment: "neutral",
    };
  }

  // Google only
  if (hasGoogle && !hasMeta) {
    if (fit.google >= 0.85) {
      return {
        category: "platform_mix",
        title: "Strong Google Focus",
        summary: `Google is an excellent choice for ${goalLabel}.`,
        details: `Search intent aligns well with your goal. Consider adding Performance Max campaigns to expand reach while maintaining intent signals.`,
        sentiment: "positive",
      };
    }

    return {
      category: "platform_mix",
      title: "Consider Adding Meta",
      summary: `Meta may outperform Google for ${goalLabel} goals.`,
      details: `While Google works, Meta's targeting and format options are often better suited for ${goalLabel}. Consider testing 20-30% of budget on Meta.`,
      sentiment: "neutral",
    };
  }

  // Meta only
  if (hasMeta && !hasGoogle) {
    if (fit.meta >= 0.85) {
      return {
        category: "platform_mix",
        title: "Strong Meta Focus",
        summary: `Meta is excellent for ${goalLabel} campaigns.`,
        details: `Meta's audience targeting and creative formats are well-suited for your goal. Consider Advantage+ campaigns for automated optimization.`,
        sentiment: "positive",
      };
    }

    return {
      category: "platform_mix",
      title: "Consider Adding Google",
      summary: `Google's intent signals may boost your ${goalLabel} results.`,
      details: `Meta is good for discovery, but Google captures high-intent users actively searching. Test Search campaigns with 20-30% of budget.`,
      sentiment: "neutral",
    };
  }

  // Fallback (no platforms - shouldn't happen)
  return {
    category: "platform_mix",
    title: "Platform Selection Needed",
    summary: "Select platforms to get platform-specific insights.",
    details:
      "We recommend starting with the platform that best matches your goal.",
    sentiment: "neutral",
  };
}

// ============================================================================
// INSIGHT 3: EFFICIENCY / GOAL ALIGNMENT
// ============================================================================

function generateEfficiencyInsight(
  input: HealthCheckInput,
  scores: ScoreComponents
): Insight {
  const benchmarks = INDUSTRY_BENCHMARKS[input.industry];
  const { advancedMetrics } = input;
  const industryLabel = formatIndustry(input.industry);

  // If no metrics provided, give goal-specific advice
  if (!advancedMetrics || scores.efficiencyScore === 0) {
    return generateGoalAlignmentInsight(input);
  }

  // Analyze provided metrics
  const issues: string[] = [];
  const wins: string[] = [];

  if (advancedMetrics.cpa !== undefined) {
    const cpaRatio = advancedMetrics.cpa / benchmarks.avgCpa;
    if (cpaRatio > 1.3) {
      issues.push(
        `CPA ($${advancedMetrics.cpa}) is ${Math.round((cpaRatio - 1) * 100)}% above ${industryLabel} average`
      );
    } else if (cpaRatio < 0.8) {
      wins.push(`CPA is ${Math.round((1 - cpaRatio) * 100)}% below average`);
    }
  }

  if (advancedMetrics.roas !== undefined) {
    const roasRatio = advancedMetrics.roas / benchmarks.avgRoas;
    if (roasRatio < 0.7) {
      issues.push(
        `ROAS (${advancedMetrics.roas.toFixed(1)}x) is below ${industryLabel} benchmark of ${benchmarks.avgRoas}x`
      );
    } else if (roasRatio > 1.3) {
      wins.push(
        `ROAS is ${Math.round((roasRatio - 1) * 100)}% above benchmark`
      );
    }
  }

  if (advancedMetrics.ctr !== undefined) {
    const ctrRatio = advancedMetrics.ctr / benchmarks.avgCtr;
    if (ctrRatio < 0.6) {
      issues.push(`CTR (${advancedMetrics.ctr}%) suggests ad relevance issues`);
    } else if (ctrRatio > 1.5) {
      wins.push("Strong CTR indicates good ad-audience match");
    }
  }

  if (advancedMetrics.cvr !== undefined) {
    const cvrRatio = advancedMetrics.cvr / benchmarks.avgCvr;
    if (cvrRatio < 0.6) {
      issues.push(
        `CVR (${advancedMetrics.cvr}%) may indicate landing page issues`
      );
    } else if (cvrRatio > 1.5) {
      wins.push("High CVR shows strong conversion funnel");
    }
  }

  // Generate insight based on findings
  if (wins.length > issues.length) {
    return {
      category: "efficiency",
      title: "Strong Efficiency Metrics",
      summary: wins[0] || "Your metrics are performing well.",
      details:
        wins.join(". ") +
        (issues.length > 0
          ? ` Watch: ${issues.join(", ")}.`
          : " Keep optimizing!"),
      sentiment: "positive",
    };
  }

  if (issues.length > 0) {
    return {
      category: "efficiency",
      title: "Efficiency Opportunities",
      summary: issues[0] || "Room for improvement in your metrics.",
      details:
        issues.join(". ") +
        (wins.length > 0 ? ` Strength: ${wins.join(", ")}.` : ""),
      sentiment: "negative",
    };
  }

  return {
    category: "efficiency",
    title: "Metrics Within Range",
    summary: `Your performance is in line with ${industryLabel} averages.`,
    details:
      "Focus on incremental improvements through testing creative, audiences, and landing pages.",
    sentiment: "neutral",
  };
}

function generateGoalAlignmentInsight(input: HealthCheckInput): Insight {
  const goalLabel = formatGoal(input.primaryGoal);
  const industryLabel = formatIndustry(input.industry);

  const goalAdvice: Record<
    PrimaryGoal,
    { title: string; summary: string; details: string }
  > = {
    leads: {
      title: "Lead Generation Focus",
      summary: "Track cost per qualified lead, not just form fills.",
      details: `For ${industryLabel} lead gen, consider form pre-qualification, thank-you page tracking, and CRM integration for true lead quality measurement.`,
    },
    purchases: {
      title: "Purchase Optimization",
      summary: "Focus on ROAS and customer lifetime value, not just CPA.",
      details: `Track first-purchase CPA separately from repeat purchases. Consider attribution windows and cross-device tracking for accurate measurement.`,
    },
    calls: {
      title: "Call Tracking Priority",
      summary: "Ensure proper call tracking and qualification.",
      details: `Use call extensions, track call duration as a quality signal, and consider callback forms for after-hours. ${industryLabel} typically sees 60-90 second calls as qualified.`,
    },
    installs: {
      title: "App Install Strategy",
      summary: "Track post-install events, not just downloads.",
      details: `Focus on in-app actions (registrations, purchases) as key metrics. Consider iOS ATT impact on targeting and use SKAdNetwork campaigns.`,
    },
    awareness: {
      title: "Awareness Measurement",
      summary: "Use brand lift studies and reach frequency metrics.",
      details: `For awareness, track reach, frequency (3-5 is usually optimal), and run brand lift studies. Consider search volume lift as a secondary indicator.`,
    },
  };

  const advice = goalAdvice[input.primaryGoal];

  return {
    category: "goal_alignment",
    title: advice.title,
    summary: advice.summary,
    details: advice.details,
    sentiment: "neutral",
  };
}

// ============================================================================
// NEXT STEPS GENERATOR
// ============================================================================

export function generateNextSteps(
  input: HealthCheckInput,
  scores: ScoreComponents
): NextStep[] {
  const steps: NextStep[] = [];
  const benchmarks = INDUSTRY_BENCHMARKS[input.industry];

  // High priority: address low spend
  if (input.monthlyAdSpend < benchmarks.minEffectiveSpend) {
    steps.push({
      action: `Increase budget to at least $${formatNumber(benchmarks.minEffectiveSpend)}/mo for algorithm optimization`,
      priority: "high",
    });
  }

  // High priority: platform mismatch
  const fit = GOAL_PLATFORM_FIT[input.primaryGoal];
  const hasBoth = input.platforms.includes("both");
  const hasGoogle = input.platforms.includes("google") || hasBoth;
  const hasMeta = input.platforms.includes("meta") || hasBoth;

  if (!hasGoogle && fit.google > fit.meta) {
    steps.push({
      action: "Test Google Ads for better goal alignment",
      priority: "high",
    });
  } else if (!hasMeta && fit.meta > fit.google) {
    steps.push({
      action: "Test Meta Ads for better goal alignment",
      priority: "high",
    });
  }

  // Medium priority: efficiency improvements
  if (
    input.advancedMetrics?.cpa &&
    input.advancedMetrics.cpa > benchmarks.avgCpa * 1.3
  ) {
    steps.push({
      action: "Audit targeting and landing pages to reduce CPA",
      priority: "medium",
    });
  }

  if (
    input.advancedMetrics?.ctr &&
    input.advancedMetrics.ctr < benchmarks.avgCtr * 0.6
  ) {
    steps.push({
      action: "Test new ad creative to improve CTR",
      priority: "medium",
    });
  }

  // Always recommend connecting for detailed analysis
  steps.push({
    action:
      "Connect your ad accounts for automated monitoring and recommendations",
    priority: "medium",
  });

  // Return top 2
  return steps.slice(0, 2);
}

// ============================================================================
// MAIN GENERATOR
// ============================================================================

export function generateInsights(
  input: HealthCheckInput,
  scores: ScoreComponents
): Insight[] {
  return [
    generateSpendInsight(input, scores),
    generatePlatformInsight(input, scores),
    generateEfficiencyInsight(input, scores),
  ];
}

// ============================================================================
// HELPERS
// ============================================================================

function formatNumber(num: number): string {
  return num.toLocaleString("en-US");
}

function formatIndustry(industry: Industry): string {
  const labels: Record<Industry, string> = {
    ecommerce: "e-commerce",
    local_services: "local services",
    b2b: "B2B",
    saas: "SaaS",
    healthcare: "healthcare",
    finance: "finance",
    education: "education",
    other: "general business",
  };
  return labels[industry];
}

function formatGoal(goal: PrimaryGoal): string {
  const labels: Record<PrimaryGoal, string> = {
    leads: "lead generation",
    purchases: "purchase/sales",
    calls: "phone calls",
    installs: "app installs",
    awareness: "brand awareness",
  };
  return labels[goal];
}
