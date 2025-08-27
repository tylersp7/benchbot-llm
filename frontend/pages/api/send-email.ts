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

    // Create email HTML content
    const clientName = report.client_name || report.clientName || 'Your Business';
    const formattedInsights = formatInsights(report.insights);
    const formattedRecommendations = formatRecommendations(report.recommendations);

    const emailHtml = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>BenchBot Report for ${clientName}</title>
    <style>
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; 
            line-height: 1.6; 
            color: #333; 
            max-width: 600px; 
            margin: 0 auto; 
            padding: 20px; 
        }
        .header { 
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); 
            color: white; 
            padding: 30px; 
            border-radius: 10px; 
            text-align: center; 
            margin-bottom: 30px; 
        }
        .section { 
            background: #f8f9fa; 
            padding: 25px; 
            border-radius: 10px; 
            margin-bottom: 25px; 
            border-left: 4px solid #667eea; 
        }
        h2 { 
            color: #2d3748; 
            margin-top: 0; 
            border-bottom: 2px solid #e2e8f0; 
            padding-bottom: 10px; 
        }
        ul { 
            padding-left: 0; 
            list-style: none; 
        }
        li { 
            background: white; 
            padding: 15px; 
            margin: 10px 0; 
            border-radius: 8px; 
            border-left: 3px solid #667eea; 
            box-shadow: 0 2px 4px rgba(0,0,0,0.1); 
        }
        .footer { 
            text-align: center; 
            padding: 20px; 
            color: #666; 
            border-top: 1px solid #e2e8f0; 
            margin-top: 30px; 
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>📊 Marketing Performance Report</h1>
        <p>Generated for <strong>${clientName}</strong></p>
        <p style="opacity: 0.9; font-size: 0.9em;">Powered by BenchBot AI</p>
    </div>

    ${formattedInsights ? `
    <div class="section">
        <h2>🎯 Key Insights</h2>
        <ul><li>${formattedInsights}</li></ul>
    </div>` : ''}

    ${formattedRecommendations ? `
    <div class="section">
        <h2>🚀 Strategic Recommendations</h2>
        <ul><li>${formattedRecommendations}</li></ul>
    </div>` : ''}

    <div class="footer">
        <p><strong>BenchBot AI</strong> - From CSV to Client Report in 60 Seconds</p>
        <p style="font-size: 0.8em; color: #888;">This report was generated automatically using advanced AI analysis.</p>
    </div>
</body>
</html>`;

    // Generate PDF if report data is available
    let pdfBuffer = null;
    try {
      const pdfResponse = await fetch(`${process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : 'http://localhost:3000'}/api/generate-pdf-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report })
      });
      
      if (pdfResponse.ok) {
        pdfBuffer = await pdfResponse.arrayBuffer();
      }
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