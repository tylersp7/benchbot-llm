import { NextApiRequest, NextApiResponse } from 'next';

// Simple email sending without monitoring dependencies
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { to, report, sendCopy } = req.body;
    
    // Validate required fields
    if (!to || !report) {
      return res.status(400).json({ 
        success: false, 
        error: 'Missing required fields: to and report are required'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(to)) {
      return res.status(400).json({ 
        success: false, 
        error: 'Invalid email address format' 
      });
    }

    // Check for required environment variables
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey || !resendApiKey.startsWith('re_')) {
      return res.status(500).json({ 
        success: false, 
        error: 'Email service not configured' 
      });
    }

    // Format insights and recommendations to prevent duplicate headers
    const formatInsights = (insights: any) => {
      if (!insights) return '';
      
      if (Array.isArray(insights)) {
        return insights.map(insight => {
          let formatted = typeof insight === 'string' ? insight : insight.summary || '';
          // Remove any markdown headers and duplicate "Key Insights" text
          formatted = formatted.replace(/#{1,6}\s*/g, '');
          formatted = formatted.replace(/key insights:?/gi, '');
          return formatted.trim();
        }).filter(Boolean).join('</li><li>');
      }
      
      let formatted = typeof insights === 'string' ? insights : String(insights);
      formatted = formatted.replace(/#{1,6}\s*/g, '');
      formatted = formatted.replace(/key insights:?/gi, '');
      return formatted.trim();
    };

    const formatRecommendations = (recommendations: any) => {
      if (!recommendations) return '';
      
      if (Array.isArray(recommendations)) {
        return recommendations.map(rec => {
          let formatted = typeof rec === 'string' ? rec : rec.summary || '';
          // Remove any markdown headers and duplicate "Strategic Recommendations" text
          formatted = formatted.replace(/#{1,6}\s*/g, '');
          formatted = formatted.replace(/strategic recommendations?:?/gi, '');
          formatted = formatted.replace(/recommendations?:?/gi, '');
          return formatted.trim();
        }).filter(Boolean).join('</li><li>');
      }
      
      let formatted = typeof recommendations === 'string' ? recommendations : String(recommendations);
      formatted = formatted.replace(/#{1,6}\s*/g, '');
      formatted = formatted.replace(/strategic recommendations?:?/gi, '');
      formatted = formatted.replace(/recommendations?:?/gi, '');
      return formatted.trim();
    };

    // Create email HTML content matching the sample report exactly
    const clientName = report.client_name || report.clientName || 'Your Business';
    const formattedInsights = formatInsights(report.insights);
    const formattedRecommendations = formatRecommendations(report.recommendations);
    
    // Format metrics table
    const formatMetricsTable = (metrics: any) => {
      if (!metrics) return '';
      
      const metricRows = Object.keys(metrics)
        .filter(key => key !== 'summary' && key !== 'date')
        .map(key => {
          const metric = metrics[key];
          if (!metric || typeof metric !== 'object') return '';
          
          const current = metric.current || 0;
          const previous = metric.previous || 0;
          const change = metric.change || 0;
          
          // Format values based on metric type
          const formatValue = (value: any, metricName: string) => {
            if (typeof value !== 'number') return String(value);
            if (['Spend', 'CPL', 'CPA', 'Cost'].some(m => metricName.includes(m))) {
              return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
            }
            if (['CTR', 'CVR'].some(m => metricName.includes(m))) {
              return `${(value * 100).toFixed(1)}%`;
            }
            return value.toLocaleString();
          };
          
          // Calculate percentage change if not already provided as percentage
          let changeValue = change;
          let changeText = '';
          
          if (typeof change === 'string' && change.includes('%')) {
            // Already formatted as percentage
            changeText = change;
          } else if (typeof change === 'number') {
            // Calculate percentage change: ((current - previous) / previous) * 100
            if (previous !== 0) {
              const calculatedChange = ((current - previous) / previous) * 100;
              changeValue = calculatedChange;
              const changeSymbol = calculatedChange >= 0 ? '+' : '';
              changeText = `${changeSymbol}${calculatedChange.toFixed(1)}%`;
            } else {
              changeText = current > 0 ? '+100.0%' : '0.0%';
            }
          } else {
            // Fallback
            changeText = String(change);
          }
          
          const changeColor = changeValue >= 0 ? '#10b981' : '#ef4444';
          
          return `
            <tr>
              <td style="padding: 10px; border-bottom: 1px solid #eee;">${key}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${formatValue(current, key)}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee;">${formatValue(previous, key)}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; color: ${changeColor}; font-weight: bold;">${changeText}</td>
            </tr>`;
        }).join('');
      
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
            ${metricRows}
          </tbody>
        </table>`;
    };

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${clientName} - Weekly Performance Report</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
  <!-- Header -->
  <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; border-radius: 10px 10px 0 0; margin-bottom: 30px;">
    <h1 style="margin: 0; font-size: 28px;">Weekly Performance Report</h1>
    <p style="margin: 10px 0 0 0; opacity: 0.9;">${clientName}</p>
    <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.8;">Generated on ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
  </div>

  <!-- Executive Summary -->
  ${report.executive_summary ? `
  <div style="background: #e8f5e8; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #28a745;">
    <h2 style="margin-top: 0; color: #495057;">Executive Summary</h2>
    <div style="margin: 0; font-style: italic; line-height: 1.6;">${report.executive_summary}</div>
  </div>` : ''}

  <!-- Key Metrics -->
  ${report.metrics ? `
  <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin-bottom: 30px;">
    <h2 style="margin-top: 0; color: #495057;">Key Performance Metrics</h2>
    ${formatMetricsTable(report.metrics)}
  </div>` : ''}

  <!-- AI Insights -->
  ${formattedInsights ? `
  <div style="background: white; padding: 20px; border: 1px solid #e9ecef; border-radius: 10px; margin-bottom: 30px;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">
        ${formattedInsights.split('</li><li>').map(insight => 
          `<li style="margin: 10px 0; line-height: 1.6;">${insight}</li>`
        ).join('')}
      </ul>
    </div>
  </div>` : ''}

  <!-- Recommendations -->
  ${formattedRecommendations ? `
  <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #ffc107;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <ol style="margin: 15px 0; padding-left: 25px;">
        ${formattedRecommendations.split('</li><li>').map((rec, index) => 
          `<li style="margin: 10px 0; line-height: 1.6;">${rec}</li>`
        ).join('')}
      </ol>
    </div>
  </div>` : ''}

  <!-- Footer -->
  <div style="text-align: center; padding: 20px; color: #6c757d; font-size: 14px; border-top: 1px solid #e9ecef;">
    <p style="margin: 10px 0;">
      This report was generated automatically by BenchBot<br>
      <a href="https://benchbot.ai" style="color: #667eea; text-decoration: none;">benchbot.ai</a>
    </p>
    <p style="margin: 10px 0; font-size: 12px;">
      Report ID: rpt_${Date.now()}_${clientName.toLowerCase().replace(/[^a-z0-9]/g, '')}
    </p>
  </div>

</body>
</html>`;

    // Generate PDF inline to avoid Vercel deployment protection issues
    let pdfBuffer = null;
    try {
      // Import jsPDF dynamically to avoid SSR issues
      const jsPDF = (await import('jspdf')).default;
      
      // Create PDF document
      const doc = new jsPDF();
      
      // Set up colors
      const primaryColor: [number, number, number] = [79, 70, 229]; // Indigo-600
      const textColor: [number, number, number] = [31, 41, 55]; // Gray-900
      const lightGray: [number, number, number] = [107, 114, 128]; // Gray-500
      
      // Header
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 40, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.text('BenchBot Performance Report', 105, 20, { align: 'center' });
      doc.setFontSize(12);
      doc.text(`${clientName} - ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, 105, 30, { align: 'center' });
      
      // Reset text color
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      
      // Executive Summary
      let y = 50;
      if (report.executive_summary) {
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text('Executive Summary', 20, y);
        
        y += 10;
        doc.setFontSize(11);
        doc.setFont(undefined, 'normal');
        const summaryLines = doc.splitTextToSize(report.executive_summary, 170);
        doc.text(summaryLines, 20, y);
        y += summaryLines.length * 5 + 15;
      }
      
      // Key Insights
      if (formattedInsights && y < 250) {
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text('Key Insights', 20, y);
        
        y += 10;
        doc.setFontSize(11);
        doc.setFont(undefined, 'normal');
        
        // Convert HTML list items back to simple text
        const insights = formattedInsights.split('</li><li>').map(insight => 
          insight.replace(/<[^>]*>/g, '').trim()
        ).filter(Boolean);
        
        insights.forEach((insight) => {
          const bulletText = `• ${insight}`;
          const lines = doc.splitTextToSize(bulletText, 170);
          doc.text(lines, 20, y);
          y += lines.length * 5 + 5;
        });
        y += 10;
      }
      
      // Strategic Recommendations
      if (formattedRecommendations && y < 250) {
        if (y > 240) {
          doc.addPage();
          y = 20;
        }
        
        doc.setFontSize(16);
        doc.setFont(undefined, 'bold');
        doc.text('Strategic Recommendations', 20, y);
        
        y += 10;
        doc.setFontSize(11);
        doc.setFont(undefined, 'normal');
        
        // Convert HTML list items back to simple text
        const recommendations = formattedRecommendations.split('</li><li>').map(rec => 
          rec.replace(/<[^>]*>/g, '').trim()
        ).filter(Boolean);
        
        recommendations.forEach((rec, index) => {
          const recText = `${index + 1}. ${rec}`;
          const lines = doc.splitTextToSize(recText, 170);
          doc.text(lines, 20, y);
          y += lines.length * 5 + 5;
        });
      }
      
      // Footer
      const footerY = 280;
      doc.setFontSize(10);
      doc.setTextColor(lightGray[0], lightGray[1], lightGray[2]);
      doc.text('BenchBot | AI-Powered Marketing Intelligence', 105, footerY, { align: 'center' });
      doc.text(`Report ID: rpt_${Date.now()}_${clientName.toLowerCase().replace(/[^a-z0-9]/g, '')}`, 105, footerY + 5, { align: 'center' });
      doc.text('Generated automatically in 60 seconds', 105, footerY + 10, { align: 'center' });
      
      // Convert to buffer
      const pdfOutput = doc.output('arraybuffer');
      pdfBuffer = Buffer.from(pdfOutput);
      
      console.log('PDF generated inline successfully, size:', pdfBuffer.byteLength);
    } catch (error) {
      console.log('PDF generation failed, continuing without attachment:', error);
    }

    // Send email via Resend
    const emailData: any = {
      from: 'BenchBot Reports <onboarding@resend.dev>',
      to: [to],
      subject: `📊 Marketing Report for ${clientName}`,
      html: emailHtml
    };

    // Add PDF attachment if available
    if (pdfBuffer) {
      emailData.attachments = [{
        filename: `${clientName.replace(/[^a-zA-Z0-9]/g, '_')}_Marketing_Report.pdf`,
        content: Buffer.from(pdfBuffer)
      }];
    }

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(emailData),
    });

    if (!emailResponse.ok) {
      const errorData = await emailResponse.json();
      throw new Error(`Email sending failed: ${JSON.stringify(errorData)}`);
    }

    const emailResult = await emailResponse.json();

    // Send copy to agency if requested
    if (sendCopy && process.env.AGENCY_EMAIL) {
      try {
        const copyEmailData = {
          ...emailData,
          to: [process.env.AGENCY_EMAIL],
          subject: `[COPY] ${emailData.subject}`,
        };
        
        await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(copyEmailData),
        });
      } catch (error) {
        console.log('Copy email failed:', error);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Email sent successfully',
      emailId: emailResult.id,
      hasPdfAttachment: !!pdfBuffer
    });

  } catch (error) {
    console.error('Email sending error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to send email',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
}