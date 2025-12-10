import OpenAI from 'openai';

export interface ContentSimplificationResult {
  simplified: string;
  tone: 'positive' | 'warning' | 'neutral' | 'alert';
  emoji?: string;
  readabilityScore?: number;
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
