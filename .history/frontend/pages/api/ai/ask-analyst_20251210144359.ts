import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';
import { withPgClient } from '@/lib/server/db';
import { createLogger } from '@/lib/logger';
import { buildExternalContextPack, toLLMExternalContext } from '@/lib/external/buildContextPack';
import { loadLatestOnboardingAnswers } from '@/lib/server/onboarding-config';
import { fetchPublicData } from '@/lib/server/reporting'; // Reusing for consistency
import OpenAI from 'openai';

const logger = createLogger('ask-analyst-api');

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface Citation {
  source: string;
  metric: string;
  value: string;
  date?: string;
}

interface AskAnalystRequestBody {
  prompt: string;
  mode?: 'simple' | 'advanced';
  context?: Record<string, any>;
  conversationHistory?: ConversationMessage[];
}

interface AnalystResponse {
  explanation: string;
  recommendations: string[];
  citations?: Citation[];
  followUpSuggestions?: string[];
}

const buildAnalystPrompt = (
  userPrompt: string, 
  context: any, 
  mode: 'simple' | 'advanced',
  conversationHistory?: ConversationMessage[]
): string => {
  const { recentMetrics, onboarding, publicData, externalContext } = context;

  let prompt = `You are an expert marketing analyst for FunnelLift AI. Your task is to provide clear, actionable insights and recommendations based on the user's question and the provided data.

User Question: "${userPrompt}"

--- CURRENT CONTEXT ---
`;

  if (onboarding) {
    prompt += `Organization Industry: ${onboarding.industry || 'not specified'}\n`;
    prompt += `Organization Geography: ${onboarding.geography || 'not specified'}\n`;
    prompt += `Organization Goals: ${onboarding.goals?.join(', ') || 'not specified'}\n`;
  }

  if (recentMetrics && recentMetrics.length > 0) {
    prompt += `Recent Marketing Performance (Last 7 days averaged):
`;
    recentMetrics.forEach((metric: any) => {
      prompt += `- ${metric.metric_type}: ${metric.avg_value}\n`;
    });
  }

  if (publicData && publicData.length > 0) {
    prompt += `Relevant Public Data Points:
`;
    publicData.forEach((dataPoint: any) => {
      prompt += `- ${dataPoint.name} (${dataPoint.geo_code}, ${dataPoint.date}): ${dataPoint.value}\n`;
    });
  }

  if (externalContext && externalContext.events && externalContext.events.length > 0) {
    prompt += `External Events: ${externalContext.events.join(', ')}\n`;
  }

  // Include conversation history for context awareness
  if (conversationHistory && conversationHistory.length > 0) {
    prompt += `\n--- CONVERSATION HISTORY ---\n`;
    conversationHistory.forEach((msg) => {
      prompt += `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.content}\n`;
    });
    prompt += `--- END HISTORY ---\n\n`;
  }

  if (mode === 'simple') {
    prompt += `
IMPORTANT: The user is a small business owner with limited marketing knowledge.
- Use plain English. Avoid jargon like "ROAS", "CPM", "attribution" unless you explain it simply.
- Be concise and encouraging.
- Focus on practical next steps.
- Provide 2-3 follow-up question suggestions to help them dig deeper.
`;
  } else {
    prompt += `
The user is a marketing professional. You can use industry standard terms and provide detailed analysis.
- Include data citations showing which metrics/sources informed your answer.
- Provide 3-4 relevant follow-up questions they might want to ask.
`;
  }

  prompt += `
Provide your response in JSON format with these fields:
{
  "explanation": "Your detailed answer as a string",
  "recommendations": ["Action 1", "Action 2", ...],
  "citations": [{"source": "Data Source Name", "metric": "Metric Name", "value": "Value", "date": "Optional date"}],
  "followUpSuggestions": ["Follow-up question 1", "Follow-up question 2", ...]
}
`;

  return prompt;
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);
    if (!orgId) {
      return res.status(401).json({ ok: false, error: 'Authentication failed' });
    }

    const { prompt: userPrompt, mode = 'advanced' } = req.body as AskAnalystRequestBody;
    if (!userPrompt) {
      return res.status(400).json({ ok: false, error: 'Missing user prompt' });
    }

    logger.info(`Ask Analyst request for org ${orgId} with prompt: ${userPrompt} (mode: ${mode})`);

    // 1. Fetch relevant data context
    const { rows: metricsRows } = await withPgClient(async (client) => {
      return client.query(
        `SELECT metric_type, AVG(metric_value) as avg_value
         FROM public.normalized_metrics_unified
         WHERE org_id = $1 AND date >= CURRENT_DATE - INTERVAL '7 days'
         GROUP BY metric_type`,
        [orgId]
      );
    });

    const onboardingAnswers = await loadLatestOnboardingAnswers(orgId);
    const geoLabel = typeof onboardingAnswers?.geography === 'string'
      ? onboardingAnswers.geography
      : (onboardingAnswers?.geography as { label?: string })?.label;

    const onboarding = onboardingAnswers; // Align with the context object expected by buildAnalystPrompt
    const dateRange = {
      startDate: new Date(new Date().setDate(new Date().getDate() - 30)).toISOString().split('T')[0],
      endDate: new Date().toISOString().split('T')[0],
    };
    const publicData = geoLabel ? await fetchPublicData(orgId, geoLabel, dateRange) : [];
    const externalContext = await buildExternalContextPack({
      orgId,
      weekEnd: new Date().toISOString().split('T')[0], // Placeholder for current date
      brandTerms: [],
      categoryTerms: [],
      ...(geoLabel ? { geo: geoLabel } : {}),
    });

    const context = {
      recentMetrics: metricsRows,
      onboarding,
      publicData,
      externalContext: toLLMExternalContext(externalContext),
    };

    // 2. Construct LLM prompt
    const llmPrompt = buildAnalystPrompt(userPrompt, context, mode);

    // 3. Call OpenAI API
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are an expert marketing analyst. Provide clear, concise, actionable explanations and recommendations in JSON format." },
        { role: "user", content: llmPrompt },
      ],
      response_format: { type: "json_object" },
      temperature: 0.5,
    });

    const rawContent = completion.choices[0]?.message?.content ?? "{}";
    const result = JSON.parse(rawContent) as AnalystResponse;

    res.status(200).json({ ok: true, data: result });
  } catch (error) {
    logger.error('Error in Ask Analyst API:', error instanceof Error ? error : undefined, { context: req.body });
    const message = error instanceof Error ? error.message : 'An unexpected error occurred';
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
