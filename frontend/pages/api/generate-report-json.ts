import { NextApiRequest, NextApiResponse } from "next";
import OpenAI from "openai";
import { createLogger } from "../../lib/logger";
import type { Logger } from "../../lib/logger";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

/**
 * JSON-based report generation endpoint for the simplified frontend
 *
 * REASONING:
 * The simplified frontend sends JSON data directly, not file uploads
 * This endpoint accepts the CSV data as parsed JSON
 */

// Valid API keys for testing
const VALID_API_KEYS = [
  "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH", // Test key for production testing
  "demo_key_123", // Demo key for testing
];

type MetricKey =
  | "Spend"
  | "Impressions"
  | "Clicks"
  | "Leads"
  | "Conversions"
  | "CPL"
  | "CPA"
  | "CPC"
  | "CPM"
  | "CTR"
  | "CVR";

type MetricTrend = "up" | "down" | "flat";

interface CsvRow {
  Date?: string;
  Spend?: string | number | null;
  Impressions?: string | number | null;
  Clicks?: string | number | null;
  Leads?: string | number | null;
  Conversions?: string | number | null;
  [key: string]: string | number | null | undefined;
}

type MetricTotals = Record<MetricKey, number>;

interface MetricSummary {
  current: string;
  previous: string;
  change_percent: number;
  trend: MetricTrend;
}

type MetricsMap = Record<MetricKey, MetricSummary>;

interface AIInsightsPayload {
  executive_summary: string;
  insights: string[];
  recommendations: string[];
}

interface ReportRequestBody {
  csvData?: CsvRow[];
  clientName?: string;
  email?: string;
}

const toNumber = (value: string | number | null | undefined): number => {
  if (value === null || value === undefined || value === "") return 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const createEmptyTotals = (): MetricTotals => ({
  Spend: 0,
  Impressions: 0,
  Clicks: 0,
  Leads: 0,
  Conversions: 0,
  CPL: 0,
  CPA: 0,
  CPC: 0,
  CPM: 0,
  CTR: 0,
  CVR: 0,
});

const safeRatio = (numerator: number, denominator: number): number =>
  denominator > 0 ? numerator / denominator : 0;

function calculateKPIs(
  dataCur: CsvRow[],
  dataPrev: CsvRow[]
): [MetricTotals, MetricTotals] {
  const sumMetrics = (data: CsvRow[]) => {
    return data.reduce<MetricTotals>((acc, row) => {
      acc.Spend += toNumber(row.Spend);
      acc.Impressions += toNumber(row.Impressions);
      acc.Clicks += toNumber(row.Clicks);
      acc.Leads += toNumber(row.Leads);
      acc.Conversions += toNumber(row.Conversions);
      return acc;
    }, createEmptyTotals());
  };

  const kCur = sumMetrics(dataCur);
  const kPrev = sumMetrics(dataPrev);

  // Calculate derived metrics
  for (const k of [kCur, kPrev]) {
    k.CTR = safeRatio(k.Clicks, k.Impressions);
    k.CVR = safeRatio(k.Conversions, k.Clicks);
    k.CPL = safeRatio(k.Spend, k.Leads);
    k.CPA = safeRatio(k.Spend, k.Conversions);
    k.CPC = safeRatio(k.Spend, k.Clicks);
    k.CPM = k.Impressions > 0 ? safeRatio(k.Spend, k.Impressions / 1000) : 0;
  }

  return [kCur, kPrev];
}

const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> => {
  let timeoutHandle: NodeJS.Timeout | null = null;
  try {
    return await Promise.race<T>([
      promise,
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(
          () => reject(new Error(timeoutMessage)),
          timeoutMs
        );
      }),
    ]);
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
};

