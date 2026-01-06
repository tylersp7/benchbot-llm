import OpenAI from "openai";
import type { SimplifiedRecommendation } from "@/types/simplified-dashboard";
import { withPgClient } from "@/lib/server/db";

export interface ContentSimplificationResult {
  simplified: string;
  tone: "positive" | "warning" | "neutral" | "alert";
  emoji?: string;
  readabilityScore?: number;
}

export interface RecommendationContext {
  industry?: string;
  goal?: string;
  platform?: string;
  platforms?: string[];
  budget?: number;
  userExperienceLevel?: "beginner" | "intermediate" | "advanced";
}

export interface MetricsData {
  spend?: number;
  clicks?: number;
  impressions?: number;
  conversions?: number;
  revenue?: number;
  ctr?: number;
  cpc?: number;
  cpa?: number;
  roas?: number;
  [key: string]: number | string | undefined;
}

/**
 * SimplifyReportContent Service
 *
 * Converts technical marketing metrics and insights into plain-language narratives
 * suitable for non-technical users (Essentials/Simplified tier).
 *
 * Implements spec requirement: "AI-Driven Simplification Engine"
 * - Technical insights → Layman-friendly summary
 * - Ad recommendations → Business-level advice
 *
 * Example transformations:
 * - "Your CPC has increased 12.7% on Facebook"
 *   → "Facebook ads are costing a bit more per click this week. Consider reviewing your audience or pausing low-converting ones."
 */
export class SimplifyReportContent {
  private openai: OpenAI;

  constructor(apiKey?: string) {
    this.openai = new OpenAI({
      apiKey: apiKey || process.env.OPENAI_API_KEY,
    });
  }

