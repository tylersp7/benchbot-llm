import { NextApiRequest, NextApiResponse } from 'next';

/**
 * Email delivery endpoint for reports
 * 
 * REASONING:
 * Email delivery is more practical than PDF generation because:
 * - Most clients read reports in email, not PDFs
 * - Eliminates complex PDF dependencies (fpdf2, fonts)
 * - Allows for responsive HTML formatting
 * 
 * DESIGN DECISIONS:
 * - Uses Resend for reliable delivery ($0 for 100 emails/day)
 * - HTML format for rich formatting without PDF complexity
 * - Inline styles for maximum email client compatibility
 */

// Format metrics as HTML table
function formatMetricsTable(metrics: any): string {
  /**
   * REASONING:
   * HTML tables render consistently across email clients
   * Handles both old format (flat object) and new format (structured metrics)
   */
  
  // Handle new format (structured metrics from JSON API)
  if (metrics && typeof metrics === 'object' && metrics.Spend && typeof metrics.Spend === 'object') {
    const keyMetrics = ['Spend', 'Leads', 'Conversions', 'CPL', 'CPC', 'CTR', 'CVR'];
    
    return `
      <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
        <thead>
          <tr style="background-color: #f4f4f4;">
            <th style="padding: 12px; text-align: left; border-bottom: 2px solid #ddd;">Metric</th>
            <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Current</th>
            <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Previous</th>
            <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Change</th>
          </tr>
        </thead>
        <tbody>
          ${keyMetrics.map(metric => {
            const metricData = metrics[metric];
            if (!metricData) return '';
            
            const changeColor = metricData.change_percent > 0 ? '#10b981' : metricData.change_percent < 0 ? '#ef4444' : '#6b7280';
            const changeText = metricData.change_percent > 0 ? `+${metricData.change_percent.toFixed(1)}%` : `${metricData.change_percent.toFixed(1)}%`;
            
            return `
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">${metric}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${metricData.current}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee;">${metricData.previous}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; color: ${changeColor}; font-weight: bold;">${changeText}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }
  
  // Handle old format (legacy compatibility)
  return `
    <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
      <thead>
        <tr style="background-color: #f4f4f4;">
          <th style="padding: 12px; text-align: left; border-bottom: 2px solid #ddd;">Metric</th>
          <th style="padding: 12px; text-align: right; border-bottom: 2px solid #ddd;">Value</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">Total Spend</td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${metrics.totalSpend || 'N/A'}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">Leads Generated</td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${metrics.totalLeads || 'N/A'}</td>
        </tr>
      </tbody>
    </table>
  `;
}

// Convert markdown text to HTML with proper formatting
function convertMarkdownToHtml(text: string): string {
  /**
   * REASONING:
   * Properly converts markdown formatting to HTML for email compatibility
   * Handles headers, bold text, bullet points, numbered lists
   */
  
  if (!text || typeof text !== 'string') {
    return '';
  }
  
  return text
    // Convert headers (### Header -> <h3>Header</h3>)
    .replace(/^#{3}\s+(.+)$/gm, '<h3 style="color: #495057; margin: 20px 0 10px 0; font-size: 18px;">$1</h3>')
    .replace(/^#{2}\s+(.+)$/gm, '<h2 style="color: #495057; margin: 25px 0 15px 0; font-size: 20px;">$1</h2>')
    .replace(/^#{1}\s+(.+)$/gm, '<h1 style="color: #495057; margin: 30px 0 20px 0; font-size: 24px;">$1</h1>')
    
    // Convert bold text (**text** -> <strong>text</strong>)
    .replace(/\*\*(.*?)\*\*/g, '<strong style="color: #333;">$1</strong>')
    
    // Convert numbered lists (1. item -> <li>item</li>)
    .replace(/^(\d+\.)\s+(.+)$/gm, '<li style="margin: 8px 0; padding-left: 5px;">$2</li>')
    
    // Convert bullet points (- item -> <li>item</li>)
    .replace(/^[-•]\s+(.+)$/gm, '<li style="margin: 8px 0; padding-left: 5px;">$1</li>')
    
    // Convert line breaks to HTML
    .replace(/\n\n/g, '</p><p style="margin: 15px 0;">')
    .replace(/\n/g, '<br>');
}

// Format insights as clean HTML
function formatInsights(insights: string | string[]): string {
  /**
   * REASONING:
   * Converts insights to formatted HTML without markdown artifacts
   * Handles both string (with markdown) and array formats
   */
  
  // Handle array format (new JSON API)
  if (Array.isArray(insights)) {
    if (insights.length === 0) {
      return '<p style="margin: 10px 0; color: #6b7280;">No insights available</p>';
    }
    
    const listItems = insights
      .filter(insight => insight && insight.trim())
      .map(insight => `<li style="margin: 10px 0; line-height: 1.6;">${insight.replace(/^\*\*(.+?)\*\*/, '<strong>$1</strong>')}</li>`)
      .join('');
    return `<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${listItems}</ul>`;
  }
  
  // Handle string format (legacy API with potential markdown)
  if (typeof insights !== 'string' || !insights.trim()) {
    return '<p style="margin: 10px 0; color: #6b7280;">No insights available</p>';
  }
  
  // Clean up the text and convert markdown
  const cleanedInsights = insights
    .trim()
    // Remove duplicate headers like "### Key Insights:" if followed by "Key Insights"
    .replace(/^#{1,3}\s*(Key Insights?):?\s*\n?Key Insights?\s*\n?/gim, '')
    // Remove standalone "Key Insights" headers
    .replace(/^Key Insights?\s*\n?/gim, '')
    // Remove markdown headers at start if they're just "Key Insights"
    .replace(/^#{1,3}\s*Key Insights?:?\s*\n?/gim, '')
    .trim();
  
  if (!cleanedInsights) {
    return '<p style="margin: 10px 0; color: #6b7280;">No insights available</p>';
  }
  
  // Convert markdown to HTML and wrap in a container
  const htmlContent = convertMarkdownToHtml(cleanedInsights);
  
  // Wrap list items in proper ul tags if they exist
  const finalContent = htmlContent.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
    return `<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${match}</ul>`;
  });
  
  // Wrap in paragraph if no other block elements
  if (!finalContent.includes('<ul>') && !finalContent.includes('<h1>') && !finalContent.includes('<h2>') && !finalContent.includes('<h3>')) {
    return `<p style="margin: 15px 0; line-height: 1.6;">${finalContent}</p>`;
  }
  
  return finalContent;
}

// Send email using native Node.js fetch (no external dependencies for MVP)
async function sendEmailViaResend(to: string, subject: string, html: string, attachment?: any) {
  /**
   * REASONING:
   * Resend offers generous free tier (100 emails/day)
   * Simple API without complex dependencies
   * 
   * Notes:
   * For MVP, could also use Gmail SMTP or AWS SES
   */
  
  if (!process.env.RESEND_API_KEY) {
    // Fallback for testing without Resend
    console.log('Email would be sent to:', to);
    console.log('Subject:', subject);
    return { success: true, id: 'test-' + Date.now() };
  }

  // Debug logging
  console.log('Resend API Key exists:', !!process.env.RESEND_API_KEY);
  console.log('API Key starts with re_:', process.env.RESEND_API_KEY?.startsWith('re_'));
  console.log('Sending to:', to);
  console.log('From address:', 'BenchBot Reports <onboarding@resend.dev>');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'BenchBot Reports <onboarding@resend.dev>',
      to: [to],
      subject,
      html,
      text: html.replace(/<[^>]*>/g, ''), // Plain text fallback
      ...(attachment && {
        attachments: [{
          filename: attachment.filename,
          content: attachment.content
        }]
      })
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    console.log('Resend API Error Response:', response.status, response.statusText);
    console.log('Error details:', errorData);
    throw new Error(`Email delivery failed: ${response.statusText}${errorData?.message ? ` - ${errorData.message}` : ''}`);
  }

  return response.json();
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  /**
   * Main handler for email delivery
   * 
   * DESIGN DECISIONS:
   * - Accepts report data and formats as HTML email
   * - No authentication required (handled at report generation)
   * - Async delivery for better performance
   */
  
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { to, report, sendCopy } = req.body;

    // Validate required fields
    if (!to || !report) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Create email HTML
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${report.client_name || report.clientName || 'Client'} - Performance Report</title>
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; margin-bottom: 30px;">
          <h1 style="margin: 0; font-size: 28px;">Weekly Performance Report</h1>
          <p style="margin: 10px 0 0 0; opacity: 0.9;">${report.client_name || report.clientName || 'Client'}</p>
          <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.8;">Generated on ${new Date(report.generated_at || report.generatedAt || Date.now()).toLocaleDateString()}</p>
        </div>
        
        <!-- Key Metrics -->
        <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin-bottom: 30px;">
          <h2 style="margin-top: 0; color: #495057;">Key Performance Metrics</h2>
          ${formatMetricsTable(report.metrics)}
        </div>
        
        <!-- Executive Summary -->
        ${report.executive_summary ? `
        <div style="background: #e8f5e8; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #28a745;">
          <h2 style="margin-top: 0; color: #495057;">Executive Summary</h2>
          <div style="margin: 0; font-style: italic; line-height: 1.6;">${convertMarkdownToHtml(report.executive_summary)}</div>
        </div>
        ` : ''}
        
        <!-- AI Insights -->
        ${report.insights ? `
        <div style="background: white; padding: 20px; border: 1px solid #e9ecef; border-radius: 10px; margin-bottom: 30px;">
          <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
          <div style="color: #333;">${formatInsights(report.insights)}</div>
        </div>
        ` : ''}
        
        <!-- Recommendations -->
        ${report.recommendations ? `
        <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #ffc107;">
          <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
          <div style="color: #333;">${Array.isArray(report.recommendations) ? 
            `<ul style="margin: 15px 0; padding-left: 25px; list-style-type: decimal;">
              ${report.recommendations.map((rec: string) => `<li style="margin: 10px 0; line-height: 1.6;">${rec.replace(/^\*\*(.+?)\*\*/, '<strong>$1</strong>')}</li>`).join('')}
            </ul>` :
            formatInsights(report.recommendations)
          }</div>
        </div>
        ` : ''}
        
        <!-- Footer -->
        <div style="text-align: center; padding: 20px; color: #6c757d; font-size: 14px; border-top: 1px solid #e9ecef;">
          <p style="margin: 10px 0;">
            This report was generated automatically by BenchBot<br>
            <a href="https://benchbot.ai" style="color: #667eea; text-decoration: none;">benchbot.ai</a>
          </p>
          <p style="margin: 10px 0; font-size: 12px;">
            Report ID: ${report.report_id || report.reportId || `rpt_${Date.now()}`}
          </p>
        </div>
        
      </body>
      </html>
    `;

    // Generate comprehensive PDF attachment
    let pdfAttachment = null;
    try {
      // Construct the correct URL for PDF generation
      const baseUrl = process.env.VERCEL_URL 
        ? `https://${process.env.VERCEL_URL}` 
        : process.env.NODE_ENV === 'production'
        ? 'https://localhost:3000'  // This should be replaced with actual production URL
        : 'http://localhost:3000';
        
      const pdfResponse = await fetch(`${baseUrl}/api/generate-pdf-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report })
      });
      
      if (pdfResponse.ok) {
        const pdfData = await pdfResponse.json();
        pdfAttachment = {
          filename: pdfData.filename,
          content: pdfData.pdf,
          content_type: 'application/pdf'
        };
      }
    } catch (error) {
      console.log('PDF generation failed, sending email without attachment:', error);
    }

    // Send email
    const clientName = report.client_name || report.clientName || 'Client';
    const emailResult = await sendEmailViaResend(
      to,
      `${clientName} - Weekly Performance Report`,
      emailHtml,
      pdfAttachment
    );

    // Send copy to agency if requested
    if (sendCopy && process.env.AGENCY_EMAIL) {
      await sendEmailViaResend(
        process.env.AGENCY_EMAIL,
        `[Copy] ${clientName} - Weekly Performance Report`,
        emailHtml,
        pdfAttachment
      );
    }

    res.status(200).json({
      success: true,
      message: 'Report sent successfully',
      emailId: emailResult.id
    });

  } catch (error) {
    console.error('Email delivery error:', error);
    res.status(500).json({
      error: 'Failed to send email',
      message: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
}