async function generateAIInsights(
  kCur: MetricTotals,
  kPrev: MetricTotals,
  clientName: string,
  logger: Logger
): Promise<AIInsightsPayload> {
  // Check if OpenAI API key is available
  if (!process.env.OPENAI_API_KEY) {
    logger.warn("No OpenAI API key found in environment variables");
    return generateFallbackInsights(
      kCur,
      kPrev,
      clientName,
      "No OpenAI API key configured",
      logger
    );
  }

  logger.info("Starting AI insights generation", {
    context: {
      clientName,
      apiKeyPresent: Boolean(process.env.OPENAI_API_KEY),
      apiKeyPrefix: process.env.OPENAI_API_KEY?.slice(0, 3),
    },
  });

  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const spendDelta =
      kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
    const leadDelta =
      kPrev.Leads > 0 ? ((kCur.Leads - kPrev.Leads) / kPrev.Leads) * 100 : 0;
    const cplDelta =
      kPrev.CPL > 0 ? ((kCur.CPL - kPrev.CPL) / kPrev.CPL) * 100 : 0;
    const ctrDelta =
      kPrev.CTR > 0 ? ((kCur.CTR - kPrev.CTR) / kPrev.CTR) * 100 : 0;
    const cvrDelta =
      kPrev.CVR > 0 ? ((kCur.CVR - kPrev.CVR) / kPrev.CVR) * 100 : 0;

    const prompt = `
Analyze ${clientName} marketing performance (This Week vs Prior Week).

METRICS:
Spend: $${kCur.Spend.toFixed(0)} (${spendDelta >= 0 ? "+" : ""}${spendDelta.toFixed(1)}%)
Leads: ${kCur.Leads.toFixed(0)} (${leadDelta >= 0 ? "+" : ""}${leadDelta.toFixed(1)}%)
CPL: $${kCur.CPL.toFixed(2)} (${cplDelta >= 0 ? "+" : ""}${cplDelta.toFixed(1)}% change)
CTR: ${(kCur.CTR * 100).toFixed(2)}% (${ctrDelta >= 0 ? "+" : ""}${ctrDelta.toFixed(1)}% change)
CVR: ${(kCur.CVR * 100).toFixed(2)}% (${cvrDelta >= 0 ? "+" : ""}${cvrDelta.toFixed(1)}% change)

Return exactly 3 key insights and 2 actionable recommendations. Format as simple bullet points without markdown formatting.`;

    logger.info("Sending request to OpenAI", {
      context: { model: "gpt-4o-mini", promptLength: prompt.length },
    });

    // Create completion with timeout wrapper
    const completion = await withTimeout(
      openai.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are a marketing analyst. Provide exactly 3 insights followed by 2 recommendations. Be concise and actionable. Do not use markdown formatting or headers.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
      30_000,
      "OpenAI request timeout after 30 seconds"
    );

    logger.info("OpenAI response received", {
      context: {
        usage: completion.usage,
      },
    });

    const aiResponse = completion.choices[0].message.content || "";
    logger.debug("Raw AI response received", {
      context: { responsePreview: aiResponse.slice(0, 500) },
    });

    if (!aiResponse.trim()) {
      logger.warn("Empty response from OpenAI");
      return generateFallbackInsights(
        kCur,
        kPrev,
        clientName,
        "Empty AI response",
        logger
      );
    }

    // Parse AI response into structured format
    const lines = aiResponse.split("\n").filter(line => line.trim());
    logger.debug("Parsed AI response lines", {
      context: { count: lines.length },
    });

    // Clean up lines and extract insights/recommendations
    const cleanLines = lines
      .map(line => line.replace(/^[-•*]\s*/, "").trim())
      .filter(line => line);

    if (cleanLines.length < 3) {
      logger.warn("Insufficient content in AI response, using fallback");
      return generateFallbackInsights(
        kCur,
        kPrev,
        clientName,
        "Insufficient AI content",
        logger
      );
    }

    const insights = cleanLines.slice(0, 3);
    const recommendations =
      cleanLines.slice(3, 5).length >= 2
        ? cleanLines.slice(3, 5)
        : cleanLines.slice(-2);

    logger.info("Extracted AI insights", {
      context: {
        insightsCount: insights.length,
        recommendationsCount: recommendations.length,
      },
    });

    return {
      executive_summary: insights[0] || "Performance analysis complete",
      insights,
      recommendations:
        recommendations.length >= 2
          ? recommendations
          : [...recommendations, "Continue monitoring performance trends"],
    };
  } catch (error) {
    const err = error as Error & {
      status?: number;
      code?: string;
      type?: string;
    };
    logger.error("OpenAI insights generation failed", err, {
      context: {
        status: err.status,
        code: err.code,
        type: err.type,
      },
    });

    // Specific error handling
    let errorReason = "Unknown error";
    if (err.message?.includes("API key")) {
      errorReason = "Invalid API key";
    } else if (err.message?.includes("timeout") || err.code === "ETIMEDOUT") {
      errorReason = "Request timeout";
    } else if (err.message?.includes("rate limit") || err.status === 429) {
      errorReason = "Rate limit exceeded";
    } else if (err.message?.includes("quota") || err.status === 402) {
      errorReason = "API quota exceeded";
    } else if (err.status && err.status >= 500) {
      errorReason = "OpenAI server error";
    } else if (err.status && err.status >= 400) {
      errorReason = "API request error";
    }

    return generateFallbackInsights(
      kCur,
      kPrev,
      clientName,
      errorReason,
      logger
    );
  }
}