  /**
   * Simplify a technical insight into plain language
   * @param technicalText - The original technical metric or insight
   * @param context - Additional context (industry, goal, etc.)
   * @returns Simplified narrative with tone and optional emoji
   */
  async simplifyInsight(
    technicalText: string,
    context?: {
      industry?: string;
      goal?: string;
      platform?: string;
      userExperienceLevel?: "beginner" | "intermediate" | "advanced";
    }
  ): Promise<ContentSimplificationResult> {
    const systemPrompt = `You are a friendly marketing advisor who explains advertising metrics to non-technical business owners.
Your goal is to convert complex marketing jargon into simple, actionable advice.

Rules:
- Use simple words (8th grade reading level or lower)
- Include one relevant emoji that represents the sentiment
- Be encouraging but honest about challenges
- Focus on business impact, not technical details
- Keep explanations to 1-2 sentences max for metrics, 2-3 for recommendations
- Suggest next steps when relevant
- Use conversational tone like you're talking to a friend`;

    const userPrompt = `Convert this technical marketing insight into simple, friendly advice for a business owner:

Technical insight: "${technicalText}"
${context?.industry ? `\nIndustry: ${context.industry}` : ""}
${context?.goal ? `\nBusiness goal: ${context.goal}` : ""}
${context?.platform ? `\nPlatform: ${context.platform}` : ""}
${context?.userExperienceLevel ? `\nUser experience level: ${context.userExperienceLevel}` : ""}

Respond in JSON format:
{
  "simplified": "the simplified explanation (string)",
  "tone": "positive|warning|neutral|alert",
  "emoji": "single emoji that fits the tone"
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 200,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error("No response from OpenAI");
      }

      const parsed = JSON.parse(content);

      return {
        simplified: parsed.simplified,
        tone: parsed.tone || "neutral",
        emoji: parsed.emoji,
        readabilityScore: this.calculateReadabilityScore(parsed.simplified),
      };
    } catch (error) {
      console.error("Error simplifying insight:", error);
      // Fallback: return the original text as-is
      return {
        simplified: technicalText,
        tone: "neutral",
        emoji: "📊",
        readabilityScore: this.calculateReadabilityScore(technicalText),
      };
    }
  }

  /**
   * Simplify a full report summary
   * @param fullReport - The complete technical report text
   * @param context - Additional context for personalization
   * @returns Plain-language executive summary
   */
  async simplifyReportSummary(
    fullReport: string,
    context?: {
      industry?: string;
      goal?: string;
      userName?: string;
      userExperienceLevel?: "beginner" | "intermediate" | "advanced";
    }
  ): Promise<string> {
    const systemPrompt = `You are a friendly marketing advisor writing an executive summary for a business owner who has no marketing background.
Your summary should:
- Highlight 2-3 key findings that matter for their business
- Use simple language (8th grade reading level)
- Start with the most important insight
- End with one clear next step
- Include relevant emojis to break up text and add personality`;

    const userPrompt = `Create a simple executive summary from this report for a business owner:

Report:
${fullReport}

${context?.industry ? `\nThey run a ${context.industry} business` : ""}
${context?.goal ? `\nTheir main goal is: ${context.goal}` : ""}
${context?.userName ? `\nTheir name is ${context.userName}` : ""}

Write 2-3 short paragraphs that a non-technical business owner would understand.`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 400,
      });

      return response.choices[0]?.message?.content || fullReport;
    } catch (error) {
      console.error("Error simplifying report summary:", error);
      return fullReport;
    }
  }

  /**
   * Generate actionable recommendations in plain language
   * @param metrics - The current metrics data
   * @param context - User and business context
   * @returns Array of friendly recommendations
   */
  async generateFriendlyRecommendations(
    metrics: Record<string, number | string>,
    context?: {
      industry?: string;
      goal?: string;
      platform?: string;
      platforms?: string[];
      budget?: number;
      userExperienceLevel?: "beginner" | "intermediate" | "advanced";
    }
  ): Promise<Array<{ recommendation: string; impact: string; emoji: string }>> {
    const metricsStr = Object.entries(metrics)
      .map(([key, value]) => `${key}: ${value}`)
      .join("\n");

    const systemPrompt = `You are a friendly marketing advisor suggesting improvements to a business owner's ad campaigns.
Your recommendations should be:
- Specific and actionable
- Focused on business impact
- Realistic for their skill level
- Encouraging and supportive
- Include relevant emojis`;

    const userPrompt = `Based on these metrics, suggest 2-3 specific, friendly recommendations for improving their ads:

Metrics:
${metricsStr}

${context?.industry ? `\nIndustry: ${context.industry}` : ""}
${context?.goal ? `\nGoal: ${context.goal}` : ""}
${context?.platforms ? `\nPlatforms: ${context.platforms.join(", ")}` : ""}
${context?.budget ? `\nMonthly budget: $${context.budget}` : ""}
${context?.userExperienceLevel ? `\nExperience level: ${context.userExperienceLevel}` : ""}

Respond in JSON format with an array of objects:
[
  {
    "recommendation": "specific action to take",
    "impact": "expected outcome in business terms",
    "emoji": "single relevant emoji"
  }
]`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) return [];

      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Error generating recommendations:", error);
      return [];
    }
  }

  /**
   * Generate recommendations with full explainability data
   * Per spec: "Why?" links that reveal methodology and data signals
   *
   * @param metrics - Current performance metrics
   * @param context - User and business context
   * @returns Array of SimplifiedRecommendation with explainability
   */
  async generateRecommendationsWithExplainability(
    metrics: MetricsData,
    context?: RecommendationContext
  ): Promise<SimplifiedRecommendation[]> {
    const metricsStr = Object.entries(metrics)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => `${key}: ${value}`)
      .join("\n");

    const systemPrompt = `You are a marketing analytics expert generating actionable recommendations with full transparency.
For each recommendation, you must explain:
1. What data signal triggered this recommendation
2. How you calculated or derived the insight
3. Your confidence level (0-100)
4. Supporting metrics that back up your recommendation

Be specific about the data patterns you observed. Users want to understand WHY you're making each recommendation.`;

    const userPrompt = `Analyze these metrics and generate 2-4 prioritized recommendations with full explainability:

Current Metrics:
${metricsStr}

${context?.industry ? `Industry: ${context.industry}` : ""}
${context?.goal ? `Primary Goal: ${context.goal}` : ""}
${context?.platforms?.length ? `Platforms: ${context.platforms.join(", ")}` : ""}
${context?.budget ? `Monthly Budget: $${context.budget}` : ""}
${context?.userExperienceLevel ? `User Experience: ${context.userExperienceLevel}` : ""}

Respond in JSON format with an array of recommendation objects:
[
  {
    "id": 1,
    "title": "Clear action title (e.g., 'Increase Meta budget by 15%')",
    "reason": "1-2 sentence explanation of why this matters",
    "estimatedImpact": "High|Medium|Low impact description",
    "priority": 1,
    "category": "budget|targeting|creative|bidding|timing|general",
    "explainability": {
      "dataSignal": "What specific data pattern triggered this (e.g., 'CTR dropped 23% over 7 days while CPC increased 15%')",
      "methodology": "How you derived this insight (e.g., 'Compared week-over-week performance and identified declining efficiency')",
      "confidence": 85,
      "supportingMetrics": [
        {"name": "CTR", "value": "1.2%", "trend": "down"},
        {"name": "CPC", "value": "$2.45", "trend": "up"}
      ]
    }
  }
]

Important:
- Priority 1 = most important, higher numbers = less urgent
- Be specific about numbers and percentages in dataSignal
- Confidence should reflect data quality and pattern strength
- Category helps users understand the type of change needed`;

    try {
      const response = await this.openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.5, // Lower temperature for more consistent structured output
        max_tokens: 1500,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) return this.getFallbackRecommendations(metrics, context);

      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (!jsonMatch) return this.getFallbackRecommendations(metrics, context);

      const parsed = JSON.parse(jsonMatch[0]);
      if (!Array.isArray(parsed))
        return this.getFallbackRecommendations(metrics, context);

      // Validate and sanitize the response
      return parsed.map((rec, index) => ({
        id: rec.id || index + 1,
        title: rec.title || "Review your campaign performance",
        reason: rec.reason || "Based on current metrics analysis",
        estimatedImpact: rec.estimatedImpact || "Medium",
        priority: rec.priority || index + 1,
        category: this.validateCategory(rec.category),
        industries: context?.industry ? [context.industry] : undefined,
        explainability: rec.explainability
          ? {
              dataSignal:
                this.sanitizeExplainabilityText(
                  rec.explainability.dataSignal
                ) || "Performance patterns detected",
              methodology:
                rec.explainability.methodology ||
                "Analyzed recent performance trends",
              confidence: Math.min(
                100,
                Math.max(0, rec.explainability.confidence || 70)
              ),
              supportingMetrics: Array.isArray(
                rec.explainability.supportingMetrics
              )
                ? rec.explainability.supportingMetrics.map(
                    (m: { name?: string; value?: string; trend?: string }) => ({
                      name: m.name || "Metric",
                      value: this.sanitizeMetricValue(m.value),
                      trend: this.validateTrend(m.trend),
                    })
                  )
                : undefined,
            }
          : undefined,
      }));
    } catch (error) {
      console.error(
        "Error generating recommendations with explainability:",
        error
      );
      return this.getFallbackRecommendations(metrics, context);
    }
  }

  /**
   * Validate category value
   */
  private validateCategory(
    category: string | undefined
  ): "budget" | "targeting" | "creative" | "bidding" | "timing" | "general" {
    const validCategories = [
      "budget",
      "targeting",
      "creative",
      "bidding",
      "timing",
      "general",
    ];
    if (category && validCategories.includes(category)) {
      return category as
        | "budget"
        | "targeting"
        | "creative"
        | "bidding"
        | "timing"
        | "general";
    }
    return "general";
  }

  /**
   * Validate trend value
   */
  private validateTrend(trend: string | undefined): "up" | "down" | "stable" {
    if (trend === "up" || trend === "down" || trend === "stable") {
      return trend;
    }
    return "stable";
  }

  private sanitizeMetricValue(value: unknown): string {
    if (value === undefined || value === null || value === "") return "N/A";
    const numeric =
      typeof value === "number" ? value : Number.parseFloat(String(value));
    if (!Number.isFinite(numeric)) return "N/A";
    const maxMagnitude = 1_000_000_000_000;
    if (Math.abs(numeric) > maxMagnitude) return "N/A";
    return String(value);
  }

  private sanitizeExplainabilityText(text?: string): string | undefined {
    if (!text) return undefined;
    const numericToken = /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi;
    return text.replace(numericToken, match => {
      const numeric = Number.parseFloat(match);
      if (!Number.isFinite(numeric)) return "N/A";
      if (Math.abs(numeric) > 1_000_000_000_000) return "N/A";
      return match;
    });
  }

  /**
   * Generate fallback recommendations when AI fails
   */
  private getFallbackRecommendations(
    metrics: MetricsData,
    context?: RecommendationContext
  ): SimplifiedRecommendation[] {
    const recommendations: SimplifiedRecommendation[] = [];
    let id = 1;

    // Check for high CPA
    if (metrics.cpa && typeof metrics.cpa === "number" && metrics.cpa > 50) {
      recommendations.push({
        id: id++,
        title: "Review campaigns with high cost per acquisition",
        reason: `Your CPA of $${metrics.cpa.toFixed(2)} may be affecting profitability. Consider pausing underperforming ad sets.`,
        estimatedImpact: "High",
        priority: 1,
        category: "budget",
        explainability: {
          dataSignal: `CPA is $${metrics.cpa.toFixed(2)}, which is above typical benchmarks`,
          methodology:
            "Compared your CPA against industry standards and identified optimization opportunity",
          confidence: 75,
          supportingMetrics: [
            {
              name: "CPA",
              value: `$${metrics.cpa.toFixed(2)}`,
              trend: "up" as const,
            },
          ],
        },
      });
    }

    // Check for low CTR
    if (metrics.ctr && typeof metrics.ctr === "number" && metrics.ctr < 1) {
      recommendations.push({
        id: id++,
        title: "Improve ad creative to boost click-through rate",
        reason: `Your CTR of ${metrics.ctr.toFixed(2)}% is below average. Test new headlines or images to capture more attention.`,
        estimatedImpact: "Medium",
        priority: 2,
        category: "creative",
        explainability: {
          dataSignal: `CTR at ${metrics.ctr.toFixed(2)}% is below the 1% benchmark`,
          methodology: "Analyzed click performance relative to impressions",
          confidence: 80,
          supportingMetrics: [
            {
              name: "CTR",
              value: `${metrics.ctr.toFixed(2)}%`,
              trend: "down" as const,
            },
          ],
        },
      });
    }

    // Check for good ROAS (positive reinforcement)
    if (metrics.roas && typeof metrics.roas === "number" && metrics.roas > 3) {
      recommendations.push({
        id: id++,
        title: "Scale your best-performing campaigns",
        reason: `With a ROAS of ${metrics.roas.toFixed(1)}x, you have room to increase budget on winning campaigns.`,
        estimatedImpact: "High",
        priority: 1,
        category: "budget",
        explainability: {
          dataSignal: `ROAS of ${metrics.roas.toFixed(1)}x indicates strong campaign performance`,
          methodology:
            "Identified campaigns exceeding profitability threshold (3x ROAS)",
          confidence: 85,
          supportingMetrics: [
            {
              name: "ROAS",
              value: `${metrics.roas.toFixed(1)}x`,
              trend: "up" as const,
            },
          ],
        },
      });
    }

    // Default recommendation if no specific issues found
    if (recommendations.length === 0) {
      recommendations.push({
        id: id++,
        title: "Monitor your campaign performance weekly",
        reason:
          "Regular performance reviews help catch issues early and identify opportunities.",
        estimatedImpact: "Medium",
        priority: 3,
        category: "general",
        explainability: {
          dataSignal: "No critical issues detected in current metrics",
          methodology:
            "Scanned all available metrics for anomalies and opportunities",
          confidence: 70,
        },
      });
    }

    return recommendations;
  }

  /**
   * Calculate readability score (Flesch-Kincaid style)
   * @param text - The text to score
   * @returns Score 0-100 (higher = simpler)
   */
  private calculateReadabilityScore(text: string): number {
    const sentences =
      text.split(/[.!?]+/).filter(s => s.trim().length > 0).length || 1;
    const words = text.split(/\s+/).length;
    const syllables = this.countSyllables(text);

    // Flesch-Kincaid Grade formula simplified
    const grade =
      0.39 * (words / sentences) + 11.8 * (syllables / words) - 15.59;

    // Convert grade to 0-100 readability score
    const score = Math.max(0, Math.min(100, 100 - grade * 5));
    return Math.round(score);
  }

  /**
   * Rough syllable counter
   */
  private countSyllables(text: string): number {
    const words = text.toLowerCase().split(/\s+/);
    let count = 0;

    words.forEach(word => {
      // Simple heuristic: count vowel groups
      const vowelGroups = (word.match(/[aeiou]+/g) || []).length;
      count += Math.max(1, vowelGroups);
    });

    return count;
  }
}

