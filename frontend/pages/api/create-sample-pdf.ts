import { NextApiRequest, NextApiResponse } from 'next';
import fs from 'fs';
import path from 'path';

/**
 * Creates a sample PDF report for download
 * 
 * REASONING:
 * Provides a static sample report that users can download
 * to see the quality and format of BenchBot reports
 */

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  // Create sample report HTML that will be shown as PDF
  const sampleReportHTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>BenchBot Sample Report</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      line-height: 1.6;
      color: #1f2937;
      max-width: 800px;
      margin: 0 auto;
      padding: 40px 20px;
    }
    .header {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 12px;
      margin-bottom: 30px;
      text-align: center;
    }
    h1 {
      margin: 0 0 10px 0;
      font-size: 32px;
    }
    .date {
      opacity: 0.9;
      font-size: 14px;
    }
    .section {
      background: white;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 24px;
      margin-bottom: 20px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.1);
    }
    h2 {
      color: #1f2937;
      font-size: 20px;
      margin-top: 0;
      margin-bottom: 16px;
      padding-bottom: 8px;
      border-bottom: 2px solid #f3f4f6;
    }
    .metrics-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      margin-bottom: 20px;
    }
    .metric-card {
      padding: 16px;
      background: #f9fafb;
      border-radius: 6px;
      border: 1px solid #e5e7eb;
    }
    .metric-label {
      font-size: 12px;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 4px;
    }
    .metric-value {
      font-size: 24px;
      font-weight: bold;
      color: #1f2937;
      margin-bottom: 4px;
    }
    .metric-change {
      font-size: 14px;
      font-weight: 600;
    }
    .positive {
      color: #10b981;
    }
    .negative {
      color: #ef4444;
    }
    ul {
      margin: 0;
      padding-left: 20px;
    }
    li {
      margin-bottom: 12px;
      color: #4b5563;
    }
    .insight {
      background: #fef3c7;
      border-left: 4px solid #f59e0b;
      padding: 12px;
      margin: 12px 0;
      border-radius: 4px;
    }
    .recommendation {
      background: #dbeafe;
      border-left: 4px solid #3b82f6;
      padding: 12px;
      margin: 12px 0;
      border-radius: 4px;
    }
    .footer {
      text-align: center;
      padding-top: 30px;
      color: #6b7280;
      font-size: 14px;
      border-top: 1px solid #e5e7eb;
      margin-top: 40px;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>BenchBot Sample Report</h1>
    <div class="date">Marketing Performance Analysis - ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</div>
  </div>

  <div class="section">
    <h2>Executive Summary</h2>
    <p>This period shows strong overall performance with significant improvements in conversion efficiency. Total spend increased by 18% while maintaining cost efficiency, resulting in a 42% increase in total conversions. The strategic shift toward mobile-optimized campaigns has yielded exceptional results, with mobile conversion rates outperforming desktop by 65%.</p>
  </div>

  <div class="section">
    <h2>Key Performance Metrics</h2>
    <div class="metrics-grid">
      <div class="metric-card">
        <div class="metric-label">Total Spend</div>
        <div class="metric-value">$12,450</div>
        <div class="metric-change positive">+18.2%</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Leads Generated</div>
        <div class="metric-value">287</div>
        <div class="metric-change positive">+42.3%</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Cost Per Lead</div>
        <div class="metric-value">$43.38</div>
        <div class="metric-change negative">+22.1%</div>
      </div>
      <div class="metric-card">
        <div class="metric-label">Conversion Rate</div>
        <div class="metric-value">2.4%</div>
        <div class="metric-change positive">+0.6pp</div>
      </div>
    </div>
  </div>

  <div class="section">
    <h2>Channel Performance Analysis</h2>
    
    <h3 style="color: #3b82f6; font-size: 16px; margin-top: 20px;">Meta Ads (Facebook/Instagram)</h3>
    <ul>
      <li>Generated 165 leads at $38.50 CPL (15% below target)</li>
      <li>Instagram Stories showing 3.2% CTR, exceeding industry benchmark by 60%</li>
      <li>Lookalike audiences performing 40% better than interest-based targeting</li>
    </ul>
    
    <h3 style="color: #3b82f6; font-size: 16px; margin-top: 20px;">Google Ads</h3>
    <ul>
      <li>Search campaigns maintaining 8.5% conversion rate</li>
      <li>Shopping ads driving 35% of total conversions with 20% of budget</li>
      <li>YouTube campaigns showing strong view-through conversion impact</li>
    </ul>
    
    <h3 style="color: #3b82f6; font-size: 16px; margin-top: 20px;">TikTok Ads</h3>
    <ul>
      <li>Emerging as cost-efficient channel with $28.00 CPL</li>
      <li>Younger demographic engagement 3x higher than other platforms</li>
      <li>Video completion rates at 72%, indicating strong creative resonance</li>
    </ul>
  </div>

  <div class="section">
    <h2>Key Insights & Opportunities</h2>
    
    <div class="insight">
      <strong>🔍 Insight:</strong> Mobile traffic converts at 3.8% vs desktop at 1.4%, but receives only 35% of total budget allocation. This represents a significant opportunity for optimization.
    </div>
    
    <div class="insight">
      <strong>🔍 Insight:</strong> Time-of-day analysis reveals 65% of conversions occur between 6 PM - 10 PM, suggesting opportunity for dayparting optimization.
    </div>
    
    <div class="insight">
      <strong>🔍 Insight:</strong> Top performing creative "Summer Sale - Video 3" has generated 45% of conversions. Scaling this creative across additional placements could improve overall performance.
    </div>
  </div>

  <div class="section">
    <h2>Strategic Recommendations</h2>
    
    <h3 style="color: #10b981; font-size: 16px; margin-top: 20px;">Immediate Actions (This Week)</h3>
    <div class="recommendation">
      1. Shift 20% of desktop budget to mobile campaigns to capitalize on higher conversion rates
    </div>
    <div class="recommendation">
      2. Implement dayparting on Google Ads to focus budget on 6 PM - 10 PM window
    </div>
    <div class="recommendation">
      3. Scale "Summer Sale - Video 3" creative to all active ad sets
    </div>
    
    <h3 style="color: #10b981; font-size: 16px; margin-top: 20px;">Short-Term Strategy (Next 2-4 Weeks)</h3>
    <div class="recommendation">
      1. Test TikTok Spark Ads to leverage user-generated content trend
    </div>
    <div class="recommendation">
      2. Launch A/B test for landing page optimization focusing on mobile experience
    </div>
    <div class="recommendation">
      3. Develop lookalike audiences based on high-value customer segments
    </div>
  </div>

  <div class="section">
    <h2>Performance Trends</h2>
    <p><strong>Weekly Performance:</strong></p>
    <ul>
      <li>Week 1: 52 leads @ $41.20 CPL</li>
      <li>Week 2: 67 leads @ $39.80 CPL</li>
      <li>Week 3: 78 leads @ $44.50 CPL</li>
      <li>Week 4: 90 leads @ $46.90 CPL</li>
    </ul>
    <p style="color: #6b7280; font-style: italic;">Note: Week 4 CPL increase attributed to competitive bidding during end-of-month promotional period.</p>
  </div>

  <div class="footer">
    <p><strong>BenchBot</strong> | AI-Powered Marketing Intelligence</p>
    <p>This report was generated automatically from your marketing data in 60 seconds.</p>
    <p style="font-size: 12px; color: #9ca3af;">© 2024 BenchBot. From CSV to insights in 60 seconds.</p>
  </div>
</body>
</html>
  `;

  // Set headers for PDF download
  res.setHeader('Content-Type', 'text/html');
  res.setHeader('Content-Disposition', 'inline; filename="BenchBot_Sample_Report.html"');
  
  return res.status(200).send(sampleReportHTML);
}