// Generate professional fallback insights when AI fails
function generateFallbackInsights(
  kCur: MetricTotals,
  kPrev: MetricTotals,
  clientName: string,
  reason: string,
  logger: Logger
): AIInsightsPayload {
  logger.info("Generating fallback insights", {
    context: { clientName, reason },
  });

  const spendDelta =
    kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
  const leadDelta =
    kPrev.Leads > 0 ? ((kCur.Leads - kPrev.Leads) / kPrev.Leads) * 100 : 0;
  const cplDelta =
    kPrev.CPL > 0 ? ((kCur.CPL - kPrev.CPL) / kPrev.CPL) * 100 : 0;
  const ctrDelta =
    kPrev.CTR > 0 ? ((kCur.CTR - kPrev.CTR) / kPrev.CTR) * 100 : 0;
  const cvrDelta =
    kPrev.CVR > 0 ? ((kCur.CVR - kPrev.CVR) / kPrev.CVR) * 100 : 0;

  // Build professional insights based on actual data
  const insights = [];
  const recommendations = [];

  // Spend analysis
  if (spendDelta > 10) {
    insights.push(
      `Advertising spend increased by ${spendDelta.toFixed(1)}% this week, indicating expanded campaign reach`
    );
  } else if (spendDelta < -10) {
    insights.push(
      `Advertising spend decreased by ${Math.abs(spendDelta).toFixed(1)}% this week, suggesting budget optimization or campaign scaling back`
    );
  } else {
    insights.push(
      `Advertising spend remained stable with a ${spendDelta >= 0 ? "+" : ""}${spendDelta.toFixed(1)}% change, showing consistent budget allocation`
    );
  }

  // Lead generation analysis
  if (leadDelta > 5) {
    insights.push(
      `Lead generation improved by ${leadDelta.toFixed(1)}% compared to last week, demonstrating effective campaign performance`
    );
  } else if (leadDelta < -5) {
    insights.push(
      `Lead volume declined by ${Math.abs(leadDelta).toFixed(1)}% this week, requiring attention to campaign optimization`
    );
  } else {
    insights.push(
      `Lead generation remained consistent with a ${leadDelta >= 0 ? "+" : ""}${leadDelta.toFixed(1)}% change week-over-week`
    );
  }

  // Cost efficiency analysis
  if (cplDelta > 10) {
    insights.push(
      `Cost per lead increased by ${cplDelta.toFixed(1)}%, suggesting a need for campaign optimization to improve efficiency`
    );
  } else if (cplDelta < -10) {
    insights.push(
      `Cost per lead improved by ${Math.abs(cplDelta).toFixed(1)}%, indicating more efficient lead generation this week`
    );
  } else {
    insights.push(
      `Cost efficiency metrics show stable performance with CPL changing by ${cplDelta >= 0 ? "+" : ""}${cplDelta.toFixed(1)}%`
    );
  }

  // Generate actionable recommendations
  if (cplDelta > 15) {
    recommendations.push(
      "Focus on optimizing underperforming campaigns to reduce cost per lead and improve ROI"
    );
  } else if (leadDelta < -10) {
    recommendations.push(
      "Increase budget allocation to high-performing campaigns to boost lead generation volume"
    );
  } else {
    recommendations.push(
      "Continue monitoring current campaign performance and maintain successful strategies"
    );
  }

  if (ctrDelta < -5 || cvrDelta < -5) {
    recommendations.push(
      "Review ad creative and landing pages to improve conversion rates and click-through performance"
    );
  } else if (spendDelta > 20 && leadDelta < spendDelta / 2) {
    recommendations.push(
      "Evaluate campaign targeting and bid strategies to ensure spend increases align with lead generation"
    );
  } else {
    recommendations.push(
      "Scale successful campaigns gradually while testing new audience segments for growth opportunities"
    );
  }

  // Generate executive summary
  const summaryParts = [];
  if (Math.abs(spendDelta) > 15) {
    summaryParts.push(
      `spend ${spendDelta > 0 ? "increased" : "decreased"} significantly`
    );
  }
  if (Math.abs(leadDelta) > 10) {
    summaryParts.push(
      `lead generation ${leadDelta > 0 ? "improved" : "declined"}`
    );
  }
  if (Math.abs(cplDelta) > 15) {
    summaryParts.push(
      `cost efficiency ${cplDelta > 0 ? "decreased" : "improved"}`
    );
  }

  let executiveSummary;
  if (summaryParts.length > 0) {
    executiveSummary = `This week's performance shows ${summaryParts.join(", ")}, requiring strategic attention to optimize campaign effectiveness`;
  } else {
    executiveSummary =
      "Campaign performance remained stable this week with consistent metrics across key performance indicators";
  }

  return {
    executive_summary: executiveSummary,
    insights: insights.slice(0, 3), // Ensure exactly 3 insights
    recommendations: recommendations.slice(0, 2), // Ensure exactly 2 recommendations
  };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const correlationHeader = req.headers["x-correlation-id"];
  const correlationId = Array.isArray(correlationHeader)
    ? correlationHeader[0]
    : correlationHeader;
  const logger = createLogger(correlationId);
  logger.setContext("route", "pages/api/generate-report-json");
  logger.setContext("method", req.method);

  const apiKey = req.headers["x-api-key"] as string;
  if (!apiKey || !VALID_API_KEYS.includes(apiKey)) {
    logger.warn("Invalid or missing API key", {
      context: { hasApiKey: Boolean(apiKey) },
    });
    return res.status(401).json({ error: "Invalid or missing API key" });
  }

  try {
    const body = req.body as ReportRequestBody;
    const authContext = await authenticateApiRequest(req, [
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "report", "write", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
    logger.setContext("userId", authContext.userId);
    logger.setContext("orgId", authContext.orgId);
    logger.setContext("role", authContext.role ?? "unknown");

    validateOrgScopedRequest(body as Record<string, unknown>, authContext);

    const { csvData, clientName } = body;

    if (!csvData || !Array.isArray(csvData)) {
      logger.warn("Invalid CSV data format received", {
        context: { type: typeof csvData },
      });
      return res.status(400).json({ error: "Invalid CSV data format" });
    }

    if (csvData.length === 0) {
      logger.warn("CSV data array was empty");
      return res.status(400).json({ error: "No data rows found in CSV" });
    }

    const validData = (csvData as CsvRow[]).filter(
      row =>
        row.Date &&
        row.Spend !== undefined &&
        row.Spend !== null &&
        row.Spend !== ""
    );

    if (validData.length === 0) {
      logger.warn("No valid data rows contained Date and Spend");
      return res.status(400).json({
        error:
          "No valid data rows found. Ensure CSV has Date and Spend columns.",
      });
    }

    const sortedData = [...validData].sort(
      (a, b) =>
        new Date(a.Date as string).getTime() -
        new Date(b.Date as string).getTime()
    );

    const latestDate = new Date(
      sortedData[sortedData.length - 1].Date as string
    );
    const weekAgo = new Date(latestDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twoWeeksAgo = new Date(
      latestDate.getTime() - 14 * 24 * 60 * 60 * 1000
    );

    const currentWeek = sortedData.filter(
      row => new Date(row.Date as string) > weekAgo
    );
    const previousWeek = sortedData.filter(row => {
      const date = new Date(row.Date as string);
      return date <= weekAgo && date > twoWeeksAgo;
    });

    if (currentWeek.length === 0) {
      logger.warn("No rows available for current week analysis");
      return res.status(400).json({
        error: "Insufficient data for current week analysis",
      });
    }

    const [kCur, kPrev] = calculateKPIs(
      currentWeek,
      previousWeek.length > 0 ? previousWeek : currentWeek
    );

    const metricsToReport: MetricKey[] = [
      "Spend",
      "Impressions",
      "Clicks",
      "Leads",
      "Conversions",
      "CPL",
      "CPC",
      "CPM",
      "CTR",
      "CVR",
      "CPA",
    ];

    const metricsData = {} as MetricsMap;

    metricsToReport.forEach(metric => {
      const current = kCur[metric] || 0;
      const previous = kPrev[metric] || 0;
      const change = previous > 0 ? ((current - previous) / previous) * 100 : 0;

      metricsData[metric] = {
        current: formatMetricValue(metric, current),
        previous: formatMetricValue(metric, previous),
        change_percent: change,
        trend: change > 5 ? "up" : change < -5 ? "down" : "flat",
      };
    });

    logger.info("Generating AI insights for JSON report", {
      context: {
        clientName: clientName ?? "Client",
        currentWeekRows: currentWeek.length,
        previousWeekRows: previousWeek.length,
      },
    });

    const aiInsights = await generateAIInsights(
      kCur,
      kPrev,
      clientName || "Client",
      logger
    );

    logger.info("AI insights generated successfully", {
      context: {
        hasExecutiveSummary: Boolean(aiInsights.executive_summary),
        insightsCount: aiInsights.insights.length,
        recommendationsCount: aiInsights.recommendations.length,
      },
    });

    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const report = {
      client_name: clientName || "Client",
      period: "This Week vs Last Week",
      generated_at: new Date().toISOString(),
      report_id: reportId,
      metrics: metricsData,
      executive_summary: aiInsights.executive_summary,
      insights: aiInsights.insights,
      recommendations: aiInsights.recommendations,
      data: {
        current_week: currentWeek,
        previous_week: previousWeek,
      },
    };

    logger.info("Report generated successfully", {
      context: { reportId, clientName: report.client_name },
    });

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.generate",
      resource: "report",
      refId: reportId,
      meta: {
        format: "json_api",
        cached: false,
        rows: csvData.length,
        clientName: report.client_name,
      },
    });

    return res.status(200).json({
      success: true,
      report,
      message: "Report generated successfully",
    });
  } catch (error) {
    const err = error as Error;
    logger.error("Report generation failed", err, {
      context: {
        timestamp: new Date().toISOString(),
        clientName: req.body?.clientName,
        dataRows: Array.isArray(req.body?.csvData)
          ? req.body.csvData.length
          : undefined,
      },
    });

    return res.status(500).json({
      error: "Failed to generate report",
      details:
        process.env.NODE_ENV === "development"
          ? err.message
          : "Internal server error",
      timestamp: new Date().toISOString(),
    });
  }
}

function formatMetricValue(metric: string, value: number): string {
  if (["Spend", "CPL", "CPA", "CPC", "CPM"].includes(metric)) {
    return `$${value.toFixed(2)}`;
  }
  if (["CTR", "CVR"].includes(metric)) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (["Impressions", "Clicks", "Leads", "Conversions"].includes(metric)) {
    return Math.round(value).toString();
  }
  return value.toFixed(2);
}