/**
 * Server-side function to simplify a single insight
 */
export async function simplifyInsight(
  technicalText: string,
  context?: {
    industry?: string;
    goal?: string;
    platform?: string;
    userExperienceLevel?: "beginner" | "intermediate" | "advanced";
  }
): Promise<ContentSimplificationResult> {
  const service = new SimplifyReportContent();
  return service.simplifyInsight(technicalText, context);
}

/**
 * Server-side function to simplify a full report
 */
export async function simplifyReportSummary(
  fullReport: string,
  context?: {
    industry?: string;
    goal?: string;
    userName?: string;
    userExperienceLevel?: "beginner" | "intermediate" | "advanced";
  }
): Promise<string> {
  const service = new SimplifyReportContent();
  return service.simplifyReportSummary(fullReport, context);
}

// ============================================================================
// V2 Recommendation Enhancement (Phase 3)
// ============================================================================

type ImpactScore = 1 | 2 | 3 | 4 | 5;
type ConfidenceScore = 1 | 2 | 3 | 4 | 5;
type Urgency = "low" | "medium" | "high";
type RiskLevel = "low" | "medium" | "high";
type Tier = "free" | "essentials" | "pro";

/**
 * Convert text impact description to 1-5 score.
 */
export function calculateImpactScore(estimatedImpact: string): ImpactScore {
  const lower = estimatedImpact.toLowerCase();
  if (
    lower.includes("very high") ||
    lower.includes("significant") ||
    lower.includes("major")
  ) {
    return 5;
  }
  if (lower.includes("high")) {
    return 4;
  }
  if (lower.includes("medium") || lower.includes("moderate")) {
    return 3;
  }
  if (lower.includes("low") || lower.includes("minor")) {
    return 2;
  }
  return 1;
}

