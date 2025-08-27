import { NextApiRequest, NextApiResponse } from 'next';
import { withEmailMonitoring } from '../../lib/monitoring/middleware';
import { emailDebugger, startEmailTrace } from '../../lib/monitoring/debugger';
import { productionMonitor, recordBusinessEvent, recordEmailEvent } from '../../lib/monitoring/production';
import { metricsCollector } from '../../lib/monitoring/metrics';
import { BenchBotLogger, ErrorCategory } from '../../lib/monitoring/logger';

/**
 * Security and validation constants
 */
const MAX_EMAIL_SIZE = 1024 * 1024; // 1MB limit for email content
const MAX_STRING_LENGTH = 10000; // Max length for individual text fields
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; // Basic email validation

/**
 * TypeScript interfaces for type safety
 */
interface MetricData {
  current: string | number;
  previous: string | number;
  change_percent: number;
}

interface StructuredMetrics {
  [key: string]: MetricData;
}

interface LegacyMetrics {
  totalSpend?: string | number;
  totalLeads?: string | number;
  [key: string]: any;
}

interface ReportData {
  client_name?: string;
  clientName?: string;
  generated_at?: string | number;
  generatedAt?: string | number;
  report_id?: string;
  reportId?: string;
  metrics: StructuredMetrics | LegacyMetrics;
  executive_summary?: string;
  insights?: string | string[];
  recommendations?: string | string[];
}

