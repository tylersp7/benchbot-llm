import type { NextApiRequest, NextApiResponse } from "next";
import jsPDF from "jspdf";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

/**
 * Generate a sample PDF report matching the actual email attachment format
 *
 * REASONING:
 * Server-side PDF generation for consistent sample report that matches
 * the exact format and data used in actual email PDF attachments
 * Uses jsPDF to create a professional PDF document with the same styling
 */

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  try {
    const authContext = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(
      {
        orgId: authContext.orgId,
        userId: authContext.userId,
        role: authContext.role,
      },
      "report",
      "download",
      { fallbackRoles: ["VIEWER"] }
    );

    // Create new PDF document
    const doc = new jsPDF();

    // Set up colors
    const primaryColor: [number, number, number] = [79, 70, 229]; // Indigo-600
    const textColor: [number, number, number] = [31, 41, 55]; // Gray-900
    const lightGray: [number, number, number] = [107, 114, 128]; // Gray-500

    // Header
    doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
    doc.rect(0, 0, 210, 40, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(24);
    doc.text("FunnelLIFT AI Performance Report", 105, 20, { align: "center" });
    doc.setFontSize(12);
    doc.text("Acme Testing - December 15, 2024", 105, 30, { align: "center" });

    // Reset text color
    doc.setTextColor(textColor[0], textColor[1], textColor[2]);

    // Executive Summary
    let y = 50;
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Executive Summary", 20, y);

    y += 10;
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");
    const summaryText =
      "This period shows strong overall performance with significant improvements in conversion efficiency. Total spend increased by 18% while maintaining cost efficiency, resulting in a 42% increase in total conversions. The strategic shift toward mobile-optimized campaigns has yielded exceptional results.";
    const summaryLines = doc.splitTextToSize(summaryText, 170);
    doc.text(summaryLines, 20, y);

    // Key Metrics
    y += summaryLines.length * 5 + 10;
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Key Performance Metrics", 20, y);

    y += 10;
    doc.setFontSize(11);

    // Metrics table - using same data as email format
    const metrics = [
      ["Metric", "Current", "Previous", "Change", "Trend"],
      ["Spend", "$12,450.00", "$10,534.00", "+18.2%", "↑"],
      ["Leads", "287", "202", "+42.1%", "↑"],
      ["Conversions", "68", "48", "+41.7%", "↑"],
      ["CPL", "$43.38", "$52.15", "-16.8%", "↓"],
      ["CTR", "2.45%", "2.18%", "+12.4%", "↑"],
      ["CVR", "2.85%", "2.61%", "+9.2%", "↑"],
    ];

    // Draw table headers
    doc.setFont("helvetica", "bold");
    doc.setFillColor(249, 250, 251);
    doc.rect(20, y - 5, 170, 8, "F");

    let x = 20;
    const colWidths = [40, 35, 35, 30, 30];
    metrics[0].forEach((header, i) => {
      doc.text(header, x + 2, y);
      x += colWidths[i];
    });

    // Draw table rows
    y += 8;
    doc.setFont("helvetica", "normal");
    for (let i = 1; i < metrics.length; i++) {
      x = 20;
      metrics[i].forEach((cell, j) => {
        // Color code the change column
        if (j === 3) {
          if (cell.includes("+")) {
            doc.setTextColor(16, 185, 129); // Green
          } else if (cell.includes("-")) {
            doc.setTextColor(239, 68, 68); // Red
          }
        }
        doc.text(cell, x + 2, y);
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        x += colWidths[j];
      });
      y += 7;
    }

    // Key Insights
    y += 10;
    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Key Insights", 20, y);

    y += 10;
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");

    const insights = [
      "Advertising spend increased by 18.2% this week, indicating expanded campaign reach with improved efficiency metrics",
      "Lead generation improved by 42.1% compared to last week, demonstrating highly effective campaign performance and optimization",
      "Cost per lead improved by 16.8%, indicating more efficient lead generation and better campaign targeting this week",
    ];

    insights.forEach(insight => {
      const bulletText = `• ${insight}`;
      const lines = doc.splitTextToSize(bulletText, 170);
      doc.text(lines, 20, y);
      y += lines.length * 5 + 5;
    });

    y += 15;

    // Strategic Recommendations
    if (y > 250) {
      doc.addPage();
      y = 20;
    }

    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("Strategic Recommendations", 20, y);

    y += 10;
    doc.setFontSize(11);
    doc.setFont("helvetica", "normal");

    const recommendations = [
      "Continue monitoring current campaign performance and maintain successful strategies while expanding reach",
      "Scale successful campaigns gradually while testing new audience segments for additional growth opportunities",
    ];

    recommendations.forEach((rec, index) => {
      const recText = `${index + 1}. ${rec}`;
      const lines = doc.splitTextToSize(recText, 170);
      doc.text(lines, 20, y);
      y += lines.length * 5 + 5;
    });

    y += 15;

    // Footer
    const footerY = 280;
    doc.setFontSize(10);
    doc.setTextColor(lightGray[0], lightGray[1], lightGray[2]);
    doc.text(
      "FunnelLIFT AI | AI-Powered Marketing Intelligence",
      105,
      footerY,
      {
        align: "center",
      }
    );
    doc.text(
      "Report ID: 3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
      105,
      footerY + 5,
      {
        align: "center",
      }
    );
    doc.text("Generated automatically in 60 seconds", 105, footerY + 10, {
      align: "center",
    });

    // Convert to buffer
    const pdfOutput = doc.output("arraybuffer");
    const buffer = Buffer.from(pdfOutput);

    // Set headers for PDF download
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Acme_Testing_Sample_Report.pdf"'
    );
    res.setHeader("Content-Length", buffer.length.toString());

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.sample",
      resource: "report",
      refId: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
      meta: { format: "pdf_sample_static" },
    });

    return res.send(buffer);
  } catch (error) {
    console.error("PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate PDF" });
  }
}