/**
 * Convert confidence percentage (0-100) to 1-5 score.
 */
export function calculateConfidenceScore(
  confidencePct: number
): ConfidenceScore {
  if (confidencePct >= 90) return 5;
  if (confidencePct >= 75) return 4;
  if (confidencePct >= 60) return 3;
  if (confidencePct >= 40) return 2;
  return 1;
}

/**
 * Infer urgency from metrics and recommendation category.
 */
export function inferUrgency(
  rec: SimplifiedRecommendation,
  metrics?: MetricsData
): Urgency {
  // High urgency for budget issues or declining ROAS
  if (rec.category === "budget") {
    const roas = metrics?.roas;
    if (typeof roas === "number" && roas < 1) return "high";
  }

  // High urgency if CPA is very high
  if (rec.category === "budget" || rec.category === "bidding") {
    const cpa = metrics?.cpa;
    if (typeof cpa === "number" && cpa > 100) return "high";
  }

  // Medium urgency for targeting or creative issues
  if (rec.category === "targeting" || rec.category === "creative") {
    return "medium";
  }

  // Low urgency for timing or general recommendations
  if (rec.category === "timing" || rec.category === "general") {
    return "low";
  }

  // Default based on priority
  if (rec.priority && rec.priority <= 1) return "high";
  if (rec.priority && rec.priority <= 2) return "medium";
  return "low";
}

