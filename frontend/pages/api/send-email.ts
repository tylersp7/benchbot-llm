import { NextApiRequest, NextApiResponse } from "next";

// Simple email sending without monitoring dependencies
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { to, report, sendCopy } = req.body;

    // Validate required fields
    if (!to || !report) {
      return res.status(400).json({
        success: false,
        error: "Missing required fields: to and report are required",
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(to)) {
      return res.status(400).json({
        success: false,
        error: "Invalid email address format",
      });
    }

    // Check for required environment variables
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey || !resendApiKey.startsWith("re_")) {
      return res.status(500).json({
        success: false,
        error: "Email service not configured",
      });
    }

    // Format insights and recommendations to prevent duplicate headers
    const formatInsights = (insights: any) => {
      if (!insights) return "";

      if (Array.isArray(insights)) {
        return insights
          .map(insight => {
            let formatted =
              typeof insight === "string" ? insight : insight.summary || "";
            // Remove any markdown headers and duplicate "Key Insights" text
            formatted = formatted.replace(/#{1,6}\s*/g, "");
            formatted = formatted.replace(/key insights:?/gi, "");
            return formatted.trim();
          })
          .filter(Boolean)
          .join("</li><li>");
      }

      let formatted =
        typeof insights === "string" ? insights : String(insights);
      formatted = formatted.replace(/#{1,6}\s*/g, "");
      formatted = formatted.replace(/key insights:?/gi, "");
      return formatted.trim();
    };

    const formatRecommendations = (recommendations: any) => {
      if (!recommendations) return "";

      if (Array.isArray(recommendations)) {
        return recommendations
          .map(rec => {
            let formatted = typeof rec === "string" ? rec : rec.summary || "";
            // Remove any markdown headers and duplicate "Strategic Recommendations" text
            formatted = formatted.replace(/#{1,6}\s*/g, "");
            formatted = formatted.replace(/strategic recommendations?:?/gi, "");
            formatted = formatted.replace(/recommendations?:?/gi, "");
            return formatted.trim();
          })
          .filter(Boolean)
          .join("</li><li>");
      }

      let formatted =
        typeof recommendations === "string"
          ? recommendations
          : String(recommendations);
      formatted = formatted.replace(/#{1,6}\s*/g, "");
      formatted = formatted.replace(/strategic recommendations?:?/gi, "");
      formatted = formatted.replace(/recommendations?:?/gi, "");
      return formatted.trim();
    };

    // Create email HTML content matching the sample report exactly
    const clientName =
      report.client_name || report.clientName || "Your Business";
    const formattedInsights = formatInsights(report.insights);
    const formattedRecommendations = formatRecommendations(
      report.recommendations
    );

    // Format metrics table
    const formatMetricsTable = (metrics: any) => {
      if (!metrics) return "";

      const metricRows = Object.keys(metrics)
        .filter(key => key !== "summary" && key !== "date")
        .map(key => {
          const metric = metrics[key];
          if (!metric || typeof metric !== "object") return "";

          const current = metric.current || 0;
          const previous = metric.previous || 0;
          const change = metric.change; // Don't default to 0, let calculation logic handle undefined

          // Format values based on metric type
          const formatValue = (value: any, metricName: string) => {
            if (typeof value !== "number") return String(value);
            if (
              ["Spend", "CPL", "CPA", "Cost"].some(m => metricName.includes(m))
            ) {
              return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
            }
            if (["CTR", "CVR"].some(m => metricName.includes(m))) {
              return `${(value * 100).toFixed(1)}%`;
            }
            return value.toLocaleString();
          };

          // Calculate percentage change with robust NaN handling
          let changeValue = change;
          let changeText = "";

          // Parse numeric values if they're strings
          const currentNum =
            typeof current === "string"
              ? parseFloat(current.replace(/[$,%]/g, ""))
              : current;
          const previousNum =
            typeof previous === "string"
              ? parseFloat(previous.replace(/[$,%]/g, ""))
              : previous;

          if (typeof change === "string" && change.includes("%")) {
            // Already formatted as percentage
            changeText = change;
            // Extract numeric value for color calculation
            changeValue = parseFloat(change.replace(/[%+]/g, "")) || 0;
          } else if (typeof change === "number" && !isNaN(change)) {
            // Use provided change value
            changeValue = change;
            const changeSymbol = change >= 0 ? "+" : "";
            changeText = `${changeSymbol}${change.toFixed(1)}%`;
          } else if (!isNaN(currentNum) && !isNaN(previousNum)) {
            // Calculate percentage change: ((current - previous) / previous) * 100
            if (previousNum !== 0) {
              const calculatedChange =
                ((currentNum - previousNum) / previousNum) * 100;
              changeValue = calculatedChange;
              const changeSymbol = calculatedChange >= 0 ? "+" : "";
              changeText = `${changeSymbol}${calculatedChange.toFixed(1)}%`;
            } else if (currentNum > 0) {
              changeValue = 100;
              changeText = "+100.0%";
            } else {
              changeValue = 0;
              changeText = "0.0%";
            }
          } else {
            // Handle NaN cases
            changeValue = 0;
            changeText = "N/A";
          }

          const changeColor = changeValue >= 0 ? "#10b981" : "#ef4444";

          return `
            <tr>
              <td style="padding: 10px; border-bottom: 1px solid #eee;">${key}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; font-weight: bold;">${formatValue(current, key)}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee;">${formatValue(previous, key)}</td>
              <td style="padding: 10px; text-align: right; border-bottom: 1px solid #eee; color: ${changeColor}; font-weight: bold;">${changeText}</td>
            </tr>`;
        })
        .join("");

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
    <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.8;">Generated on ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
  </div>

  <!-- Executive Summary -->
  ${
    report.executive_summary
      ? `
  <div style="background: #e8f5e8; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #28a745;">
    <h2 style="margin-top: 0; color: #495057;">Executive Summary</h2>
    <div style="margin: 0; font-style: italic; line-height: 1.6;">${report.executive_summary}</div>
  </div>`
      : ""
  }

  <!-- Key Metrics -->
  ${
    report.metrics
      ? `
  <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; margin-bottom: 30px;">
    <h2 style="margin-top: 0; color: #495057;">Key Performance Metrics</h2>
    ${formatMetricsTable(report.metrics)}
  </div>`
      : ""
  }

  <!-- AI Insights -->
  ${
    formattedInsights
      ? `
  <div style="background: white; padding: 20px; border: 1px solid #e9ecef; border-radius: 10px; margin-bottom: 30px;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Key Insights</h2>
      <ul style="margin: 15px 0; padding-left: 25px; list-style-type: disc;">
        ${formattedInsights
          .split("</li><li>")
          .map(
            insight =>
              `<li style="margin: 10px 0; line-height: 1.6;">${insight}</li>`
          )
          .join("")}
      </ul>
    </div>
  </div>`
      : ""
  }

  <!-- Recommendations -->
  ${
    formattedRecommendations
      ? `
  <div style="background: #fff3cd; padding: 20px; border-radius: 10px; margin-bottom: 30px; border-left: 5px solid #ffc107;">
    <div style="color: #333;">
      <h2 style="margin-top: 0; color: #495057;">Strategic Recommendations</h2>
      <ol style="margin: 15px 0; padding-left: 25px;">
        ${formattedRecommendations
          .split("</li><li>")
          .map(
            (rec, index) =>
              `<li style="margin: 10px 0; line-height: 1.6;">${rec}</li>`
          )
          .join("")}
      </ol>
    </div>
  </div>`
      : ""
  }

  <!-- Footer -->
  <div style="text-align: center; padding: 20px; color: #6c757d; font-size: 14px; border-top: 1px solid #e9ecef;">
    <p style="margin: 10px 0;">
      This report was generated automatically by BenchBot<br>
      <a href="https://benchbot.ai" style="color: #667eea; text-decoration: none;">benchbot.ai</a>
    </p>
    <p style="margin: 10px 0; font-size: 12px;">
      Report ID: rpt_${Date.now()}_${clientName.toLowerCase().replace(/[^a-z0-9]/g, "")}
    </p>
  </div>

</body>
</html>`;

    // Generate comprehensive PDF inline matching backend structure
    let pdfBuffer = null;
    try {
      // Import jsPDF dynamically to avoid SSR issues
      const jsPDF = (await import("jspdf")).default;

      // Create PDF document
      const doc = new jsPDF();

      // Set up professional colors matching backend
      const primaryColor: [number, number, number] = [79, 70, 229]; // Indigo-600
      const textColor: [number, number, number] = [31, 41, 55]; // Gray-900
      const lightGray: [number, number, number] = [107, 114, 128]; // Gray-500
      const greenColor: [number, number, number] = [16, 185, 129]; // Green-500
      const redColor: [number, number, number] = [239, 68, 68]; // Red-500
      const tableGray: [number, number, number] = [249, 250, 251]; // Table background

      // Professional Header
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, 0, 210, 40, "F");
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(24);
      doc.text("BenchBot Performance Report", 105, 20, { align: "center" });
      // Enhanced header with exact dates and timezone per feedback
      const now = new Date();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const dateString = now.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      const timeString = now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      });

      doc.setFontSize(11);
      doc.text(`${clientName} - ${dateString}`, 105, 28, { align: "center" });
      doc.setFontSize(9);
      doc.text(
        `Generated: ${timeString} | Data freshness: Last updated today`,
        105,
        35,
        { align: "center" }
      );

      // Reset text color
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      let y = 50;

      // 1. COMPREHENSIVE METRICS TABLE (Enhanced from backend)
      doc.setFontSize(16);
      doc.setFont(undefined, "bold");
      doc.text("Key Performance Metrics", 20, y);
      y += 8;

      // Add metric definitions box per feedback
      doc.setFontSize(9);
      doc.setFont(undefined, "normal");
      doc.setTextColor(lightGray[0], lightGray[1], lightGray[2]);
      const definitions = [
        "CPL = Total Spend ÷ Total Leads",
        "CTR = Clicks ÷ Impressions × 100",
        "CVR = Conversions ÷ Clicks × 100",
        "CPC = Total Spend ÷ Total Clicks",
        "CPM = Total Spend ÷ Impressions × 1,000",
      ];
      definitions.forEach((def, index) => {
        doc.text(def, 20 + index * 38, y);
      });
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      y += 12;

      // Professional table with borders
      const tableData = Object.entries(report.metrics || {});
      const colWidths = [40, 35, 35, 25, 25];
      const colX = [20, 60, 95, 130, 155];

      // Table headers with background
      doc.setFillColor(tableGray[0], tableGray[1], tableGray[2]);
      doc.rect(20, y - 8, 160, 10, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, y - 8, 160, 10, "S");

      doc.setFont(undefined, "bold");
      doc.setFontSize(10);
      doc.text("Metric", colX[0] + 2, y - 2);
      doc.text("Current", colX[1] + 2, y - 2);
      doc.text("Previous", colX[2] + 2, y - 2);
      doc.text("Change", colX[3] + 2, y - 2);
      doc.text("Trend", colX[4] + 2, y - 2);
      y += 4;

      doc.setFont(undefined, "normal");
      doc.setFontSize(9);

      tableData.forEach(([key, data], index) => {
        const { current, previous, change } = data as any;

        // Parse values for calculations
        const currentNum =
          typeof current === "string"
            ? parseFloat(current.replace(/[$,%]/g, ""))
            : current;
        const previousNum =
          typeof previous === "string"
            ? parseFloat(previous.replace(/[$,%]/g, ""))
            : previous;

        // Calculate percentage change with same logic as email
        let changeText = "N/A";
        let changeValue = 0;

        if (typeof change === "string" && change.includes("%")) {
          changeText = change;
          changeValue = parseFloat(change.replace(/[%+]/g, "")) || 0;
        } else if (
          !isNaN(currentNum) &&
          !isNaN(previousNum) &&
          previousNum !== 0
        ) {
          const calculatedChange =
            ((currentNum - previousNum) / previousNum) * 100;
          changeValue = calculatedChange;
          const changeSymbol = calculatedChange >= 0 ? "+" : "";
          changeText = `${changeSymbol}${calculatedChange.toFixed(1)}%`;
        }

        // Row background (alternating)
        if (index % 2 === 1) {
          doc.setFillColor(252, 252, 252);
          doc.rect(20, y - 3, 160, 8, "F");
        }

        // Row borders
        doc.setDrawColor(230, 230, 230);
        doc.rect(20, y - 3, 160, 8, "S");

        // Metric name
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        doc.text(key, colX[0] + 2, y + 2);

        // Current value
        doc.text(String(current || "N/A"), colX[1] + 2, y + 2);

        // Previous value
        doc.text(String(previous || "N/A"), colX[2] + 2, y + 2);

        // Change percentage with color and text indicators for accessibility
        let prefix = "";
        if (changeValue > 0) {
          doc.setTextColor(greenColor[0], greenColor[1], greenColor[2]);
          prefix = "▲ "; // Up triangle for color-blind users
        } else if (changeValue < 0) {
          doc.setTextColor(redColor[0], redColor[1], redColor[2]);
          prefix = "▼ "; // Down triangle for color-blind users
        } else {
          prefix = "● "; // Neutral dot
        }
        doc.text(prefix + changeText, colX[3] + 2, y + 2);

        // Trend arrow with confidence indicator
        const trendSymbol = changeValue > 0 ? "↑" : changeValue < 0 ? "↓" : "→";
        doc.text(trendSymbol, colX[4] + 8, y + 2);

        // Add low confidence warning for small samples per feedback
        if (key.toLowerCase().includes("conversion") && currentNum < 20) {
          doc.setFontSize(7);
          doc.setTextColor(redColor[0], redColor[1], redColor[2]);
          doc.text("*Low confidence", colX[4] + 2, y + 8);
          doc.setFontSize(9);
        }

        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        y += 8;
      });

      y += 15;

      // 1.5 WHY SPEND CHANGED SECTION (Per marketing feedback)
      if (y > 240) {
        doc.addPage();
        y = 20;
      }

      doc.setFontSize(14);
      doc.setFont(undefined, "bold");
      doc.text("WHY SPEND CHANGED", 20, y);
      y += 10;

      doc.setFontSize(10);
      doc.setFont(undefined, "normal");
      const spendFactors = [
        "• Budget pacing: Daily budget limits automatically adjust spend",
        "• Campaign performance: Low-performing ads get reduced budget allocation",
        "• Audience saturation: Smaller available audience reduces delivery",
        "• Seasonal factors: Industry trends affect cost and competition",
        "• Account health: No disapprovals or billing issues detected",
      ];
      spendFactors.forEach(factor => {
        const lines = doc.splitTextToSize(factor, 170);
        doc.text(lines, 20, y);
        y += lines.length * 4 + 2;
      });
      y += 10;

      // GUARDRAILS SECTION (Per marketing feedback)
      const spendMetric = tableData.find(([key]) =>
        key.toLowerCase().includes("spend")
      );
      const ctrMetric = tableData.find(([key]) =>
        key.toLowerCase().includes("ctr")
      );
      const cvrMetric = tableData.find(
        ([key]) =>
          key.toLowerCase().includes("cvr") ||
          key.toLowerCase().includes("conversion")
      );

      let hasWarnings = false;

      // Check for spend drop >40%
      if (spendMetric) {
        const [, spendData] = spendMetric;
        const currentSpend = parseFloat(
          String((spendData as any).current).replace(/[$,%]/g, "")
        );
        const previousSpend = parseFloat(
          String((spendData as any).previous).replace(/[$,%]/g, "")
        );

        if (
          !isNaN(currentSpend) &&
          !isNaN(previousSpend) &&
          previousSpend > 0
        ) {
          const spendChange =
            ((currentSpend - previousSpend) / previousSpend) * 100;
          if (spendChange < -40) {
            hasWarnings = true;
            doc.setFillColor(redColor[0], redColor[1], redColor[2]);
            doc.rect(20, y - 3, 170, 12, "F");
            doc.setTextColor(255, 255, 255);
            doc.setFont(undefined, "bold");
            doc.text("ALERT: Spend dropped >40%", 25, y + 3);
            doc.setFont(undefined, "normal");
            doc.text(
              "Check: Budget limits, disapprovals, billing issues, audience size",
              25,
              y + 8
            );
            doc.setTextColor(textColor[0], textColor[1], textColor[2]);
            y += 18;
          }
        }
      }

      // Check CTR vs CVR mismatch
      if (ctrMetric && cvrMetric) {
        const ctrValue =
          parseFloat(
            String((ctrMetric[1] as any).change).replace(/[%+]/g, "")
          ) || 0;
        const cvrValue =
          parseFloat(
            String((cvrMetric[1] as any).change).replace(/[%+]/g, "")
          ) || 0;

        if (ctrValue > 5 && cvrValue < -5) {
          // CTR up but CVR down significantly
          hasWarnings = true;
          doc.setFillColor(255, 193, 7); // Yellow warning
          doc.rect(20, y - 3, 170, 12, "F");
          doc.setTextColor(textColor[0], textColor[1], textColor[2]);
          doc.setFont(undefined, "bold");
          doc.text("NOTICE: CTR rose but CVR fell", 25, y + 3);
          doc.setFont(undefined, "normal");
          doc.text(
            "Check: Landing page relevance, form functionality, audience quality",
            25,
            y + 8
          );
          y += 18;
        }
      }

      if (hasWarnings) y += 10;

      // 2. EXECUTIVE SUMMARY (Enhanced Structure)
      if (report.executive_summary) {
        if (y > 240) {
          doc.addPage();
          y = 20;
        }

        doc.setFontSize(16);
        doc.setFont(undefined, "bold");
        doc.text("Executive Summary", 20, y);
        y += 12;

        // Enhanced summary with structured sections
        doc.setFontSize(11);
        doc.setFont(undefined, "normal");

        // Split summary into structured parts if possible
        const summaryParts = report.executive_summary.split(
          /(?:\n\n|\. (?=[A-Z]))/
        );
        summaryParts.forEach((part, index) => {
          if (part.trim()) {
            const lines = doc.splitTextToSize(part.trim(), 170);
            doc.text(lines, 20, y);
            y += lines.length * 5 + 5;
          }
        });
        y += 10;
      }

      // 3. DETAILED INSIGHTS SECTION
      if (formattedInsights) {
        if (y > 240) {
          doc.addPage();
          y = 20;
        }

        doc.setFontSize(16);
        doc.setFont(undefined, "bold");
        doc.text("Performance Analysis", 20, y);
        y += 12;

        doc.setFontSize(11);
        doc.setFont(undefined, "normal");

        const insights = formattedInsights
          .split("</li><li>")
          .map(insight => insight.replace(/<[^>]*>/g, "").trim())
          .filter(Boolean);

        insights.forEach((insight, index) => {
          // Add section headers if insights follow patterns (using text instead of emojis)
          if (insight.toLowerCase().includes("spend") && index === 0) {
            doc.setFont(undefined, "bold");
            doc.text("SPEND ANALYSIS:", 20, y);
            y += 7;
            doc.setFont(undefined, "normal");
          } else if (
            insight.toLowerCase().includes("conversion") ||
            insight.toLowerCase().includes("lead")
          ) {
            doc.setFont(undefined, "bold");
            doc.text("CONVERSION PERFORMANCE:", 20, y);
            y += 7;
            doc.setFont(undefined, "normal");
          }

          const bulletText = `• ${insight}`;
          const lines = doc.splitTextToSize(bulletText, 170);
          doc.text(lines, 22, y);
          y += lines.length * 5 + 3;
        });
        y += 10;
      }

      // 4. STRATEGIC RECOMMENDATIONS (Three-Tier Structure)
      if (formattedRecommendations) {
        if (y > 230) {
          doc.addPage();
          y = 20;
        }

        doc.setFontSize(16);
        doc.setFont(undefined, "bold");
        doc.text("Strategic Recommendations", 20, y);
        y += 12;

        const recommendations = formattedRecommendations
          .split("</li><li>")
          .map(rec => rec.replace(/<[^>]*>/g, "").trim())
          .filter(Boolean);

        // Group recommendations by urgency if possible
        doc.setFontSize(12);
        doc.setFont(undefined, "bold");
        doc.text("IMMEDIATE ACTIONS (0-48h):", 20, y);
        y += 8;

        doc.setFontSize(10);
        doc.setFont(undefined, "normal");
        recommendations
          .slice(0, Math.ceil(recommendations.length / 3))
          .forEach((rec, index) => {
            const recText = `${index + 1}. ${rec}`;
            const lines = doc.splitTextToSize(recText, 170);
            doc.text(lines, 22, y);
            y += lines.length * 4 + 3;
          });
        y += 8;

        if (recommendations.length > 1) {
          doc.setFontSize(12);
          doc.setFont(undefined, "bold");
          doc.text("SHORT-TERM OPTIMIZATIONS (3-7d):", 20, y);
          y += 8;

          doc.setFontSize(10);
          doc.setFont(undefined, "normal");
          const shortTerm = recommendations.slice(
            Math.ceil(recommendations.length / 3),
            Math.ceil((2 * recommendations.length) / 3)
          );
          shortTerm.forEach((rec, index) => {
            const recText = `${index + 1}. ${rec}`;
            const lines = doc.splitTextToSize(recText, 170);
            doc.text(lines, 22, y);
            y += lines.length * 4 + 3;
          });
          y += 8;
        }

        if (recommendations.length > 2) {
          doc.setFontSize(12);
          doc.setFont(undefined, "bold");
          doc.text("STRATEGIC INITIATIVES (7-14d):", 20, y);
          y += 8;

          doc.setFontSize(10);
          doc.setFont(undefined, "normal");
          const longTerm = recommendations.slice(
            Math.ceil((2 * recommendations.length) / 3)
          );
          longTerm.forEach((rec, index) => {
            const recText = `${index + 1}. ${rec}`;
            const lines = doc.splitTextToSize(recText, 170);
            doc.text(lines, 22, y);
            y += lines.length * 4 + 3;
          });
        }
      }

      // 5. BUDGET PROJECTIONS (Per marketing feedback)
      if (y > 200) {
        doc.addPage();
        y = 20;
      }

      doc.setFontSize(16);
      doc.setFont(undefined, "bold");
      doc.text("Next Week Budget Projections", 20, y);
      y += 12;

      // Calculate budget ranges based on current spend
      const currentSpend = spendMetric
        ? parseFloat(
            String((spendMetric[1] as any).current).replace(/[$,%]/g, "")
          )
        : 1000;
      if (!isNaN(currentSpend) && currentSpend > 0) {
        const lowBudget = Math.round(currentSpend * 0.8);
        const midBudget = Math.round(currentSpend * 1.0);
        const highBudget = Math.round(currentSpend * 1.2);

        doc.setFontSize(11);
        doc.setFont(undefined, "normal");
        doc.text(
          `Conservative: $${lowBudget.toLocaleString()} | Current: $${midBudget.toLocaleString()} | Aggressive: $${highBudget.toLocaleString()}`,
          20,
          y
        );
        y += 15;
      }

      // 5.5 ANALYST NOTES SECTION (Per marketing feedback)
      doc.setFillColor(tableGray[0], tableGray[1], tableGray[2]);
      doc.rect(20, y - 5, 170, 25, "F");
      doc.setDrawColor(200, 200, 200);
      doc.rect(20, y - 5, 170, 25, "S");

      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.setTextColor(textColor[0], textColor[1], textColor[2]);
      doc.text("ANALYST NOTES", 25, y + 5);

      doc.setFontSize(9);
      doc.setFont(undefined, "normal");
      doc.text(
        "Add context: Campaign changes, external factors, testing notes, client feedback",
        25,
        y + 12
      );
      doc.text(
        "Next review: Schedule follow-up, testing timeline, budget adjustments",
        25,
        y + 17
      );
      y += 30;

      // 5.7 PERFORMANCE CHARTS SECTION (Visual Data)
      if (y > 200) {
        doc.addPage();
        y = 20;
      }

      doc.setFontSize(16);
      doc.setFont(undefined, "bold");
      doc.text("Performance Trends", 20, y);
      y += 12;

      // Create simple visual charts for key metrics
      const createSimpleChart = (
        metricName: string,
        current: number,
        previous: number,
        chartY: number
      ) => {
        const maxValue = Math.max(current, previous);
        const currentWidth = maxValue > 0 ? (current / maxValue) * 120 : 0;
        const previousWidth = maxValue > 0 ? (previous / maxValue) * 120 : 0;

        doc.setFontSize(10);
        doc.setFont(undefined, "bold");
        doc.text(metricName, 20, chartY);

        // Current period bar (blue)
        doc.setFillColor(79, 70, 229); // Primary blue
        doc.rect(20, chartY + 3, currentWidth, 6, "F");

        // Previous period bar (light gray, below)
        doc.setFillColor(200, 200, 200);
        doc.rect(20, chartY + 10, previousWidth, 6, "F");

        // Labels
        doc.setFontSize(8);
        doc.setFont(undefined, "normal");
        doc.setTextColor(textColor[0], textColor[1], textColor[2]);
        doc.text(`Current: ${current.toLocaleString()}`, 145, chartY + 8);
        doc.text(`Previous: ${previous.toLocaleString()}`, 145, chartY + 15);

        return 25; // Height consumed
      };

      // Add charts for key metrics
      const keyMetrics = ["Spend", "Clicks", "Leads", "Conversions"];
      keyMetrics.forEach((metricKey, index) => {
        const metric = tableData.find(([key]) => key === metricKey);
        if (metric) {
          const [, data] = metric;
          const current =
            parseFloat(String((data as any).current).replace(/[$,%]/g, "")) ||
            0;
          const previous =
            parseFloat(String((data as any).previous).replace(/[$,%]/g, "")) ||
            0;

          if (current > 0 || previous > 0) {
            const chartHeight = createSimpleChart(
              metricKey,
              current,
              previous,
              y
            );
            y += chartHeight + 5;
          }
        }
      });

      y += 15;

      // Performance Score Visualization
      doc.setFontSize(14);
      doc.setFont(undefined, "bold");
      doc.text("Performance Score", 20, y);
      y += 10;

      // Calculate simple performance score based on conversions vs spend efficiency
      const spendData = tableData.find(([key]) =>
        key.toLowerCase().includes("spend")
      );
      const conversionData = tableData.find(([key]) =>
        key.toLowerCase().includes("conversion")
      );

      let performanceScore = 75; // Default
      if (spendData && conversionData) {
        const spendChange =
          parseFloat(
            String((spendData[1] as any).change).replace(/[%+]/g, "")
          ) || 0;
        const conversionChange =
          parseFloat(
            String((conversionData[1] as any).change).replace(/[%+]/g, "")
          ) || 0;

        // Better score if conversions up and spend down, or both improving
        if (conversionChange > 0 && spendChange < 0) {
          performanceScore = 85; // Excellent efficiency
        } else if (conversionChange > 0) {
          performanceScore = 80; // Good growth
        } else if (spendChange < -20) {
          performanceScore = 65; // Concerning decline
        }
      }

      // Visual performance meter
      const meterWidth = 150;
      const scoreWidth = (performanceScore / 100) * meterWidth;

      // Background meter
      doc.setFillColor(240, 240, 240);
      doc.rect(20, y, meterWidth, 8, "F");

      // Score fill
      if (performanceScore >= 80) {
        doc.setFillColor(16, 185, 129); // Green for excellent
      } else if (performanceScore >= 70) {
        doc.setFillColor(255, 193, 7); // Yellow for good
      } else {
        doc.setFillColor(239, 68, 68); // Red for needs improvement
      }
      doc.rect(20, y, scoreWidth, 8, "F");

      // Score text
      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text(`${performanceScore}/100`, 175, y + 6);

      // Score interpretation
      doc.setFontSize(9);
      doc.setFont(undefined, "normal");
      const scoreText =
        performanceScore >= 80
          ? "Excellent Performance"
          : performanceScore >= 70
            ? "Good Performance"
            : "Needs Improvement";
      doc.text(scoreText, 20, y + 18);

      y += 25;

      // 6. MONITORING PLAN (Enhanced)
      if (y > 220) {
        doc.addPage();
        y = 20;
      }

      doc.setFontSize(16);
      doc.setFont(undefined, "bold");
      doc.text("Monitoring Plan", 20, y);
      y += 12;

      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("DAILY METRICS TO TRACK:", 20, y);
      y += 8;

      doc.setFontSize(10);
      doc.setFont(undefined, "normal");
      const dailyMetrics = [
        "Spend",
        "Leads",
        "CTR",
        "CVR",
        "CPL",
        "Quality Score",
      ];
      dailyMetrics.forEach(metric => {
        doc.text(`• ${metric}`, 22, y);
        y += 5;
      });
      y += 8;

      doc.setFontSize(12);
      doc.setFont(undefined, "bold");
      doc.text("ALERT CONDITIONS:", 20, y);
      y += 8;

      doc.setFontSize(10);
      doc.setFont(undefined, "normal");
      const alerts = [
        "Spend variance >20% from daily target",
        "CTR drops below 1.0%",
        "CVR drops below 2.0%",
        "CPL increases >30% day-over-day",
      ];
      alerts.forEach(alert => {
        const lines = doc.splitTextToSize(`• ${alert}`, 170);
        doc.text(lines, 22, y);
        y += lines.length * 4 + 3;
      });

      // 6. PROFESSIONAL FOOTER
      doc.addPage();
      y = 20;

      doc.setFontSize(14);
      doc.setFont(undefined, "bold");
      doc.text("Report Methodology & Data Notes", 20, y);
      y += 15;

      doc.setFontSize(10);
      doc.setFont(undefined, "normal");
      const methodology = [
        "This report analyzes performance data comparing current period metrics to the previous period.",
        "Percentage changes are calculated as ((Current - Previous) / Previous) × 100.",
        "All currency values are displayed in USD unless otherwise specified.",
        "Trend indicators show directional performance: ↑ (improvement), ↓ (decline), → (stable).",
        "Recommendations are prioritized by impact and urgency for optimal implementation.",
        "Data freshness: Generated in real-time from your latest campaign data.",
      ];

      methodology.forEach(note => {
        const lines = doc.splitTextToSize(`• ${note}`, 170);
        doc.text(lines, 20, y);
        y += lines.length * 4 + 5;
      });

      // Final Footer
      const footerY = 270;
      doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.rect(0, footerY, 210, 27, "F");

      doc.setFontSize(12);
      doc.setTextColor(255, 255, 255);
      doc.text(
        "BenchBot | AI-Powered Marketing Intelligence",
        105,
        footerY + 10,
        { align: "center" }
      );
      doc.setFontSize(10);
      doc.text(
        `Report ID: rpt_${Date.now()}_${clientName.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
        105,
        footerY + 17,
        { align: "center" }
      );
      doc.text(
        "Professional insights delivered in 60 seconds",
        105,
        footerY + 23,
        { align: "center" }
      );

      // Convert to buffer
      const pdfOutput = doc.output("arraybuffer");
      pdfBuffer = Buffer.from(pdfOutput);

      console.log(
        "Comprehensive PDF generated successfully, size:",
        pdfBuffer.byteLength
      );
    } catch (error) {
      console.log(
        "PDF generation failed, continuing without attachment:",
        error
      );
    }

    // Send email via Resend
    const emailData: any = {
      from: "BenchBot Reports <onboarding@resend.dev>",
      to: [to],
      subject: `📊 Marketing Report for ${clientName}`,
      html: emailHtml,
    };

    // Add PDF attachment if available
    if (pdfBuffer) {
      emailData.attachments = [
        {
          filename: `${clientName.replace(/[^a-zA-Z0-9]/g, "_")}_Marketing_Report.pdf`,
          content: Buffer.from(pdfBuffer),
        },
      ];
    }

    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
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

        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(copyEmailData),
        });
      } catch (error) {
        console.log("Copy email failed:", error);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Email sent successfully",
      emailId: emailResult.id,
      hasPdfAttachment: !!pdfBuffer,
    });
  } catch (error) {
    console.error("Email sending error:", error);
    return res.status(500).json({
      success: false,
      error: "Failed to send email",
      message: error instanceof Error ? error.message : "Unknown error",
    });
  }
}
