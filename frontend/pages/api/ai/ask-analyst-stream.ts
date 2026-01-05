/**
 * Ask Analyst Stream API - SSE Streaming for LLM Responses
 *
 * Provides real-time streaming of AI analyst responses using Server-Sent Events.
 * This reduces perceived latency by showing text as it's generated.
 *
 * Usage:
 * - Connect via POST with prompt in body
 * - Receive SSE events: 'chunk' (content), 'done' (complete), 'error'
 */

import { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import { authenticateApiRequest } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";
import {
  buildExternalContextPack,
  toLLMExternalContext,
} from "@/lib/external/buildContextPack";
import { loadLatestOnboardingAnswers } from "@/lib/server/onboarding-config";
import { fetchPublicData } from "@/lib/server/reporting";
import {
  checkRateLimit,
  sendRateLimitResponse,
  setRateLimitHeaders,
} from "@/lib/redis";
import OpenAI from "openai";

const logger = createLogger("ask-analyst-stream-api");

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

interface AskAnalystRequestBody {
  prompt: string;
  mode?: "simple" | "advanced";
  context?: Record<string, unknown>;
  conversationHistory?: ConversationMessage[];
}

export const config = {
  api: {
    bodyParser: true,
  },
};

const buildAnalystPrompt = (
  userPrompt: string,
  context: Record<string, unknown>,
  mode: "simple" | "advanced",
  conversationHistory?: ConversationMessage[]
): string => {
  const { recentMetrics, onboarding, publicData, externalContext } = context;

  let prompt = `You are an expert marketing analyst for FunnelLIFT AI. Your task is to provide clear, actionable insights and recommendations based on the user's question and the provided data.

User Question: "${userPrompt}"

--- CURRENT CONTEXT ---
`;

  if (onboarding && typeof onboarding === "object") {
    const ob = onboarding as Record<string, unknown>;
    prompt += `Organization Industry: ${ob.industry || "not specified"}\n`;
    prompt += `Organization Geography: ${ob.geography || "not specified"}\n`;
    const goals = ob.goals as string[] | undefined;
    prompt += `Organization Goals: ${goals?.join(", ") || "not specified"}\n`;
  }

  if (Array.isArray(recentMetrics) && recentMetrics.length > 0) {
    prompt += `Recent Marketing Performance (Last 7 days averaged):\n`;
    recentMetrics.forEach(
      (metric: { metric_type: string; avg_value: number }) => {
        prompt += `- ${metric.metric_type}: ${metric.avg_value}\n`;
      }
    );
  }

  if (Array.isArray(publicData) && publicData.length > 0) {
    prompt += `Relevant Public Data Points:\n`;
    publicData.forEach(
      (dataPoint: {
        name?: string;
        geo_code?: string;
        date?: string;
        value?: unknown;
      }) => {
        prompt += `- ${dataPoint.name} (${dataPoint.geo_code}, ${dataPoint.date}): ${dataPoint.value}\n`;
      }
    );
  }

  if (externalContext && typeof externalContext === "object") {
    const ext = externalContext as { events?: string[] };
    if (ext.events && ext.events.length > 0) {
      prompt += `External Events: ${ext.events.join(", ")}\n`;
    }
  }

  if (conversationHistory && conversationHistory.length > 0) {
    prompt += `\n--- CONVERSATION HISTORY ---\n`;
    conversationHistory.forEach(msg => {
      prompt += `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}\n`;
    });
    prompt += `--- END HISTORY ---\n\n`;
  }

  if (mode === "simple") {
    prompt += `
IMPORTANT: The user is a small business owner with limited marketing knowledge.
- Use plain English. Avoid jargon like "ROAS", "CPM", "attribution" unless you explain it simply.
- Be concise and encouraging.
- Focus on practical next steps.
`;
  } else {
    prompt += `
The user is a marketing professional. You can use industry standard terms and provide detailed analysis.
`;
  }

  prompt += `
Provide a helpful, conversational response. Be direct and actionable.
`;

  return prompt;
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Check rate limit before expensive auth/LLM operations
  const auth = getAuth(req);
  const userId = auth.userId ?? auth.orgId;
  if (userId) {
    const rateLimitResult = await checkRateLimit(
      userId,
      "api/ai/ask-analyst-stream"
    );
    setRateLimitHeaders(res, rateLimitResult);
    if (!rateLimitResult.allowed) {
      return sendRateLimitResponse(res, rateLimitResult);
    }
  }

  try {
    const { orgId } = await authenticateApiRequest(req);
    if (!orgId) {
      return res.status(401).json({ error: "Authentication failed" });
    }

    const {
      prompt: userPrompt,
      mode = "advanced",
      context: additionalContext,
      conversationHistory = [],
    } = req.body as AskAnalystRequestBody;

    if (!userPrompt) {
      return res.status(400).json({ error: "Missing user prompt" });
    }

    logger.info(`Ask Analyst Stream request for org ${orgId} (mode: ${mode})`);

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");

    // Helper to send SSE events
    const sendEvent = (event: string, data: unknown) => {
      try {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      } catch {
        // Client disconnected
      }
    };

    // Fetch context data
    const { rows: metricsRows } = await withPgClient(async client => {
      return client.query(
        `SELECT metric_type, AVG(metric_value) as avg_value
         FROM public.normalized_metrics_unified
         WHERE org_id = $1 AND date >= CURRENT_DATE - INTERVAL '7 days'
         GROUP BY metric_type
         LIMIT 20`,
        [orgId]
      );
    });

    const onboardingAnswers = await loadLatestOnboardingAnswers(orgId);
    const geoLabel =
      typeof onboardingAnswers?.geography === "string"
        ? onboardingAnswers.geography
        : (onboardingAnswers?.geography as { label?: string })?.label;

    const dateRange = {
      startDate: new Date(new Date().setDate(new Date().getDate() - 30))
        .toISOString()
        .split("T")[0],
      endDate: new Date().toISOString().split("T")[0],
    };
    const publicData = geoLabel
      ? await fetchPublicData(orgId, geoLabel, dateRange)
      : [];
    const externalContext = await buildExternalContextPack({
      orgId,
      weekEnd: new Date().toISOString().split("T")[0],
      brandTerms: [],
      categoryTerms: [],
      ...(geoLabel ? { geo: geoLabel } : {}),
    });

    const context = {
      recentMetrics: metricsRows,
      onboarding: onboardingAnswers,
      publicData,
      externalContext: toLLMExternalContext(externalContext),
      ...additionalContext,
    };

    // Build prompt
    const llmPrompt = buildAnalystPrompt(
      userPrompt,
      context,
      mode,
      conversationHistory
    );

    // Send start event
    sendEvent("start", { timestamp: new Date().toISOString() });

    // Stream from OpenAI
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const stream = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content:
            "You are an expert marketing analyst. Provide clear, concise, actionable explanations and recommendations.",
        },
        { role: "user", content: llmPrompt },
      ],
      temperature: 0.5,
      max_tokens: 1500,
      stream: true,
    });

    let fullContent = "";

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullContent += content;
        sendEvent("chunk", { content });
      }
    }

    // Send completion event
    sendEvent("done", {
      timestamp: new Date().toISOString(),
      fullContent,
    });

    res.end();
  } catch (error) {
    logger.error(
      "Error in Ask Analyst Stream API:",
      error instanceof Error ? error : undefined
    );

    // If headers already sent, send error event
    if (res.headersSent) {
      try {
        res.write(
          `event: error\ndata: ${JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" })}\n\n`
        );
        res.end();
      } catch {
        // Client disconnected
      }
    } else {
      const message =
        error instanceof Error ? error.message : "An unexpected error occurred";
      res.status(500).json({ error: message });
    }
  }
}