/**
 * Infer risk level from recommendation category and impact.
 */
export function inferRiskLevel(rec: SimplifiedRecommendation): RiskLevel {
  // Budget changes are medium risk (spend impact)
  if (rec.category === "budget") return "medium";

  // Bidding changes are higher risk (can affect costs quickly)
  if (rec.category === "bidding") return "medium";

  // Targeting changes are medium risk (can affect volume)
  if (rec.category === "targeting") return "medium";

  // Creative changes are low risk (easy to test/revert)
  if (rec.category === "creative") return "low";

  // Timing changes are low risk
  if (rec.category === "timing") return "low";

  // Default
  return "low";
}

/**
 * Generate expected outcome based on category and metrics.
 */
export function generateExpectedOutcome(
  rec: SimplifiedRecommendation,
  metrics?: MetricsData
): SimplifiedRecommendation["expectedOutcome"] {
  const impact = rec.estimatedImpact?.toLowerCase() || "";

  // Parse impact range from text if available
  const rangeMatch = impact.match(/(\d+)[-%]?\s*(?:to|-)\s*(\d+)[-%]?/);
  let rangePct: [number, number] = [5, 15]; // Default range

  if (rangeMatch) {
    rangePct = [parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10)];
  } else if (impact.includes("high")) {
    rangePct = [15, 30];
  } else if (impact.includes("medium")) {
    rangePct = [8, 20];
  } else if (impact.includes("low")) {
    rangePct = [2, 10];
  }

  // Determine metric and direction based on category
  switch (rec.category) {
    case "budget":
      if (impact.includes("scale") || impact.includes("grow")) {
        return { metric: "Conversions", direction: "increase", rangePct };
      }
      if (impact.includes("waste") || impact.includes("cut")) {
        return { metric: "Spend", direction: "reduce_waste", rangePct };
      }
      return { metric: "CPA", direction: "improve", rangePct };

    case "bidding":
      return { metric: "CPA", direction: "improve", rangePct };

    case "targeting":
      return { metric: "CTR", direction: "improve", rangePct };

    case "creative":
      return { metric: "CTR", direction: "improve", rangePct };

    case "timing":
      return { metric: "ROAS", direction: "improve", rangePct };

    default:
      return { metric: "ROAS", direction: "improve", rangePct };
  }
}

