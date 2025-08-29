import { NextApiRequest, NextApiResponse } from "next";
import * as Papa from "papaparse";
import OpenAI from "openai";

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

// Metric definitions
const METRIC_DEFINITIONS = {
  Spend: "Total advertising spend",
  Impressions: "Number of times ads were shown",
  Clicks: "Number of clicks on ads",
  Leads: "Number of leads generated",
  Conversions: "Number of conversions/sales",
  CTR: "Click-Through Rate (Clicks ÷ Impressions)",
  CVR: "Conversion Rate (Conversions ÷ Clicks)",
  CPL: "Cost Per Lead (Spend ÷ Leads)",
  CPA: "Cost Per Acquisition (Spend ÷ Conversions)",
  CPC: "Cost Per Click (Spend ÷ Clicks)",
  CPM: "Cost Per Mille/Thousand Impressions",
};

function calculateKPIs(
  dataCur: any[],
  dataPrev: any[]
): [Record<string, number>, Record<string, number>] {
  const sumMetrics = (data: any[]) => {
    return data.reduce(
      (acc, row) => {
        acc.Spend = (acc.Spend || 0) + (parseFloat(row.Spend) || 0);
        acc.Impressions =
          (acc.Impressions || 0) + (parseFloat(row.Impressions) || 0);
        acc.Clicks = (acc.Clicks || 0) + (parseFloat(row.Clicks) || 0);
        acc.Leads = (acc.Leads || 0) + (parseFloat(row.Leads) || 0);
        acc.Conversions =
          (acc.Conversions || 0) + (parseFloat(row.Conversions) || 0);
        return acc;
      },
      {} as Record<string, number>
    );
  };

  const kCur = sumMetrics(dataCur);
  const kPrev = sumMetrics(dataPrev);

  // Calculate derived metrics
  const safeRatio = (num: number, den: number) => (den > 0 ? num / den : 0);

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

async function generateAIInsights(
  kCur: Record<string, number>,
  kPrev: Record<string, number>,
  clientName: string
) {
  // Check if OpenAI API key is available
  if (!process.env.OPENAI_API_KEY) {
    console.warn(
      "[AI Generation] No OpenAI API key found in environment variables"
    );
    return generateFallbackInsights(
      kCur,
      kPrev,
      clientName,
      "No OpenAI API key configured"
    );
  }

  console.log(
    "[AI Generation] Starting AI insights generation for:",
    clientName
  );
  console.log(
    "[AI Generation] OpenAI API key present:",
    !!process.env.OPENAI_API_KEY
  );
  console.log(
    "[AI Generation] API key starts with sk-:",
    process.env.OPENAI_API_KEY?.startsWith("sk-")
  );
  console.log(
    "[AI Generation] API key length:",
    process.env.OPENAI_API_KEY?.length
  );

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

    console.log(
      "[AI Generation] Sending request to OpenAI with model: gpt-4o-mini"
    );
    console.log("[AI Generation] Prompt length:", prompt.length);

    // Create completion with timeout wrapper
    const completion = (await Promise.race([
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
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("OpenAI request timeout after 30 seconds")),
          30000
        )
      ),
    ])) as any;

    console.log("[AI Generation] OpenAI response received");
    console.log("[AI Generation] Usage:", completion.usage);

    const aiResponse = completion.choices[0].message.content || "";
    console.log("[AI Generation] Raw AI response:", aiResponse);

    if (!aiResponse.trim()) {
      console.warn("[AI Generation] Empty response from OpenAI");
      return generateFallbackInsights(
        kCur,
        kPrev,
        clientName,
        "Empty AI response"
      );
    }

    // Parse AI response into structured format
    const lines = aiResponse.split("\n").filter(line => line.trim());
    console.log("[AI Generation] Parsed lines:", lines);

    // Clean up lines and extract insights/recommendations
    const cleanLines = lines
      .map(line => line.replace(/^[-•*]\s*/, "").trim())
      .filter(line => line);

    if (cleanLines.length < 3) {
      console.warn(
        "[AI Generation] Insufficient content in AI response, using fallback"
      );
      return generateFallbackInsights(
        kCur,
        kPrev,
        clientName,
        "Insufficient AI content"
      );
    }

    const insights = cleanLines.slice(0, 3);
    const recommendations =
      cleanLines.slice(3, 5).length >= 2
        ? cleanLines.slice(3, 5)
        : cleanLines.slice(-2);

    console.log("[AI Generation] Extracted insights:", insights);
    console.log("[AI Generation] Extracted recommendations:", recommendations);

    return {
      executive_summary: insights[0] || "Performance analysis complete",
      insights,
      recommendations:
        recommendations.length >= 2
          ? recommendations
          : [...recommendations, "Continue monitoring performance trends"],
    };
  } catch (error) {
    console.error("[AI Generation] Error occurred:", {
      message: error.message,
      name: error.name,
      status: error.status,
      type: error.type,
      stack: error.stack?.substring(0, 500),
    });

    // Specific error handling
    let errorReason = "Unknown error";
    if (error.message?.includes("API key")) {
      errorReason = "Invalid API key";
    } else if (
      error.message?.includes("timeout") ||
      error.code === "ETIMEDOUT"
    ) {
      errorReason = "Request timeout";
    } else if (error.message?.includes("rate limit") || error.status === 429) {
      errorReason = "Rate limit exceeded";
    } else if (error.message?.includes("quota") || error.status === 402) {
      errorReason = "API quota exceeded";
    } else if (error.status >= 500) {
      errorReason = "OpenAI server error";
    } else if (error.status >= 400) {
      errorReason = "API request error";
    }

    return generateFallbackInsights(kCur, kPrev, clientName, errorReason);
  }
}

