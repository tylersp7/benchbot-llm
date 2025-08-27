import { NextApiRequest, NextApiResponse } from 'next';
import jsPDF from 'jspdf';

/**
 * Generate comprehensive PDF report for email attachment
 * 
 * REASONING:
 * Creates a full PDF report matching the website summary but with all sections
 * Designed for email attachment to provide complete client deliverable
 */

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const { report } = req.body;
    
    if (!report) {
      return res.status(400).json({ error: 'Report data required' });
    }

    // Create new PDF document
    const doc = new jsPDF();
    
    // Set up colors
    const primaryColor: [number, number, number] = [79, 70, 229]; // Indigo-600
    const textColor: [number, number, number] = [31, 41, 55]; // Gray-900
    const lightGray: [number, number, number] = [107, 114, 128]; // Gray-500
    const greenColor: [number, number, number] = [16, 185, 129]; // Green-500
    const redColor: [number, number, number] = [239, 68, 68]; // Red-500
    
    // Header
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.rect(0, 0, 210, 40, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.text('BenchBot Performance Report', 105, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.text(`${report.client_name || report.clientName || 'Client'} - ${new Date(report.generated_at || report.generatedAt || Date.now()).toLocaleDateString()}`, 105, 30, { align: 'center' });
    
    // Reset text color
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    
    let y = 50;
    
    // Executive Summary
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
    
    // Key Metrics
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Key Performance Metrics', 20, y);
    
    y += 10;
    doc.setFontSize(11);
    
    // Metrics table
    if (report.metrics) {
      const keyMetrics = ['Spend', 'Leads', 'Conversions', 'CPL', 'CPC', 'CTR', 'CVR'];
      
      // Table headers
      doc.setFont(undefined, 'bold');
      doc.setFillColor(249, 250, 251);
      doc.rect(20, y - 5, 170, 8, 'F');
      
      let x = 20;
      const colWidths = [40, 35, 35, 30, 30];
      const headers = ['Metric', 'Current', 'Previous', 'Change', 'Trend'];
      
      headers.forEach((header, i) => {
        doc.text(header, x + 2, y);
        x += colWidths[i];
      });
      
      y += 8;
      doc.setFont(undefined, 'normal');
      
      keyMetrics.forEach(metric => {
        const metricData = report.metrics[metric];
        if (!metricData) return;
        
        x = 20;
        
        // Metric name
        doc.text(metric, x + 2, y);
        x += colWidths[0];
        
        // Current value
        doc.text(String(metricData.current || 'N/A'), x + 2, y);
        x += colWidths[1];
        
        // Previous value
        doc.text(String(metricData.previous || 'N/A'), x + 2, y);
        x += colWidths[2];
        
        // Change percentage
        if (metricData.change_percent !== undefined) {
          const changeText = metricData.change_percent > 0 ? 
            `+${metricData.change_percent.toFixed(1)}%` : 
            `${metricData.change_percent.toFixed(1)}%`;
          
          if (metricData.change_percent > 0) {
            doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
          } else if (metricData.change_percent < 0) {
            doc.setTextColor(redColor[0], redColor[1], redColor[2]);
          }
          
          doc.text(changeText, x + 2, y);
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        }
        x += colWidths[3];
        
        // Trend indicator
        const trendText = metricData.trend === 'up' ? '↑' : 
                         metricData.trend === 'down' ? '↓' : '→';
        doc.text(trendText, x + 2, y);
        
        y += 7;
      });
      
      y += 10;
    }
    
    // Key Insights
    if (report.insights) {
      if (y > 250) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFontSize(16);
      doc.setFont(undefined, 'bold');
      doc.text('Key Insights', 20, y);
      
      y += 10;
      doc.setFontSize(11);
      doc.setFont(undefined, 'normal');
      
      if (Array.isArray(report.insights)) {
        report.insights.forEach((insight, index) => {
          const bulletText = `• ${insight}`;
          const lines = doc.splitTextToSize(bulletText, 170);
          doc.text(lines, 20, y);
          y += lines.length * 5 + 5;
        });
      } else if (typeof report.insights === 'string') {
        const lines = doc.splitTextToSize(report.insights, 170);
        doc.text(lines, 20, y);
        y += lines.length * 5;
      }
      
      y += 15;
    }
    
    // Recommendations
    if (report.recommendations) {
      if (y > 250) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFontSize(16);
      doc.setFont(undefined, 'bold');
      doc.text('Strategic Recommendations', 20, y);
      
      y += 10;
      doc.setFontSize(11);
      doc.setFont(undefined, 'normal');
      
      if (Array.isArray(report.recommendations)) {
        report.recommendations.forEach((rec, index) => {
          const recText = `${index + 1}. ${rec}`;
          const lines = doc.splitTextToSize(recText, 170);
          doc.text(lines, 20, y);
          y += lines.length * 5 + 5;
        });
      }
      
      y += 15;
    }
    
    // Data Quality & Notes
    if (report.data_warnings || report.analyst_notes) {
      if (y > 240) {
        doc.addPage();
        y = 20;
      }
      
      doc.setFontSize(16);
      doc.setFont(undefined, 'bold');
      doc.text('Additional Notes', 20, y);
      
      y += 10;
      doc.setFontSize(10);
      doc.setFont(undefined, 'normal');
      
      if (report.data_warnings && report.data_warnings.length > 0) {
        doc.setFont(undefined, 'bold');
        doc.text('Data Quality Notes:', 20, y);
        y += 7;
        doc.setFont(undefined, 'normal');
        
        report.data_warnings.forEach((warning: any) => {
          const warningText = `• ${warning.message}`;
          const lines = doc.splitTextToSize(warningText, 170);
          doc.text(lines, 22, y);
          y += lines.length * 4 + 3;
        });
        y += 5;
      }
      
      if (report.analyst_notes) {
        doc.setFont(undefined, 'bold');
        doc.text('Analyst Notes:', 20, y);
        y += 7;
        doc.setFont(undefined, 'normal');
        
        const notesLines = doc.splitTextToSize(report.analyst_notes, 170);
        doc.text(notesLines, 22, y);
        y += notesLines.length * 4;
      }
    }
    
    // Footer
    const footerY = 280;
    doc.setFontSize(10);
    doc.setTextColor(lightGray[0], lightGray[1], lightGray[2]);
    doc.text('BenchBot | AI-Powered Marketing Intelligence', 105, footerY, { align: 'center' });
    doc.text(`Report ID: ${report.report_id || report.reportId || 'N/A'}`, 105, footerY + 5, { align: 'center' });
    doc.text('Generated automatically in 60 seconds', 105, footerY + 10, { align: 'center' });
    
    // Convert to buffer
    const pdfOutput = doc.output('arraybuffer');
    const buffer = Buffer.from(pdfOutput);
    
    // Return PDF data
    return res.status(200).json({
      success: true,
      pdf: buffer.toString('base64'),
      filename: `${(report.client_name || report.clientName || 'Client').replace(/\s+/g, '_')}_Report_${new Date().toISOString().split('T')[0]}.pdf`
    });
    
  } catch (error) {
    console.error('PDF generation error:', error);
    return res.status(500).json({ error: 'Failed to generate PDF' });
  }
}