/**
 * Generate evidence points from explainability data.
 */
export function generateEvidence(rec: SimplifiedRecommendation): string[] {
  const evidence: string[] = [];

  if (rec.explainability?.dataSignal) {
    evidence.push(rec.explainability.dataSignal);
  }

  if (rec.explainability?.supportingMetrics) {
    rec.explainability.supportingMetrics.forEach(m => {
      const trend = m.trend === "up" ? "↑" : m.trend === "down" ? "↓" : "→";
      evidence.push(`${m.name}: ${m.value} ${trend}`);
    });
  }

  // Ensure at least one evidence point
  if (evidence.length === 0) {
    evidence.push("Based on performance analysis");
  }

  return evidence.slice(0, 3); // Max 3 evidence points
}

/**
 * Apply content locking based on subscription tier.
 * Free tier sees titles and summaries, but action details are locked.
 */
export function applyRecommendationLocking(
  recommendations: SimplifiedRecommendation[],
  tier: Tier
): SimplifiedRecommendation[] {
  if (tier === "pro") {
    // Pro users see everything unlocked
    return recommendations.map(rec => ({ ...rec, locked: false }));
  }

  if (tier === "essentials") {
    // Essentials: first recommendation unlocked, rest locked
    return recommendations.map((rec, index) => ({
      ...rec,
      locked: index > 0,
    }));
  }

  // Free: all locked except first
  return recommendations.map((rec, index) => ({
    ...rec,
    locked: index > 0,
  }));
}

/**
 * Enhance recommendations with V2 fields and sort by rank score.
 *
 * @param recommendations - Original recommendations
 * @param tier - User's subscription tier
 * @param metrics - Current metrics data (optional, for context)
 * @returns Enhanced recommendations sorted by rank score
 */
export function enhanceRecommendationsV2(
  recommendations: SimplifiedRecommendation[],
  tier: Tier = "free",
  metrics?: MetricsData
): SimplifiedRecommendation[] {
  // Enhance each recommendation with V2 fields
  const enhanced = recommendations.map(rec => {
    const impactScore = calculateImpactScore(rec.estimatedImpact || "medium");
    const confidenceScore = calculateConfidenceScore(
      rec.explainability?.confidence ?? 70
    );
    const rankScore = impactScore * confidenceScore;

    return {
      ...rec,
      impactScore,
      confidenceScore,
      urgency: inferUrgency(rec, metrics),
      riskLevel: inferRiskLevel(rec),
      evidence: generateEvidence(rec),
      expectedOutcome: generateExpectedOutcome(rec, metrics),
      rankScore,
    };
  });

  // Sort by rank score (highest first)
  const sorted = enhanced.sort(
    (a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0)
  );

  // Update priority based on new rank
  sorted.forEach((rec, index) => {
    rec.priority = index + 1;
  });

  // Apply locking based on tier
  return applyRecommendationLocking(sorted, tier);
}

/**
 * Get top N recommendations after V2 enhancement.
 */
