import { NextApiRequest, NextApiResponse } from 'next';
import jsPDF from 'jspdf';

/**
 * Generate a sample PDF report
 * 
 * REASONING:
 * Server-side PDF generation for consistent sample report
 * Uses jsPDF to create a professional PDF document
 */

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // Create new PDF document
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
    doc.text('BenchBot Sample Report', 105, 20, { align: 'center' });
    doc.setFontSize(12);
    doc.text('Marketing Performance Analysis - December 2024', 105, 30, { align: 'center' });
    
    // Reset text color
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    
    // Executive Summary
    let y = 50;
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Executive Summary', 20, y);
    
    y += 10;
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    const summaryText = 'This period shows strong overall performance with significant improvements in conversion efficiency. Total spend increased by 18% while maintaining cost efficiency, resulting in a 42% increase in total conversions. The strategic shift toward mobile-optimized campaigns has yielded exceptional results.';
    const summaryLines = doc.splitTextToSize(summaryText, 170);
    doc.text(summaryLines, 20, y);
    
    // Key Metrics
    y += summaryLines.length * 5 + 10;
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Key Performance Metrics', 20, y);
    
    y += 10;
    doc.setFontSize(11);
    
    // Metrics table
    const metrics = [
      ['Metric', 'Current', 'Previous', 'Change'],
      ['Total Spend', '$12,450', '$10,534', '+18.2%'],
      ['Leads Generated', '287', '202', '+42.3%'],
      ['Cost Per Lead', '$43.38', '$35.55', '+22.1%'],
      ['Conversion Rate', '2.4%', '1.8%', '+0.6pp']
    ];
    
    // Draw table headers
    doc.setFont(undefined, 'bold');
    doc.setFillColor(249, 250, 251);
    doc.rect(20, y - 5, 170, 8, 'F');
    
    let x = 20;
    const colWidths = [50, 40, 40, 40];
    metrics[0].forEach((header, i) => {
      doc.text(header, x + 2, y);
      x += colWidths[i];
    });
    
    // Draw table rows
    y += 8;
    doc.setFont(undefined, 'normal');
    for (let i = 1; i < metrics.length; i++) {
      x = 20;
      metrics[i].forEach((cell, j) => {
        // Color code the change column
        if (j === 3) {
          if (cell.includes('+')) {
            doc.setTextColor(16, 185, 129); // Green
          } else if (cell.includes('-')) {
            doc.setTextColor(239, 68, 68); // Red
          }
        }
        doc.text(cell, x + 2, y);
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        x += colWidths[j];
      });
      y += 7;
    }
    
    // Channel Performance
    y += 10;
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Channel Performance Analysis', 20, y);
    
    y += 10;
    doc.setFontSize(12);
    doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.text('Meta Ads (Facebook/Instagram)', 20, y);
    
    y += 7;
    doc.setFontSize(11);
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.setFont(undefined, 'normal');
    const metaPoints = [
      '• Generated 165 leads at $38.50 CPL (15% below target)',
      '• Instagram Stories showing 3.2% CTR, exceeding benchmark by 60%',
      '• Lookalike audiences performing 40% better than interest targeting'
    ];
    
    metaPoints.forEach(point => {
      const lines = doc.splitTextToSize(point, 170);
      doc.text(lines, 20, y);
      y += lines.length * 5;
    });
    
    // Key Insights
    y += 10;
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Key Insights & Opportunities', 20, y);
    
    y += 10;
    doc.setFillColor(254, 243, 199); // Yellow background
    doc.rect(20, y - 5, 170, 25, 'F');
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    
    const insight = 'Mobile traffic converts at 3.8% vs desktop at 1.4%, but receives only 35% of total budget allocation. This represents a significant optimization opportunity.';
    const insightLines = doc.splitTextToSize(insight, 165);
    doc.text(insightLines, 22, y);
    
    // Recommendations
    y += 35;
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Strategic Recommendations', 20, y);
    
    y += 10;
    doc.setFontSize(12);
    doc.setTextColor(16, 185, 129);
    doc.text('Immediate Actions (This Week)', 20, y);
    
    y += 7;
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);
    doc.setFontSize(11);
    doc.setFont(undefined, 'normal');
    
    const recommendations = [
      '1. Shift 20% of desktop budget to mobile campaigns',
      '2. Implement dayparting on Google Ads (6 PM - 10 PM)',
      '3. Scale "Summer Sale - Video 3" creative to all ad sets'
    ];
    
    recommendations.forEach(rec => {
      doc.text(rec, 20, y);
      y += 7;
    });
    
    // Footer
    if (y > 270) {
      doc.addPage();
      y = 20;
    } else {
      y = 270;
    }
    
    doc.setFontSize(10);
    doc.setTextColor(lightGray[0], lightGray[1], lightGray[2]);
    doc.text('BenchBot | AI-Powered Marketing Intelligence', 105, y, { align: 'center' });
    doc.text('Generated automatically in 60 seconds', 105, y + 5, { align: 'center' });
    
    // Convert to buffer
    const pdfOutput = doc.output('arraybuffer');
    const buffer = Buffer.from(pdfOutput);
    
    // Set headers for PDF download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="BenchBot_Sample_Report.pdf"');
    res.setHeader('Content-Length', buffer.length.toString());
    
    return res.send(buffer);
    
  } catch (error) {
    console.error('PDF generation error:', error);
    return res.status(500).json({ error: 'Failed to generate PDF' });
  }
}