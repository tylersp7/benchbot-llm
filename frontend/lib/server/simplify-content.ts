import OpenAI from 'openai';
import type { SimplifiedRecommendation } from '@/types/simplified-dashboard';

export interface ContentSimplificationResult {
  simplified: string;
  tone: 'positive' | 'warning' | 'neutral' | 'alert';
  emoji?: string;
  readabilityScore?: number;
}

export interface RecommendationContext {
  industry?: string;
  goal?: string;
  platform?: string;
  platforms?: string[];
  budget?: number;
  userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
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
      userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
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
${context?.industry ? `\nIndustry: ${context.industry}` : ''}
${context?.goal ? `\nBusiness goal: ${context.goal}` : ''}
${context?.platform ? `\nPlatform: ${context.platform}` : ''}
${context?.userExperienceLevel ? `\nUser experience level: ${context.userExperienceLevel}` : ''}

Respond in JSON format:
{
  "simplified": "the simplified explanation (string)",
  "tone": "positive|warning|neutral|alert",
  "emoji": "single emoji that fits the tone"
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 200,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new Error('No response from OpenAI');
      }

      const parsed = JSON.parse(content);
      
      return {
        simplified: parsed.simplified,
        tone: parsed.tone || 'neutral',
        emoji: parsed.emoji,
        readabilityScore: this.calculateReadabilityScore(parsed.simplified),
      };
    } catch (error) {
      console.error('Error simplifying insight:', error);
      // Fallback: return the original text as-is
      return {
        simplified: technicalText,
        tone: 'neutral',
        emoji: '📊',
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
      userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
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

${context?.industry ? `\nThey run a ${context.industry} business` : ''}
${context?.goal ? `\nTheir main goal is: ${context.goal}` : ''}
${context?.userName ? `\nTheir name is ${context.userName}` : ''}

Write 2-3 short paragraphs that a non-technical business owner would understand.`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 400,
      });

      return response.choices[0]?.message?.content || fullReport;
    } catch (error) {
      console.error('Error simplifying report summary:', error);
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
      userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
    }
  ): Promise<Array<{ recommendation: string; impact: string; emoji: string }>> {
    const metricsStr = Object.entries(metrics)
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n');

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

${context?.industry ? `\nIndustry: ${context.industry}` : ''}
${context?.goal ? `\nGoal: ${context.goal}` : ''}
${context?.platforms ? `\nPlatforms: ${context.platforms.join(', ')}` : ''}
${context?.budget ? `\nMonthly budget: $${context.budget}` : ''}
${context?.userExperienceLevel ? `\nExperience level: ${context.userExperienceLevel}` : ''}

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
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
        max_tokens: 500,
      });

      const content = response.choices[0]?.message?.content;
      if (!content) return [];

      const parsed = JSON.parse(content);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error('Error generating recommendations:', error);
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
      .join('\n');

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

${context?.industry ? `Industry: ${context.industry}` : ''}
${context?.goal ? `Primary Goal: ${context.goal}` : ''}
${context?.platforms?.length ? `Platforms: ${context.platforms.join(', ')}` : ''}
${context?.budget ? `Monthly Budget: $${context.budget}` : ''}
${context?.userExperienceLevel ? `User Experience: ${context.userExperienceLevel}` : ''}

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
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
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
      if (!Array.isArray(parsed)) return this.getFallbackRecommendations(metrics, context);

      // Validate and sanitize the response
      return parsed.map((rec, index) => ({
        id: rec.id || index + 1,
        title: rec.title || 'Review your campaign performance',
        reason: rec.reason || 'Based on current metrics analysis',
        estimatedImpact: rec.estimatedImpact || 'Medium',
        priority: rec.priority || index + 1,
        category: this.validateCategory(rec.category),
        industries: context?.industry ? [context.industry] : undefined,
        explainability: rec.explainability
          ? {
              dataSignal: rec.explainability.dataSignal || 'Performance patterns detected',
              methodology: rec.explainability.methodology || 'Analyzed recent performance trends',
              confidence: Math.min(100, Math.max(0, rec.explainability.confidence || 70)),
              supportingMetrics: Array.isArray(rec.explainability.supportingMetrics)
                ? rec.explainability.supportingMetrics.map((m: { name?: string; value?: string; trend?: string }) => ({
                    name: m.name || 'Metric',
                    value: String(m.value || 'N/A'),
                    trend: this.validateTrend(m.trend),
                  }))
                : undefined,
            }
          : undefined,
      }));
    } catch (error) {
      console.error('Error generating recommendations with explainability:', error);
      return this.getFallbackRecommendations(metrics, context);
    }
  }

  /**
   * Validate category value
   */
  private validateCategory(
    category: string | undefined
  ): 'budget' | 'targeting' | 'creative' | 'bidding' | 'timing' | 'general' {
    const validCategories = ['budget', 'targeting', 'creative', 'bidding', 'timing', 'general'];
    if (category && validCategories.includes(category)) {
      return category as 'budget' | 'targeting' | 'creative' | 'bidding' | 'timing' | 'general';
    }
    return 'general';
  }

  /**
   * Validate trend value
   */
  private validateTrend(trend: string | undefined): 'up' | 'down' | 'stable' {
    if (trend === 'up' || trend === 'down' || trend === 'stable') {
      return trend;
    }
    return 'stable';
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
    if (metrics.cpa && typeof metrics.cpa === 'number' && metrics.cpa > 50) {
      recommendations.push({
        id: id++,
        title: 'Review campaigns with high cost per acquisition',
        reason: `Your CPA of $${metrics.cpa.toFixed(2)} may be affecting profitability. Consider pausing underperforming ad sets.`,
        estimatedImpact: 'High',
        priority: 1,
        category: 'budget',
        explainability: {
          dataSignal: `CPA is $${metrics.cpa.toFixed(2)}, which is above typical benchmarks`,
          methodology: 'Compared your CPA against industry standards and identified optimization opportunity',
          confidence: 75,
          supportingMetrics: [
            { name: 'CPA', value: `$${metrics.cpa.toFixed(2)}`, trend: 'up' as const },
          ],
        },
      });
    }

    // Check for low CTR
    if (metrics.ctr && typeof metrics.ctr === 'number' && metrics.ctr < 1) {
      recommendations.push({
        id: id++,
        title: 'Improve ad creative to boost click-through rate',
        reason: `Your CTR of ${metrics.ctr.toFixed(2)}% is below average. Test new headlines or images to capture more attention.`,
        estimatedImpact: 'Medium',
        priority: 2,
        category: 'creative',
        explainability: {
          dataSignal: `CTR at ${metrics.ctr.toFixed(2)}% is below the 1% benchmark`,
          methodology: 'Analyzed click performance relative to impressions',
          confidence: 80,
          supportingMetrics: [
            { name: 'CTR', value: `${metrics.ctr.toFixed(2)}%`, trend: 'down' as const },
          ],
        },
      });
    }

    // Check for good ROAS (positive reinforcement)
    if (metrics.roas && typeof metrics.roas === 'number' && metrics.roas > 3) {
      recommendations.push({
        id: id++,
        title: 'Scale your best-performing campaigns',
        reason: `With a ROAS of ${metrics.roas.toFixed(1)}x, you have room to increase budget on winning campaigns.`,
        estimatedImpact: 'High',
        priority: 1,
        category: 'budget',
        explainability: {
          dataSignal: `ROAS of ${metrics.roas.toFixed(1)}x indicates strong campaign performance`,
          methodology: 'Identified campaigns exceeding profitability threshold (3x ROAS)',
          confidence: 85,
          supportingMetrics: [
            { name: 'ROAS', value: `${metrics.roas.toFixed(1)}x`, trend: 'up' as const },
          ],
        },
      });
    }

    // Default recommendation if no specific issues found
    if (recommendations.length === 0) {
      recommendations.push({
        id: id++,
        title: 'Monitor your campaign performance weekly',
        reason: 'Regular performance reviews help catch issues early and identify opportunities.',
        estimatedImpact: 'Medium',
        priority: 3,
        category: 'general',
        explainability: {
          dataSignal: 'No critical issues detected in current metrics',
          methodology: 'Scanned all available metrics for anomalies and opportunities',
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
    const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0).length || 1;
    const words = text.split(/\s+/).length;
    const syllables = this.countSyllables(text);

    // Flesch-Kincaid Grade formula simplified
    const grade = (0.39 * (words / sentences)) + (11.8 * (syllables / words)) - 15.59;
    
    // Convert grade to 0-100 readability score
    const score = Math.max(0, Math.min(100, 100 - (grade * 5)));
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
    userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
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
    userExperienceLevel?: 'beginner' | 'intermediate' | 'advanced';
  }
): Promise<string> {
  const service = new SimplifyReportContent();
  return service.simplifyReportSummary(fullReport, context);
}
