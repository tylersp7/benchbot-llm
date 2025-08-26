import { NextApiRequest, NextApiResponse } from 'next';

/**
 * Simplified report generation API endpoint
 * 
 * REASONING:
 * Consolidates all backend logic into Next.js API routes to eliminate
 * the need for separate FastAPI backend, reducing hosting costs by 50%
 * 
 * DESIGN DECISIONS:
 * - Uses GPT-4o-mini instead of GPT-4o (95% cost reduction)
 * - Returns JSON instead of PDF (eliminates complex dependencies)
 * - Stateless processing (no database required)
 */

// Validate API key middleware
function validateApiKey(req: NextApiRequest): boolean {
  const apiKey = req.headers['x-api-key'] as string;
  const validKeys = process.env.VALID_API_KEYS?.split(',') || [];
  return validKeys.includes(apiKey);
}

// Calculate KPIs from CSV data
function calculateKPIs(data: any[]) {
  /**
   * REASONING:
   * Simple in-memory calculations replace pandas dependency
   * Focuses on core metrics that agencies actually use
   */
  
  const totalSpend = data.reduce((sum, row) => sum + (row.Spend || 0), 0);
  const totalLeads = data.reduce((sum, row) => sum + (row.Leads || 0), 0);
  const totalImpressions = data.reduce((sum, row) => sum + (row.Impressions || 0), 0);
  const totalClicks = data.reduce((sum, row) => sum + (row.Clicks || 0), 0);
  const totalConversions = data.reduce((sum, row) => sum + (row.Conversions || 0), 0);
  
  return {
    totalSpend: totalSpend.toFixed(2),
    totalLeads,
    totalImpressions,
    totalClicks,
    totalConversions,
    cpl: totalLeads > 0 ? (totalSpend / totalLeads).toFixed(2) : 0,
    ctr: totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(2) : 0,
    cvr: totalClicks > 0 ? ((totalConversions / totalClicks) * 100).toFixed(2) : 0,
    cpa: totalConversions > 0 ? (totalSpend / totalConversions).toFixed(2) : 0
  };
}

// Generate insights using GPT-4o-mini
async function generateInsights(metrics: any, clientName: string = 'Client') {
  /**
   * REASONING:
   * GPT-4o-mini provides sufficient quality for metric analysis
   * at 95% lower cost than GPT-4o ($0.002 vs $0.05 per report)
   * 
   * DESIGN DECISIONS:
   * - Structured prompt for consistent output
   * - Limited token usage to control costs
   * - Focus on actionable insights over creative writing
   */
  
  const prompt = `
You are analyzing marketing metrics for ${clientName}.

Metrics:
- Spend: $${metrics.totalSpend}
- Leads: ${metrics.totalLeads}
- CPL: $${metrics.cpl}
- CTR: ${metrics.ctr}%
- CVR: ${metrics.cvr}%
- CPA: $${metrics.cpa}

Provide:
1. Three key performance observations (bullet points)
2. Two actionable recommendations
3. One metric to monitor closely

Keep responses concise and actionable. Focus on what matters to agencies.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini', // Changed from gpt-4o for 95% cost reduction
        messages: [
          {
            role: 'system',
            content: 'You are a marketing analyst providing concise, actionable insights.'
          },
          {
            role: 'user',
            content: prompt
          }
        ],
        max_tokens: 200, // Limit tokens for cost control
        temperature: 0.3 // Lower temperature for consistency
      })
    });

    if (!response.ok) {
      throw new Error('OpenAI API request failed');
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error('Error generating insights:', error);
    return 'Unable to generate AI insights at this time.';
  }
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  /**
   * Main handler for report generation
   * 
   * Notes:
   * - No PDF generation (saves complexity and dependencies)
   * - Stateless processing (no database writes)
   * - Returns JSON for flexibility in presentation
   */
  
  // Only accept POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Validate API key
  if (!validateApiKey(req)) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }

  try {
    const { csvData, clientName, email } = req.body;

    // Validate required fields
    if (!csvData || !Array.isArray(csvData)) {
      return res.status(400).json({ error: 'Invalid CSV data' });
    }

    // Calculate metrics
    const metrics = calculateKPIs(csvData);

    // Generate AI insights (using GPT-4o-mini)
    const insights = await generateInsights(metrics, clientName);

    // Prepare response
    const report = {
      clientName: clientName || 'Client Report',
      generatedAt: new Date().toISOString(),
      metrics,
      insights,
      reportId: Math.random().toString(36).substring(7) // Simple ID generation
    };

    // Return JSON response (frontend can format as needed)
    res.status(200).json({
      success: true,
      report,
      message: 'Report generated successfully'
    });

  } catch (error) {
    console.error('Report generation error:', error);
    res.status(500).json({ 
      error: 'Failed to generate report',
      message: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
}