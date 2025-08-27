import { NextApiRequest, NextApiResponse } from 'next';
import Papa from 'papaparse';
import OpenAI from 'openai';

/**
 * JSON-based report generation endpoint for the simplified frontend
 * 
 * REASONING:
 * The simplified frontend sends JSON data directly, not file uploads
 * This endpoint accepts the CSV data as parsed JSON
 */

// Valid API keys for testing
const VALID_API_KEYS = [
  'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH', // Test key for production testing
  'demo_key_123', // Demo key for testing
];

// Metric definitions
const METRIC_DEFINITIONS = {
  "Spend": "Total advertising spend",
  "Impressions": "Number of times ads were shown", 
  "Clicks": "Number of clicks on ads",
  "Leads": "Number of leads generated",
  "Conversions": "Number of conversions/sales",
  "CTR": "Click-Through Rate (Clicks ÷ Impressions)",
  "CVR": "Conversion Rate (Conversions ÷ Clicks)",
  "CPL": "Cost Per Lead (Spend ÷ Leads)",
  "CPA": "Cost Per Acquisition (Spend ÷ Conversions)",
  "CPC": "Cost Per Click (Spend ÷ Clicks)",
  "CPM": "Cost Per Mille/Thousand Impressions"
};

function calculateKPIs(dataCur: any[], dataPrev: any[]): [Record<string, number>, Record<string, number>] {
  const sumMetrics = (data: any[]) => {
    return data.reduce((acc, row) => {
      acc.Spend = (acc.Spend || 0) + (parseFloat(row.Spend) || 0);
      acc.Impressions = (acc.Impressions || 0) + (parseFloat(row.Impressions) || 0);
      acc.Clicks = (acc.Clicks || 0) + (parseFloat(row.Clicks) || 0);
      acc.Leads = (acc.Leads || 0) + (parseFloat(row.Leads) || 0);
      acc.Conversions = (acc.Conversions || 0) + (parseFloat(row.Conversions) || 0);
      return acc;
    }, {} as Record<string, number>);
  };

  const kCur = sumMetrics(dataCur);
  const kPrev = sumMetrics(dataPrev);

  // Calculate derived metrics
  const safeRatio = (num: number, den: number) => den > 0 ? num / den : 0;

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

async function generateAIInsights(kCur: Record<string, number>, kPrev: Record<string, number>, clientName: string) {
  if (!process.env.OPENAI_API_KEY) {
    return {
      executive_summary: "AI insights require OpenAI API key configuration.",
      recommendations: [],
      insights: [
        "Spend increased this period",
        "Performance metrics show positive trends",
        "Consider scaling successful campaigns"
      ]
    };
  }

  try {
    const openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });

    const spendDelta = kPrev.Spend > 0 ? ((kCur.Spend - kPrev.Spend) / kPrev.Spend) * 100 : 0;
    const leadDelta = kPrev.Leads > 0 ? ((kCur.Leads - kPrev.Leads) / kPrev.Leads) * 100 : 0;

    const prompt = `
Analyze ${clientName} marketing performance (This Week vs Prior Week).

METRICS:
Spend: $${kCur.Spend.toFixed(0)} (${spendDelta >= 0 ? '+' : ''}${spendDelta.toFixed(1)}%)
Leads: ${kCur.Leads.toFixed(0)} (${leadDelta >= 0 ? '+' : ''}${leadDelta.toFixed(1)}%)
CPL: $${kCur.CPL.toFixed(2)} (was $${kPrev.CPL.toFixed(2)})
CTR: ${(kCur.CTR * 100).toFixed(2)}% (was ${(kPrev.CTR * 100).toFixed(2)}%)
CVR: ${(kCur.CVR * 100).toFixed(2)}% (was ${(kPrev.CVR * 100).toFixed(2)}%)

Provide 3 key insights and 2 recommendations in a concise format.`;

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: "You are a marketing analyst. Be concise and actionable." },
        { role: "user", content: prompt }
      ],
      temperature: 0.3,
      max_tokens: 500
    });

    const aiResponse = completion.choices[0].message.content || '';
    
    // Parse AI response into structured format
    const lines = aiResponse.split('\n').filter(line => line.trim());
    const insights = lines.slice(0, 3).map(line => line.replace(/^[-•*]\s*/, ''));
    const recommendations = lines.slice(3, 5).map(line => line.replace(/^[-•*]\s*/, ''));

    return {
      executive_summary: insights[0] || "Performance analysis complete",
      insights,
      recommendations
    };

  } catch (error) {
    console.error('AI generation error:', error);
    return {
      executive_summary: "Performance metrics analyzed",
      insights: [
        `Spend changed by ${((kCur.Spend - kPrev.Spend) / kPrev.Spend * 100).toFixed(1)}%`,
        `Lead volume ${kCur.Leads > kPrev.Leads ? 'increased' : 'decreased'} this period`,
        `Cost efficiency metrics require attention`
      ],
      recommendations: [
        "Review campaign performance",
        "Optimize based on data trends"
      ]
    };
  }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Check API key
  const apiKey = req.headers['x-api-key'] as string;
  if (!apiKey || !VALID_API_KEYS.includes(apiKey)) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }

  try {
    const { csvData, clientName, email } = req.body;

    if (!csvData || !Array.isArray(csvData)) {
      return res.status(400).json({ error: 'Invalid CSV data format' });
    }

    if (csvData.length === 0) {
      return res.status(400).json({ error: 'No data rows found in CSV' });
    }

    // Filter and sort data
    const validData = csvData.filter(row => 
      row.Date && 
      (row.Spend !== undefined && row.Spend !== null && row.Spend !== '')
    );

    if (validData.length === 0) {
      return res.status(400).json({ 
        error: 'No valid data rows found. Ensure CSV has Date and Spend columns.' 
      });
    }

    const sortedData = validData.sort((a, b) => 
      new Date(a.Date).getTime() - new Date(b.Date).getTime()
    );

    // Get date ranges
    const latestDate = new Date(sortedData[sortedData.length - 1].Date);
    const weekAgo = new Date(latestDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const twoWeeksAgo = new Date(latestDate.getTime() - 14 * 24 * 60 * 60 * 1000);

    const currentWeek = sortedData.filter(row => new Date(row.Date) > weekAgo);
    const previousWeek = sortedData.filter(row => {
      const date = new Date(row.Date);
      return date <= weekAgo && date > twoWeeksAgo;
    });

    if (currentWeek.length === 0) {
      return res.status(400).json({ 
        error: 'Insufficient data for current week analysis' 
      });
    }

    // Calculate KPIs
    const [kCur, kPrev] = calculateKPIs(
      currentWeek, 
      previousWeek.length > 0 ? previousWeek : currentWeek
    );

    // Build metrics
    const metrics = ["Spend", "Impressions", "Clicks", "Leads", "Conversions", "CPL", "CPC", "CPM", "CTR", "CVR"];
    const metricsData: any = {};
    
    metrics.forEach(metric => {
      const current = kCur[metric] || 0;
      const previous = kPrev[metric] || 0;
      const change = previous > 0 ? ((current - previous) / previous) * 100 : 0;
      
      metricsData[metric] = {
        current: formatMetricValue(metric, current),
        previous: formatMetricValue(metric, previous),
        change_percent: change,
        trend: change > 5 ? 'up' : change < -5 ? 'down' : 'flat'
      };
    });

    // Generate AI insights
    const aiInsights = await generateAIInsights(kCur, kPrev, clientName || 'Client');

    // Build report
    const reportId = `rpt_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
    const report = {
      client_name: clientName || 'Client',
      period: 'This Week vs Last Week',
      generated_at: new Date().toISOString(),
      report_id: reportId,
      metrics: metricsData,
      executive_summary: aiInsights.executive_summary,
      insights: aiInsights.insights,
      recommendations: aiInsights.recommendations,
      data: {
        current_week: currentWeek,
        previous_week: previousWeek
      }
    };

    return res.status(200).json({
      success: true,
      report,
      message: 'Report generated successfully'
    });

  } catch (error) {
    console.error('Report generation error:', error);
    return res.status(500).json({
      error: 'Failed to generate report',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}

function formatMetricValue(metric: string, value: number): string {
  if (['Spend', 'CPL', 'CPA', 'CPC', 'CPM'].includes(metric)) {
    return `$${value.toFixed(2)}`;
  }
  if (['CTR', 'CVR'].includes(metric)) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (['Impressions', 'Clicks', 'Leads', 'Conversions'].includes(metric)) {
    return Math.round(value).toString();
  }
  return value.toFixed(2);
}