export function getTopRecommendations(
  recommendations: SimplifiedRecommendation[],
  tier: Tier = "free",
  metrics?: MetricsData,
  limit: number = 3
): SimplifiedRecommendation[] {
  const enhanced = enhanceRecommendationsV2(recommendations, tier, metrics);
  return enhanced.slice(0, limit);
}

/**
 * Filter recommendations by category.
 */
export function filterRecommendationsByCategory(
  recommendations: SimplifiedRecommendation[],
  category: SimplifiedRecommendation["category"]
): SimplifiedRecommendation[] {
  return recommendations.filter(rec => rec.category === category);
}

/**
 * Filter recommendations by urgency level.
 */
export function filterRecommendationsByUrgency(
  recommendations: SimplifiedRecommendation[],
  urgency: Urgency
): SimplifiedRecommendation[] {
  return recommendations.filter(rec => rec.urgency === urgency);
}

// ============================================================================
// Effectiveness-Based Ranking (Enhancement: Recommendation Outcome Tracking)
// ============================================================================

/**
 * Recommendation effectiveness data from historical outcomes
 */
export interface RecommendationEffectivenessData {
  recommendationType: string;
  successRate: number | null;
  avgImprovement: number | null;
  confidenceScore: number;
  sampleSize: number;
}

/**
 * Fetches historical effectiveness data for recommendation types.
 * Uses industry and platform context when available.
 */
export async function getRecommendationEffectiveness(
  recommendationTypes: string[],
  context?: { industry?: string; platform?: string }
): Promise<Map<string, RecommendationEffectivenessData>> {
  const effectivenessMap = new Map<string, RecommendationEffectivenessData>();

  if (recommendationTypes.length === 0) {
    return effectivenessMap;
  }

  try {
    await withPgClient(async client => {
      // Query effectiveness data, preferring industry/platform-specific data
      const result = await client.query<{
        recommendation_type: string;
        industry: string | null;
        platform: string | null;
        success_rate: string | null;
        avg_metric_improvement: string | null;
        confidence_score: string;
        total_measured: string;
      }>(
        `SELECT
          recommendation_type,
          industry,
          platform,
          success_rate,
          avg_metric_improvement,
          confidence_score,
          total_measured
        FROM recommendation_effectiveness
        WHERE recommendation_type = ANY($1)
        ORDER BY
          -- Prefer exact industry match, then platform match, then global
          CASE
            WHEN industry = $2 AND platform = $3 THEN 1
            WHEN industry = $2 AND platform IS NULL THEN 2
            WHEN industry IS NULL AND platform = $3 THEN 3
            WHEN industry IS NULL AND platform IS NULL THEN 4
            ELSE 5
          END,
          confidence_score DESC`,
        [
          recommendationTypes,
          context?.industry ?? null,
          context?.platform ?? null,
        ]
      );

      // Group by recommendation type, keeping the best match
      for (const row of result.rows) {
        if (!effectivenessMap.has(row.recommendation_type)) {
          effectivenessMap.set(row.recommendation_type, {
            recommendationType: row.recommendation_type,
            successRate: row.success_rate ? parseFloat(row.success_rate) : null,
            avgImprovement: row.avg_metric_improvement
              ? parseFloat(row.avg_metric_improvement)
              : null,
            confidenceScore: parseFloat(row.confidence_score || "0"),
            sampleSize: parseInt(row.total_measured || "0", 10),
          });
        }
      }
    });
  } catch (error) {
    console.error("[getRecommendationEffectiveness] Error:", error);
    // Return empty map on error - ranking will proceed without effectiveness data
  }

  return effectivenessMap;
}

/**
 * Calculate an effectiveness boost factor for ranking.
 * Higher success rate + more confidence = higher boost.
 *
 * @returns A multiplier between 1.0 (no boost) and 1.5 (max boost)
 */
export function calculateEffectivenessBoost(
  effectiveness: RecommendationEffectivenessData | undefined
): number {
  if (!effectiveness || effectiveness.successRate === null) {
    return 1.0; // No data = no boost
  }

  // Base boost from success rate (0-50% boost based on 0-100% success rate)
  const successBoost = effectiveness.successRate * 0.5;

  // Scale by confidence (don't fully trust low sample sizes)
  const confidenceMultiplier = effectiveness.confidenceScore;

  return 1.0 + successBoost * confidenceMultiplier;
}