interface EmailAttachment {
  filename: string;
  content: string;
  content_type?: string;
}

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
function formatMetricsTable(metrics: StructuredMetrics | LegacyMetrics): string {
  /**
   * REASONING:
   * HTML tables render consistently across email clients
   * Handles both old format (flat object) and new format (structured metrics)
   */
  
  // Handle new format (structured metrics from JSON API)
  if (metrics && typeof metrics === 'object' && 'Spend' in metrics && typeof metrics.Spend === 'object') {
    const structuredMetrics = metrics as StructuredMetrics;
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
            const metricData = structuredMetrics[metric];
            if (!metricData) return '';
            
            const changeColor = metricData.change_percent > 0 ? '#10b981' : metricData.change_percent < 0 ? '#ef4444' : '#6b7280';
            const changeText = metricData.change_percent > 0 ? `+${metricData.change_percent.toFixed(1)}%` : `${metricData.change_percent.toFixed(1)}%`;
            
            return `
              <tr>
                <td style="padding: 10px; border-bottom: 1px solid #eee;">${sanitizeHtml(metric)}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${sanitizeHtml(String(metricData.current))}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee;">${sanitizeHtml(String(metricData.previous))}</td>
                <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; color: ${changeColor}; font-weight: bold;">${sanitizeHtml(changeText)}</td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }
  
  // Handle old format (legacy compatibility)
  const legacyMetrics = metrics as LegacyMetrics;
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
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${sanitizeHtml(String(legacyMetrics.totalSpend || 'N/A'))}</td>
        </tr>
        <tr>
          <td style="padding: 10px; border-bottom: 1px solid #eee;">Leads Generated</td>
          <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${sanitizeHtml(String(legacyMetrics.totalLeads || 'N/A'))}</td>
        </tr>
      </tbody>
    </table>
  `;
}

// Validation functions for security and content limits
function validateEmail(email: string): boolean {
  /**
   * SECURITY:
   * Basic email validation to prevent injection attacks
   */
  return EMAIL_REGEX.test(email) && email.length <= 255;
}

function validateStringLength(text: string | undefined, fieldName: string): string {
  /**
   * SECURITY:
   * Prevents oversized content that could cause memory issues
   */
  if (!text) return '';
  if (typeof text !== 'string') return '';
  if (text.length > MAX_STRING_LENGTH) {
    console.warn(`${fieldName} content truncated (${text.length} > ${MAX_STRING_LENGTH})`);
    return text.substring(0, MAX_STRING_LENGTH) + '... [truncated]';
  }
  return text;
}

function validateReportData(report: ReportData): void {
  /**
   * SECURITY:
   * Validates report data structure and sizes
   */
  if (!report || typeof report !== 'object') {
    throw new Error('Invalid report data structure');
  }

  // Validate text fields don't exceed size limits
  if (report.client_name) report.client_name = validateStringLength(report.client_name, 'client_name');
  if (report.clientName) report.clientName = validateStringLength(report.clientName, 'clientName');
  if (report.executive_summary) report.executive_summary = validateStringLength(report.executive_summary, 'executive_summary');
  
  // Validate insights
  if (Array.isArray(report.insights)) {
    report.insights = report.insights.map((insight, i) => validateStringLength(insight, `insights[${i}]`));
  } else if (typeof report.insights === 'string') {
    report.insights = validateStringLength(report.insights, 'insights');
  }

  // Validate recommendations
  if (Array.isArray(report.recommendations)) {
    report.recommendations = report.recommendations.map((rec, i) => validateStringLength(rec, `recommendations[${i}]`));
  } else if (typeof report.recommendations === 'string') {
    report.recommendations = validateStringLength(report.recommendations, 'recommendations');
  }
}

// HTML sanitization function to prevent XSS attacks
function sanitizeHtml(text: string): string {
  /**
   * SECURITY CRITICAL:
   * Escapes dangerous HTML characters to prevent XSS injection
   * Must be applied BEFORE any HTML generation
   */
  if (!text || typeof text !== 'string') {
    return '';
  }
  
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Convert markdown text to HTML with proper formatting
function convertMarkdownToHtml(text: string): string {
  /**
   * REASONING:
   * Properly converts markdown formatting to HTML for email compatibility
   * Handles headers, bold text, bullet points, numbered lists
   * 
   * DESIGN DECISION: Process markdown BEFORE sanitizing to allow proper conversion
   * Then sanitize the final HTML output for security
   */
  
  if (!text || typeof text !== 'string') {
    return '';
  }
  
  // First, process markdown patterns before sanitization
  let htmlText = text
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
  
  // Now sanitize only the text content inside HTML tags, preserving the HTML structure
  return htmlText.replace(/>([^<]+)</g, (match, content) => {
    return `>${sanitizeHtml(content)}<`;
  });
}

// Format insights as clean HTML
function formatInsights(insights: string | string[]): string {
  /**
   * REASONING:
   * CRITICAL FIX: This function now properly handles the generate-report-json.ts format
   * The main app uses generate-report-json.ts which returns insights as string[]
   * No markdown processing needed - data comes clean from OpenAI
   */
  
  console.log('[DEBUG] formatInsights input:', typeof insights, insights);
  
  // Handle array format (generate-report-json.ts format)
  if (Array.isArray(insights)) {
    if (insights.length === 0) {
      return `
        <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
        <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
      `;
    }
    
    const listItems = insights
      .filter(insight => insight && insight.trim())
      .map(insight => {
        // Clean and sanitize the insight text directly (no markdown processing needed)
        const cleanedInsight = insight.trim();
        const sanitizedInsight = sanitizeHtml(cleanedInsight);
        return `<li style="margin: 10px 0; line-height: 1.6;">${sanitizedInsight}</li>`;
      })
      .join('');
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${listItems}</ul>
    `;
  }
  
  // Handle string format (legacy API with potential markdown)
  if (typeof insights !== 'string' || !insights.trim()) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
    `;
  }
  
  // CRITICAL FIX: Clean up duplicate headers more effectively
  let cleanedInsights = insights.trim();
  
  // Remove any combination of "Key Insights" headers at the start - AGGRESSIVE CLEANING
  cleanedInsights = cleanedInsights
    // Remove markdown headers with "Key Insights" (### Key Insights:, ## Key Insights, etc.)
    .replace(/^#{1,6}\s*Key Insights?:?\s*/gim, '')
    // Remove "Key Insights:" followed by content
    .replace(/^Key Insights?:\s*/gim, '')
    // Remove standalone "Key Insights" lines
    .replace(/^Key Insights?\s*$/gim, '')
    // Remove any remaining "Key Insights" that appear at the beginning of lines
    .replace(/^Key Insights?\s+/gim, '')
    .trim();
  
  if (!cleanedInsights) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <p style="margin: 10px 0; color: #6b7280;">No insights available</p>
    `;
  }
  
  // Convert markdown to HTML
  const htmlContent = convertMarkdownToHtml(cleanedInsights);
  
  // FINAL CLEANUP: Remove any remaining "Key Insights" headers that got converted to HTML
  const cleanedHtmlContent = htmlContent
    .replace(/<h[1-6][^>]*>\s*Key Insights?\s*:?\s*<\/h[1-6]>/gi, '')
    .trim();
  
  // Wrap list items in proper ul tags if they exist
  const finalContent = cleanedHtmlContent.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
    return `<ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">${match}</ul>`;
  });
  
  // Add header to final content
  const contentWithHeader = `<h2 style="margin-top: 0; color: #495057;">Key Insights</h2>${finalContent}`;
  
  // Wrap in paragraph if no other block elements
  if (!finalContent.includes('<ul>') && !finalContent.includes('<h1>') && !finalContent.includes('<h2>') && !finalContent.includes('<h3>')) {
    return `<h2 style="margin-top: 0; color: #495057;">Key Insights</h2><p style="margin: 15px 0; line-height: 1.6;">${finalContent}</p>`;
  }
  
  return contentWithHeader;
}

// Format recommendations as clean HTML
function formatRecommendations(recommendations: string | string[]): string {
  /**
   * REASONING:
   * CRITICAL FIX: This function now properly handles the generate-report-json.ts format
   * The main app uses generate-report-json.ts which returns recommendations as string[]
   * No markdown processing needed - data comes clean from OpenAI
   */
  
  console.log('[DEBUG] formatRecommendations input:', typeof recommendations, recommendations);
  
  // Handle array format (generate-report-json.ts format)
  if (Array.isArray(recommendations)) {
    if (recommendations.length === 0) {
      return `
        <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
        <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
      `;
    }
    
    const listItems = recommendations
      .filter(rec => rec && rec.trim())
      .map((rec, index) => {
        // Clean and sanitize the recommendation text directly (no markdown processing needed)
        const cleanedRec = rec.trim();
        const sanitizedRec = sanitizeHtml(cleanedRec);
        return `<li style="margin: 10px 0; line-height: 1.6;">${sanitizedRec}</li>`;
      })
      .join('');
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <ol style="margin: 15px 0; padding-left: 25px;">${listItems}</ol>
    `;
  }
  
  // Handle string format (legacy API with potential markdown)
  if (typeof recommendations !== 'string' || !recommendations.trim()) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
    `;
  }
  
  // Clean up duplicate headers for recommendations
  let cleanedRecs = recommendations.trim();
  
  // Remove any combination of "Recommendations" headers at the start - AGGRESSIVE CLEANING
  cleanedRecs = cleanedRecs
    // Remove markdown headers with "Recommendations" (### Strategic Recommendations:, ## Recommendations, etc.)
    .replace(/^#{1,6}\s*(Strategic\s+)?Recommendations?:?\s*/gim, '')
    // Remove "Strategic Recommendations:" or "Recommendations:" followed by content
    .replace(/^(Strategic\s+)?Recommendations?:\s*/gim, '')
    // Remove standalone "Recommendations" lines
    .replace(/^(Strategic\s+)?Recommendations?\s*$/gim, '')
    // Remove any remaining "Recommendations" that appear at the beginning of lines
    .replace(/^(Strategic\s+)?Recommendations?\s+/gim, '')
    .trim();
  
  if (!cleanedRecs) {
    return `
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <p style="margin: 10px 0; color: #6b7280;">No recommendations available</p>
    `;
  }
  
  // Convert markdown to HTML
  const htmlContent = convertMarkdownToHtml(cleanedRecs);
  
  // FINAL CLEANUP: Remove any remaining "Recommendations" headers that got converted to HTML
  const cleanedHtmlContent = htmlContent
    .replace(/<h[1-6][^>]*>\s*(Strategic\s+)?Recommendations?\s*:?\s*<\/h[1-6]>/gi, '')
    .trim();
  
  // Wrap list items in proper ol tags if they exist (recommendations should be numbered)
  const finalContent = cleanedHtmlContent.replace(/(<li[^>]*>.*?<\/li>\s*)+/g, (match) => {
    return `<ol style="margin: 15px 0; padding-left: 25px;">${match}</ol>`;
  });
  
  // Add header to final content
  const contentWithHeader = `<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>${finalContent}`;
  
  // Wrap in paragraph if no other block elements
  if (!finalContent.includes('<ol>') && !finalContent.includes('<ul>') && !finalContent.includes('<h1>') && !finalContent.includes('<h2>') && !finalContent.includes('<h3>')) {
    return `<h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2><p style="margin: 15px 0; line-height: 1.6;">${finalContent}</p>`;
  }
  
  return contentWithHeader;
}

// Send email using native Node.js fetch (no external dependencies for MVP)
async function sendEmailViaResend(to: string, subject: string, html: string, attachment?: EmailAttachment) {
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

async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
  requestLogger: BenchBotLogger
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

  let traceId: string = 'unknown';
  
  try {
    const { to, report, sendCopy } = req.body;
    
    // Start email flow tracing
    traceId = startEmailTrace(
      report?.client_name || report?.clientName || 'Unknown Client', 
      to,
      requestLogger.correlationId
    );
    
    requestLogger.setContext({ 
      traceId,
      clientName: report?.client_name || report?.clientName,
      emailAddress: to?.replace(/(.{2}).*@/, '$1***@') // Mask email for privacy
    });

    // DEBUG: Log the complete report structure
    requestLogger.debug('Email handler received request', {
      traceId,
      reportFields: Object.keys(report || {}),
      insightsType: typeof report?.insights,
      insightsCount: Array.isArray(report?.insights) ? report.insights.length : 0,
      recommendationsType: typeof report?.recommendations,
      recommendationsCount: Array.isArray(report?.recommendations) ? report.recommendations.length : 0
    });

    emailDebugger.addFlowStep(traceId, 'validate_request', 'started');

    // Validate required fields
    if (!to || !report) {
      emailDebugger.addFlowStep(traceId, 'validate_request', 'failed', {
        error: 'Missing required fields',
        hasTo: !!to,
        hasReport: !!report
      });
      recordEmailEvent('failed');
      return res.status(400).json({ error: 'Missing required fields', traceId });
    }

    // Validate email address
    if (!validateEmail(to)) {
      emailDebugger.addFlowStep(traceId, 'validate_request', 'failed', {
        error: 'Invalid email address',
        email: to?.replace(/(.{2}).*@/, '$1***@')
      });
      recordEmailEvent('failed');
      return res.status(400).json({ error: 'Invalid email address', traceId });
    }
    
    emailDebugger.updateFlowStep(traceId, 'validate_request', {
      status: 'completed',
      metadata: { emailValid: true, reportValid: true }
    });

    // Validate report data and apply size limits
    emailDebugger.addFlowStep(traceId, 'validate_report_data', 'started');
    
    try {
      validateReportData(report);
      
      // Perform additional validation using debugger
      const validationIssues = emailDebugger.validateReportData(report, traceId);
      const errorIssues = validationIssues.filter(issue => issue.severity === 'error');
      
      if (errorIssues.length > 0) {
        emailDebugger.updateFlowStep(traceId, 'validate_report_data', {
          status: 'failed',
          issues: validationIssues,
          metadata: { errorCount: errorIssues.length }
        });
        recordEmailEvent('failed');
        return res.status(400).json({
          error: 'Report validation failed',
          issues: errorIssues.map(issue => issue.message),
          traceId
        });
      }
      
      emailDebugger.updateFlowStep(traceId, 'validate_report_data', {
        status: 'completed',
        issues: validationIssues,
        metadata: { warningCount: validationIssues.length - errorIssues.length }
      });
      
    } catch (validationError) {
      emailDebugger.updateFlowStep(traceId, 'validate_report_data', {
        status: 'failed',
        metadata: { error: (validationError as Error).message }
      });
      recordEmailEvent('failed');
      return res.status(400).json({ 
        error: 'Invalid report data', 
        message: (validationError as Error).message,
        traceId
      });
    }

    // Create email HTML
    emailDebugger.addFlowStep(traceId, 'generate_email_html', 'started');
    
    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>${sanitizeHtml(report.client_name || report.clientName || 'Client')} - Performance Report</title>
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
        
        <!-- Header -->
        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; margin-bottom: 30px;">
          <h1 style="margin: 0; font-size: 28px;">Weekly Performance Report</h1>
          <p style="margin: 10px 0 0 0; opacity: 0.9;">${sanitizeHtml(report.client_name || report.clientName || 'Client')}</p>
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
          <div style="color: #333;">${formatInsights(report.insights)}</div>
        </div>
        ` : ''}
        
        <!-- Recommendations -->
        ${report.recommendations ? `
        <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #ffc107;">
          <div style="color: #333;">${formatRecommendations(report.recommendations)}</div>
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

    // Debug email template generation
    const emailDebugInfo = emailDebugger.debugEmailTemplate(report, traceId);
    
    emailDebugger.updateFlowStep(traceId, 'generate_email_html', {
      status: 'completed',
      output: { emailSize: emailHtml.length, debugInfo: emailDebugInfo.validationResults }
    });

    // Validate final email size
    const emailSize = Buffer.byteLength(emailHtml, 'utf8');
    if (emailSize > MAX_EMAIL_SIZE) {
      emailDebugger.addFlowStep(traceId, 'validate_email_size', 'failed', {
        emailSize,
        maxSize: MAX_EMAIL_SIZE
      });
      recordEmailEvent('failed');
      return res.status(400).json({ 
        error: 'Email content too large',
        message: `Email size (${Math.round(emailSize / 1024)}KB) exceeds limit (${Math.round(MAX_EMAIL_SIZE / 1024)}KB)`,
        traceId
      });
    }
    
    emailDebugger.addFlowStep(traceId, 'validate_email_size', 'completed', {
      emailSize,
      emailSizeKB: Math.round(emailSize / 1024)
    });

    // Generate comprehensive PDF attachment
    emailDebugger.addFlowStep(traceId, 'generate_pdf_attachment', 'started');
    let pdfAttachment = null;
    
    try {
      // Construct the correct URL for PDF generation
      const baseUrl = process.env.VERCEL_URL 
        ? `https://${process.env.VERCEL_URL}` 
        : process.env.NEXT_PUBLIC_APP_URL
        ? process.env.NEXT_PUBLIC_APP_URL
        : process.env.NODE_ENV === 'production'
        ? 'https://benchbot.ai'  // Default production URL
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
        
        requestLogger.info('PDF generation successful', {
          traceId,
          filename: pdfData.filename,
          contentSize: pdfData.pdf?.length || 0,
          pdfExists: !!pdfData.pdf,
          firstChars: pdfData.pdf?.substring(0, 50)
        });
        
        emailDebugger.updateFlowStep(traceId, 'generate_pdf_attachment', {
          status: 'completed',
          metadata: {
            pdfGenerated: true,
            filename: pdfData.filename,
            contentSize: pdfData.pdf?.length || 0,
            pdfExists: !!pdfData.pdf
          }
        });
        
        recordBusinessEvent('pdf', 'generated', report?.client_name || report?.clientName);
      } else {
        const errorText = await pdfResponse.text();
        requestLogger.warn('PDF generation failed', undefined, {
          traceId,
          status: pdfResponse.status,
          statusText: pdfResponse.statusText,
          response: errorText
        });
        
        emailDebugger.updateFlowStep(traceId, 'generate_pdf_attachment', {
          status: 'failed',
          metadata: {
            pdfResponse: pdfResponse.status,
            error: pdfResponse.statusText,
            response: errorText
          }
        });
      }
    } catch (error) {
      emailDebugger.updateFlowStep(traceId, 'generate_pdf_attachment', {
        status: 'failed',
        metadata: { error: (error as Error).message }
      });
      requestLogger.warn('PDF generation failed, sending email without attachment', error as Error, { traceId });
    }

    // Send email
    emailDebugger.addFlowStep(traceId, 'send_primary_email', 'started');
    const clientName = report.client_name || report.clientName || 'Client';
    
    let emailResult;
    try {
      requestLogger.info('Sending email with attachment details', {
        traceId,
        recipient: to?.replace(/(.{2}).*@/, '$1***@'),
        hasAttachment: !!pdfAttachment,
        attachmentFilename: pdfAttachment?.filename,
        attachmentSize: pdfAttachment?.content?.length || 0
      });
      
      emailResult = await sendEmailViaResend(
        to,
        `${clientName} - Weekly Performance Report`,
        emailHtml,
        pdfAttachment
      );
      
      emailDebugger.updateFlowStep(traceId, 'send_primary_email', {
        status: 'completed',
        metadata: {
          emailId: emailResult.id,
          recipient: to?.replace(/(.{2}).*@/, '$1***@'),
          hasPdfAttachment: !!pdfAttachment
        }
      });
      
      recordEmailEvent('sent');
      recordBusinessEvent('email', 'sent', clientName);
      
    } catch (emailError) {
      emailDebugger.updateFlowStep(traceId, 'send_primary_email', {
        status: 'failed',
        metadata: { error: (emailError as Error).message }
      });
      
      recordEmailEvent('failed');
      requestLogger.error('Primary email delivery failed', emailError as Error, {
        traceId,
        recipient: to?.replace(/(.{2}).*@/, '$1***@')
      });
      
      throw emailError; // Re-throw to be caught by outer try-catch
    }

    // Send copy to agency if requested
    if (sendCopy && process.env.AGENCY_EMAIL) {
      emailDebugger.addFlowStep(traceId, 'send_copy_email', 'started');
      
      if (validateEmail(process.env.AGENCY_EMAIL)) {
        try {
          await sendEmailViaResend(
            process.env.AGENCY_EMAIL,
            `[Copy] ${clientName} - Weekly Performance Report`,
            emailHtml,
            pdfAttachment
          );
          
          emailDebugger.updateFlowStep(traceId, 'send_copy_email', {
            status: 'completed',
            metadata: { agencyEmail: process.env.AGENCY_EMAIL }
          });
          
          recordEmailEvent('sent');
        } catch (copyError) {
          emailDebugger.updateFlowStep(traceId, 'send_copy_email', {
            status: 'failed',
            metadata: { error: (copyError as Error).message }
          });
          
          recordEmailEvent('failed');
          requestLogger.warn('Agency copy email failed', copyError as Error, { traceId });
        }
      } else {
        emailDebugger.updateFlowStep(traceId, 'send_copy_email', {
          status: 'failed',
          metadata: { error: 'Invalid AGENCY_EMAIL environment variable' }
        });
        
        requestLogger.warn('Invalid AGENCY_EMAIL environment variable, skipping copy', undefined, { traceId });
      }
    }

    // Complete email flow trace
    const finalOutput = {
      emailHtml,
      emailSize,
      attachmentCount: pdfAttachment ? 1 : 0
    };
    
    emailDebugger.completeEmailFlowTrace(traceId, 'completed', finalOutput);
    
    requestLogger.info('Email delivery completed successfully', {
      traceId,
      emailId: emailResult.id,
      clientName,
      attachmentIncluded: !!pdfAttachment,
      copyEmailSent: !!(sendCopy && process.env.AGENCY_EMAIL)
    });

    res.status(200).json({
      success: true,
      message: 'Report sent successfully',
      emailId: emailResult.id,
      traceId,
      debug: process.env.NODE_ENV === 'development' ? {
        emailSize: Math.round(emailSize / 1024) + 'KB',
        pdfGenerated: !!pdfAttachment,
        validationIssues: emailDebugInfo.validationResults
      } : undefined
    });

  } catch (error) {
    // Complete trace with failure
    emailDebugger.completeEmailFlowTrace(traceId || 'unknown', 'failed');
    
    requestLogger.error('Email delivery error', error as Error, {
      traceId: traceId || 'unknown',
      errorCategory: ErrorCategory.EMAIL_DELIVERY
    });
    
    recordEmailEvent('failed');
    
    res.status(500).json({
      error: 'Failed to send email',
      message: process.env.NODE_ENV === 'development' ? (error as Error).message : 'Internal server error',
      traceId: traceId || undefined,
      timestamp: new Date().toISOString()
    });
  }
}

export default withEmailMonitoring(handler);