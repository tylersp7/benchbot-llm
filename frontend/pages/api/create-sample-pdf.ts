import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

/**
 * Create sample PDF using the actual PDF generation endpoint
 *
 * REASONING:
 * Uses the same generate-pdf-report endpoint with consistent sample data
 * to ensure perfect alignment between sample and actual reports
 */

// Consistent sample data that matches email format exactly
const SAMPLE_REPORT_DATA = {
  client_name: "Acme Testing",
  period: "This Week vs Last Week",
  generated_at: new Date("2024-12-15").toISOString(),
  report_id: "3f4c2d2a-7a49-4a9d-9e41-b9c3a9d0e9b2",
  metrics: {
    Spend: {
      current: "$12,450.00",
      previous: "$10,534.00",
      change_percent: 18.2,
      trend: "up",
    },
    Leads: {
      current: "287",
      previous: "202",
      change_percent: 42.1,
      trend: "up",
    },
    Conversions: {
      current: "68",
      previous: "48",
      change_percent: 41.7,
      trend: "up",
    },
    CPL: {
      current: "$43.38",
      previous: "$52.15",
      change_percent: -16.8,
      trend: "down",
    },
    CPC: {
      current: "$1.85",
      previous: "$2.12",
      change_percent: -12.7,
      trend: "down",
    },
    CPM: {
      current: "$8.45",
      previous: "$9.88",
      change_percent: -14.5,
      trend: "down",
    },
    CTR: {
      current: "2.45%",
      previous: "2.18%",
      change_percent: 12.4,
      trend: "up",
    },
    CVR: {
      current: "2.85%",
      previous: "2.61%",
      change_percent: 9.2,
      trend: "up",
    },
    Impressions: {
      current: "1473250",
      previous: "1065890",
      change_percent: 38.2,
      trend: "up",
    },
    Clicks: {
      current: "36095",
      previous: "23235",
      change_percent: 55.4,
      trend: "up",
    },
  },
  executive_summary:
    "This period shows strong overall performance with significant improvements in conversion efficiency. Total spend increased by 18% while maintaining cost efficiency, resulting in a 42% increase in total conversions. The strategic shift toward mobile-optimized campaigns has yielded exceptional results.",
  insights: [
    "Advertising spend increased by 18.2% this week, indicating expanded campaign reach with improved efficiency metrics",
    "Lead generation improved by 42.1% compared to last week, demonstrating highly effective campaign performance and optimization",
    "Cost per lead improved by 16.8%, indicating more efficient lead generation and better campaign targeting this week",
  ],
  recommendations: [
    "Continue monitoring current campaign performance and maintain successful strategies while expanding reach",
    "Scale successful campaigns gradually while testing new audience segments for additional growth opportunities",
  ],
};

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authContext = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(authContext, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });

    // Use the actual PDF generation endpoint with sample data
    const baseUrl = process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : process.env.NEXT_PUBLIC_APP_URL
        ? process.env.NEXT_PUBLIC_APP_URL
        : process.env.NODE_ENV === "production"
          ? "https://www.benchbotreporting.ai"
          : "http://localhost:3000";

    const pdfResponse = await fetch(`${baseUrl}/api/generate-pdf-report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ report: SAMPLE_REPORT_DATA }),
    });

    if (!pdfResponse.ok) {
      throw new Error(`PDF generation failed: ${pdfResponse.statusText}`);
    }

    const pdfData = await pdfResponse.json();
    const buffer = Buffer.from(pdfData.pdf, "base64");

    // Set headers for PDF download
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${pdfData.filename}"`
    );
    res.setHeader("Content-Length", buffer.length.toString());

    await logAudit({
      orgId: authContext.orgId,
      userId: authContext.userId,
      action: "report.sample",
      resource: "report",
      refId: SAMPLE_REPORT_DATA.report_id,
      meta: { format: "pdf_sample_proxy", filename: pdfData.filename },
    });

    return res.send(buffer);
  } catch (error) {
    console.error("Sample PDF generation error:", error);
    return res.status(500).json({ error: "Failed to generate sample PDF" });
  }
}

// Export the sample data for use in other components
export { SAMPLE_REPORT_DATA };