/**
 * Map recommendation category to expected recommendation_type in database.
 * Used to look up effectiveness data.
 */
function categoryToRecommendationType(
  category: SimplifiedRecommendation["category"],
  title?: string
): string {
  // Try to infer more specific type from title
  const lowerTitle = (title || "").toLowerCase();

  if (lowerTitle.includes("pause")) return "pause_campaign";
  if (lowerTitle.includes("increase budget") || lowerTitle.includes("scale"))
    return "increase_budget";
  if (lowerTitle.includes("decrease budget") || lowerTitle.includes("cut"))
    return "decrease_budget";
  if (lowerTitle.includes("reallocat")) return "budget_reallocation";
  if (lowerTitle.includes("increase bid")) return "increase_bid";
  if (lowerTitle.includes("decrease bid") || lowerTitle.includes("lower bid"))
    return "decrease_bid";
  if (lowerTitle.includes("expand") || lowerTitle.includes("broaden"))
    return "expand_audience";
  if (lowerTitle.includes("narrow") || lowerTitle.includes("refine"))
    return "narrow_audience";
  if (lowerTitle.includes("negative")) return "add_negative_keywords";
  if (lowerTitle.includes("schedule") || lowerTitle.includes("timing"))
    return "optimize_schedule";
  if (lowerTitle.includes("creative") || lowerTitle.includes("refresh"))
    return "refresh_creative";

  // Fall back to category-based mapping
  switch (category) {
    case "budget":
      return "budget_reallocation";
    case "bidding":
      return "increase_bid";
    case "targeting":
      return "narrow_audience";
    case "creative":
      return "refresh_creative";
    case "timing":
      return "optimize_schedule";
    default:
      return "general";
  }
}

/**
 * Enhanced V2 recommendations with effectiveness-based ranking.
 *
 * This is the async version that fetches historical effectiveness data
 * and uses it to boost recommendations that have worked well in the past.
 *
 * @param recommendations - Original recommendations
 * @param tier - User's subscription tier
 * @param metrics - Current metrics data (optional)
 * @param context - Industry and platform context for effectiveness lookup
 * @returns Enhanced recommendations sorted by effectiveness-weighted rank score
 */
export async function enhanceRecommendationsWithEffectiveness(
  recommendations: SimplifiedRecommendation[],
  tier: Tier = "free",
  metrics?: MetricsData,
  context?: { industry?: string; platform?: string }
): Promise<SimplifiedRecommendation[]> {
  // Get recommendation types for effectiveness lookup
  const recTypes = recommendations.map(rec =>
    categoryToRecommendationType(rec.category, rec.title)
  );
  const uniqueTypes = [...new Set(recTypes)];

  // Fetch effectiveness data
  const effectivenessData = await getRecommendationEffectiveness(
    uniqueTypes,
    context
  );

  // Enhance each recommendation with V2 fields + effectiveness
  const enhanced = recommendations.map(rec => {
    const impactScore = calculateImpactScore(rec.estimatedImpact || "medium");
    const confidenceScore = calculateConfidenceScore(
      rec.explainability?.confidence ?? 70
    );

    // Get effectiveness boost for this recommendation type
    const recType = categoryToRecommendationType(rec.category, rec.title);
    const effectiveness = effectivenessData.get(recType);
    const effectivenessBoost = calculateEffectivenessBoost(effectiveness);

    // Enhanced rank score with effectiveness
    const rankScore = impactScore * confidenceScore * effectivenessBoost;

    return {
      ...rec,
      impactScore,
      confidenceScore,
      urgency: inferUrgency(rec, metrics),
      riskLevel: inferRiskLevel(rec),
      evidence: generateEvidence(rec),
      expectedOutcome: generateExpectedOutcome(rec, metrics),
      rankScore,
      // Add effectiveness metadata for transparency
      historicalSuccessRate: effectiveness?.successRate ?? undefined,
      historicalSampleSize: effectiveness?.sampleSize ?? undefined,
    };
  });

  // Sort by rank score (highest first)
  const sorted = enhanced.sort(
    (a, b) => (b.rankScore ?? 0) - (a.rankScore ?? 0)
  );

  // Update priority based on new rank
  sorted.forEach((rec, index) => {
    rec.priority = index + 1;
  });

  // Apply locking based on tier
  return applyRecommendationLocking(sorted, tier);
}