// Generate professional fallback insights when AI fails
function generateFallbackInsights(
  kCur: Record<string, number>,
  kPrev: Record<string, number>,
  clientName: string,
  reason: string
) {
  console.log(
    `[Fallback] Generating fallback insights for ${clientName}. Reason: ${reason}`
  );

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

  // Check API key
  const apiKey = req.headers["x-api-key"] as string;
  if (!apiKey || !VALID_API_KEYS.includes(apiKey)) {
    return res.status(401).json({ error: "Invalid or missing API key" });
  }

  try {
    const { csvData, clientName, email } = req.body;

    if (!csvData || !Array.isArray(csvData)) {
      return res.status(400).json({ error: "Invalid CSV data format" });
    }

    if (csvData.length === 0) {
      return res.status(400).json({ error: "No data rows found in CSV" });
    }

    // Filter and sort data
    const validData = csvData.filter(
      row =>
        row.Date &&
        row.Spend !== undefined &&
        row.Spend !== null &&
        row.Spend !== ""
    );

    if (validData.length === 0) {
      return res.status(400).json({
        error:
          "No valid data rows found. Ensure CSV has Date and Spend columns.",
      });
    }

    const sortedData = validData.sort(
      (a, b) => new Date(a.Date).getTime() - new Date(b.Date).getTime()
    );

    // Get date ranges
    const latestDate = new Date(sortedData[sortedData.length - 1].Date);
    const weekAgo = new Date(latestDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twoWeeksAgo = new Date(
      latestDate.getTime() - 14 * 24 * 60 * 60 * 1000
    );

    const currentWeek = sortedData.filter(row => new Date(row.Date) > weekAgo);
    const previousWeek = sortedData.filter(row => {
      const date = new Date(row.Date);
      return date <= weekAgo && date > twoWeeksAgo;
    });

    if (currentWeek.length === 0) {
      return res.status(400).json({
        error: "Insufficient data for current week analysis",
      });
    }

    // Calculate KPIs
    const [kCur, kPrev] = calculateKPIs(
      currentWeek,
      previousWeek.length > 0 ? previousWeek : currentWeek
    );

    // Build metrics
    const metrics = [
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
    ];
    const metricsData: any = {};

    metrics.forEach(metric => {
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

    // Generate AI insights
    console.log("[Report Generation] Starting AI insights generation");
    const aiInsights = await generateAIInsights(
      kCur,
      kPrev,
      clientName || "Client"
    );
    console.log("[Report Generation] AI insights generated successfully:", {
      hasExecutiveSummary: !!aiInsights.executive_summary,
      insightsCount: aiInsights.insights?.length || 0,
      recommendationsCount: aiInsights.recommendations?.length || 0,
    });

    // Build report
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

    return res.status(200).json({
      success: true,
      report,
      message: "Report generated successfully",
    });
  } catch (error) {
    console.error("[Report Generation] Fatal error occurred:", {
      message: error.message,
      name: error.name,
      stack: error.stack?.substring(0, 1000),
      timestamp: new Date().toISOString(),
      clientName: req.body?.clientName,
      dataRows: req.body?.csvData?.length,
    });

    return res.status(500).json({
      error: "Failed to generate report",
      details:
        process.env.NODE_ENV === "development"
          ? error.message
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
