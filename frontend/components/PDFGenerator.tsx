import React from "react";
import { sanitizeHTML, sanitizeText } from "../lib/security";

interface PDFGeneratorProps {
  report: any;
  onGenerate?: (pdfBlob: Blob) => void;
  className?: string;
}

export default function PDFGenerator({
  report,
  onGenerate,
  className,
}: PDFGeneratorProps) {
  const generatePDF = async () => {
    // Log button click immediately
    console.log("[PDFGenerator] Button clicked - PDF generation requested");
    
    // Check for critical dependencies early
    if (!report) {
      console.error("[PDFGenerator] CRITICAL: No report data provided!");
      alert("Cannot generate PDF: No report data available");
      return;
    }
    
    // Check for html2canvas and jsPDF availability
    let html2canvas, jsPDF;
    try {
      html2canvas = (await import('html2canvas')).default;
      jsPDF = (await import('jspdf')).default;
      console.log("[PDFGenerator] Dependencies loaded successfully");
    } catch (error) {
      console.error("[PDFGenerator] CRITICAL: Failed to load dependencies:", error);
      alert("Cannot generate PDF: Required libraries failed to load");
      return;
    }
    
    const isDevelopment = process.env.NODE_ENV === 'development';
    console.log("[PDFGenerator] Starting PDF generation with report:", {
      hasReport: !!report,
      clientName: isDevelopment ? report?.client_name : undefined,
      hasHighLevel: !!report?.high_level,
      hasForecastingData: !!report?.forecasting_data,
      reportKeys: isDevelopment ? (report ? Object.keys(report) : []) : undefined
    });
    
    try {
      // Create a temporary container for the PDF content
      const container = document.createElement("div");
      container.style.position = "fixed";
      container.style.left = "-9999px";
      container.style.top = "-9999px";
      container.style.width = "800px";
      container.style.padding = "20px";
      container.style.backgroundColor = "white";
      container.style.fontFamily = "Arial, sans-serif";

      // Build the HTML content for the PDF (sanitized for security)
      const sanitizedClientName = sanitizeText(report.client_name || 'Unknown Client');
      const sanitizedPeriodLabel = sanitizeText(report.period_label || '');
      const sanitizedDataFreshness = sanitizeText(report.data_freshness || '');
      
      container.innerHTML = sanitizeHTML(`
        <div style="max-width: 760px; margin: 0 auto; color: #333;">
          <!-- Header -->
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
            <h1 style="font-size: 24px; font-weight: bold; margin: 0 0 10px 0; color: #1f2937;">
              BenchBot Report for ${sanitizedClientName}
            </h1>
            <p style="font-size: 14px; color: #6b7280; margin: 0;">
              ${sanitizedPeriodLabel} | ${sanitizedDataFreshness}
            </p>
            ${
              report.period_dates
                ? `
              <div style="font-size: 12px; color: #6b7280; margin-top: 8px;">
                <div>Current: ${sanitizeText(report.period_dates.current)}</div>
                <div>Previous: ${sanitizeText(report.period_dates.previous)}</div>
              </div>
            `
                : ""
            }
          </div>

          <!-- Data Warnings -->
          ${
            report.data_warnings && report.data_warnings.length > 0
              ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #dc2626; margin: 0 0 15px 0;">
                ⚠️ Data Quality Warnings
              </h2>
              ${report.data_warnings
                .map(
                  (warning: any) => `
                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 12px; margin-bottom: 10px;">
                  <div style="font-weight: bold; color: #dc2626; margin-bottom: 4px;">
                    ${(warning.severity || '').toUpperCase()} - ${(warning.type || '').replace("_", " ").toUpperCase()}
                  </div>
                  <div style="color: #7f1d1d;">${warning.message}</div>
                  ${
                    warning.affected_metrics
                      ? `
                    <div style="font-size: 11px; color: #991b1b; margin-top: 4px;">
                      Affects: ${warning.affected_metrics.join(", ")}
                    </div>
                  `
                      : ""
                  }
                </div>
              `
                )
                .join("")}
            </div>
          `
              : ""
          }

          <!-- KPI Summary Table -->
          <div style="margin-bottom: 25px;">
            <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
              KPI Summary
            </h2>
            <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
              <thead>
                <tr style="background: #f9fafb; border-bottom: 1px solid #e5e7eb;">
                  <th style="text-align: left; padding: 8px; font-weight: bold;">Metric</th>
                  <th style="text-align: right; padding: 8px; font-weight: bold;">Current</th>
                  <th style="text-align: right; padding: 8px; font-weight: bold;">Previous</th>
                  <th style="text-align: right; padding: 8px; font-weight: bold;">Change</th>
                  <th style="text-align: center; padding: 8px; font-weight: bold;">Confidence</th>
                </tr>
              </thead>
              <tbody>
                ${
                  report.high_level
                    ? report.high_level
                        .map((metric: any, index: number) => {
                          const formatValue = (
                            label: string,
                            value: number
                          ) => {
                            const currencyMetrics = [
                              "Spend",
                              "CPL",
                              "CPA",
                              "CPC",
                              "CPM",
                            ];
                            const percentMetrics = ["CTR", "CVR"];

                            if (currencyMetrics.includes(label)) {
                              return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                            }
                            if (percentMetrics.includes(label)) {
                              return `${(value * 100).toFixed(2)}%`;
                            }
                            return value.toLocaleString();
                          };

                          const pctChange =
                            metric.pct_change !== null &&
                            metric.pct_change !== undefined
                              ? `${metric.pct_change >= 0 ? "+" : ""}${metric.pct_change.toFixed(1)}%`
                              : "N/A";

                          const confidenceColor =
                            metric.confidence === "low"
                              ? "#dc2626"
                              : metric.confidence === "medium"
                                ? "#d97706"
                                : "#059669";

                          return `
                    <tr style="border-bottom: 1px solid #e5e7eb; ${index % 2 === 1 ? "background: #f9fafb;" : ""}">
                      <td style="padding: 8px; font-weight: 500;">
                        ${metric.label}
                        ${metric.definition ? `<br><span style="font-size: 10px; color: #6b7280;">${metric.definition}</span>` : ""}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace;">
                        ${formatValue(metric.label, metric.current)}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace; color: #6b7280;">
                        ${formatValue(metric.label, metric.previous)}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace; font-weight: bold;">
                        ${metric.trend_direction === "up" ? "↑" : metric.trend_direction === "down" ? "↓" : "→"} ${pctChange}
                      </td>
                      <td style="text-align: center; padding: 8px;">
                        <span style="color: ${confidenceColor}; font-weight: bold; font-size: 10px;">
                          ${metric.confidence === "low" ? "⚠️ LOW" : metric.confidence === "medium" ? "MED" : "HIGH"}
                        </span>
                      </td>
                    </tr>
                  `;
                        })
                        .join("")
                    : ""
                }
              </tbody>
            </table>
          </div>

          <!-- Spend Change Analysis -->
          ${
            report.spend_change_analysis &&
            report.spend_change_analysis.length > 0
              ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                💡 Why Spend Changed
              </h2>
              ${report.spend_change_analysis
                .map(
                  (reason: any) => `
                <div style="margin-bottom: 10px; padding: 10px; background: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 4px;">
                  <div style="font-weight: bold; color: #1e40af;">
                    ${reason.likelihood === "confirmed" ? "✅" : reason.likelihood === "likely" ? "🔵" : "⚪"} ${reason.reason}
                    <span style="font-size: 11px; background: #dbeafe; color: #1d4ed8; padding: 2px 6px; border-radius: 10px; margin-left: 8px;">
                      ${reason.likelihood}
                    </span>
                  </div>
                  ${reason.details ? `<div style="font-size: 11px; color: #1e40af; margin-top: 4px; font-style: italic;">${reason.details}</div>` : ""}
                </div>
              `
                )
                .join("")}
            </div>
          `
              : ""
          }

          <!-- Executive Summary -->
          ${
            report.interpretation
              ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                Executive Summary
              </h2>
              <div style="line-height: 1.6; font-size: 13px;">
                ${(report.interpretation || '').replace(/\n/g, "<br>").replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")}
              </div>
            </div>
          `
              : ""
          }

          <!-- Analyst Notes -->
          ${
            report.analyst_notes
              ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                📝 Analyst Notes
              </h2>
              <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px; font-size: 13px; line-height: 1.6;">
                ${(report.analyst_notes || '').replace(/\n/g, "<br>")}
              </div>
            </div>
          `
              : ""
          }

          <!-- Forecasting Data -->
          ${
            report.forecasting_data
              ? `
            <div style="margin-bottom: 30px; page-break-inside: avoid;">
              <h2 style="font-size: 20px; font-weight: bold; color: #1f2937; margin: 0 0 20px 0; border-bottom: 2px solid #e5e7eb; padding-bottom: 10px;">
                🔮 Forecasting Insights
              </h2>
              
              <!-- Overview Section -->
              <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin-bottom: 25px;">
                <h3 style="font-size: 16px; font-weight: bold; color: #374151; margin: 0 0 12px 0;">📊 Overview</h3>
                <div style="font-size: 14px; color: #64748b; margin-bottom: 15px;">
                  Strategic analysis and predictions based on your marketing data trends and industry benchmarks.
                </div>
                <div style="display: inline-block; background: ${report.forecasting_data.overall_trend === "positive" ? "#dcfce7" : report.forecasting_data.overall_trend === "negative" ? "#fecaca" : "#f3f4f6"}; 
                          color: ${report.forecasting_data.overall_trend === "positive" ? "#166534" : report.forecasting_data.overall_trend === "negative" ? "#991b1b" : "#374151"}; 
                          padding: 6px 16px; border-radius: 20px; font-size: 14px; font-weight: 600;">
                  Overall Trend: ${(report.forecasting_data.overall_trend || 'neutral').charAt(0).toUpperCase() + (report.forecasting_data.overall_trend || 'neutral').slice(1)}
                </div>
              </div>

              <!-- Trend Projections Section -->
              ${
                report.forecasting_data.trend_projections &&
                report.forecasting_data.trend_projections.length > 0
                  ? `
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 25px;">
                  <h3 style="font-size: 18px; font-weight: bold; color: #374151; margin: 0 0 20px 0; border-bottom: 1px solid #f3f4f6; padding-bottom: 8px;">
                    📈 Trend Projections (${report.forecasting_data.trend_projections.length})
                  </h3>
                  <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 20px;">
                    ${report.forecasting_data.trend_projections
                      .slice(0, 9)
                      .map(
                        (projection: any) => `
                      <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; font-size: 12px;">
                        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px;">
                          <div style="font-weight: bold; color: #111827; font-size: 14px;">${projection.metric_name || projection.metric || 'Unknown Metric'}</div>
                          <div style="font-size: 20px;">${projection.trend_direction === "increasing" ? "📈" : projection.trend_direction === "decreasing" ? "📉" : "➡️"}</div>
                        </div>
                        <div style="margin-bottom: 10px;">
                          <div style="color: #6b7280; margin-bottom: 4px;">Period: <strong>${(projection.period || '').replace('_day', ' day')}</strong></div>
                          <div style="color: #6b7280; margin-bottom: 4px;">Growth Rate: 
                            <strong style="color: ${(projection.growth_rate || 0) > 0 ? "#059669" : (projection.growth_rate || 0) < 0 ? "#dc2626" : "#6b7280"}">
                              ${(projection.growth_rate || 0) > 0 ? "+" : ""}${(projection.growth_rate || 0).toFixed(1)}%
                            </strong>
                          </div>
                          <div style="color: #6b7280; margin-bottom: 4px;">Method: <strong>${(projection.method || 'moving_average').replace('_', ' ')}</strong></div>
                          <div style="color: #6b7280;">Confidence: 
                            <strong style="color: ${(projection.confidence || 0) >= 0.8 ? "#059669" : (projection.confidence || 0) >= 0.6 ? "#d97706" : "#dc2626"}">
                              ${(projection.confidence || 0) >= 0.8 ? "High" : (projection.confidence || 0) >= 0.6 ? "Medium" : "Low"}
                            </strong>
                          </div>
                        </div>
                        ${
                          projection.projected_values &&
                          projection.projected_values.length > 0
                            ? `
                          <div style="border-top: 1px solid #f3f4f6; padding-top: 6px; margin-top: 6px;">
                            <div style="color: #6b7280; font-size: 10px; margin-bottom: 3px;">Projected Values:</div>
                            <div style="font-weight: 500; color: #374151;">
                              ${projection.projected_values
                                .slice(0, 3)
                                .map((val: any) =>
                                  typeof val === "number" ? val.toFixed(2) : val
                                )
                                .join(", ")}
                            </div>
                          </div>
                        `
                            : ""
                        }
                      </div>
                    `
                      )
                      .join("")}
                  </div>
                </div>
              `
                  : ""
              }

              <!-- Industry Benchmarks -->
              ${
                report.forecasting_data.industry_benchmarks &&
                report.forecasting_data.industry_benchmarks.length > 0
                  ? `
                <div style="margin-bottom: 20px;">
                  <h3 style="font-size: 18px; font-weight: bold; color: #374151; margin: 0 0 20px 0; border-bottom: 1px solid #f3f4f6; padding-bottom: 8px;">
                    📊 Industry Benchmarks (${report.forecasting_data.industry_benchmarks.length})
                  </h3>
                  ${report.forecasting_data.industry_benchmarks
                    .map(
                      (benchmark: any) => `
                    <div style="background: white; border: 1px solid #e5e7eb; border-radius: 6px; padding: 12px; margin-bottom: 10px; font-size: 11px;">
                      <div style="display: flex; align-items: center; justify-content: between; margin-bottom: 8px;">
                        <div style="font-weight: bold; color: #111827;">${benchmark.metric_name || 'Unknown Metric'}</div>
                        <div style="background: ${benchmark.performance_assessment === "above_average" ? "#dcfce7" : benchmark.performance_assessment === "below_average" ? "#fecaca" : "#f3f4f6"}; 
                                  color: ${benchmark.performance_assessment === "above_average" ? "#166534" : benchmark.performance_assessment === "below_average" ? "#991b1b" : "#374151"}; 
                                  padding: 2px 8px; border-radius: 8px; font-size: 10px; font-weight: 500;">
                          ${(benchmark.performance_assessment || '').replace("_", " ")}
                        </div>
                      </div>
                      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 12px;">
                        <div>
                          <div style="color: #6b7280; margin-bottom: 4px;">Your Value: <strong>${(benchmark.current_value || 0).toFixed(3)}</strong></div>
                          <div style="color: #6b7280;">Percentile: <strong>${(benchmark.percentile || 0).toFixed(0)}th</strong></div>
                        </div>
                        <div style="font-size: 10px;">
                          <div style="color: #6b7280; margin-bottom: 2px;">Industry Benchmarks:</div>
                          <div style="color: #6b7280;">25th: ${(benchmark.benchmark_data?.p25 || 0).toFixed(3)}</div>
                          <div style="color: #6b7280;">75th: ${(benchmark.benchmark_data?.p75 || 0).toFixed(3)}</div>
                        </div>
                      </div>
                    </div>
                  `
                    )
                    .join("")}
                </div>
              `
                  : ""
              }

              <!-- Strategic Insights -->
              ${
                report.forecasting_data.forecast_insights &&
                report.forecasting_data.forecast_insights.length > 0
                  ? `
                <div style="margin-bottom: 20px;">
                  <h3 style="font-size: 16px; font-weight: bold; color: #374151; margin: 0 0 12px 0;">
                    💡 Strategic Insights (${report.forecasting_data.forecast_insights.length})
                  </h3>
                  ${report.forecasting_data.forecast_insights
                    .map(
                      (insight: any) => `
                    <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px; margin-bottom: 8px; font-size: 12px;">
                      <div style="font-weight: bold; color: #92400e; margin-bottom: 4px;">
                        ${(insight.insight_type || '').replace("_", " ").toUpperCase()}: ${insight.title || ''}
                      </div>
                      <div style="color: #78350f; line-height: 1.4;">
                        ${insight.description}
                      </div>
                      ${
                        insight.impact_level
                          ? `
                        <div style="margin-top: 6px; font-size: 11px; color: #a16207;">
                          Impact Level: <strong>${insight.impact_level}</strong>
                        </div>
                      `
                          : ""
                      }
                    </div>
                  `
                    )
                    .join("")}
                </div>
              `
                  : ""
              }

              <!-- Opportunities & Danger Zones -->
              ${
                (report.forecasting_data.growth_opportunities &&
                  report.forecasting_data.growth_opportunities.length > 0) ||
                (report.forecasting_data.danger_zones &&
                  report.forecasting_data.danger_zones.length > 0)
                  ? `
                <div style="background: white; border: 1px solid #e5e7eb; border-radius: 8px; padding: 20px; margin-bottom: 25px;">
                  <h3 style="font-size: 18px; font-weight: bold; color: #374151; margin: 0 0 20px 0; border-bottom: 1px solid #f3f4f6; padding-bottom: 8px;">
                    🚀 Growth Opportunities & Risk Alerts
                  </h3>
                  
                  ${
                    report.forecasting_data.growth_opportunities &&
                    report.forecasting_data.growth_opportunities.length > 0
                      ? `
                    <div style="margin-bottom: 15px;">
                      <h4 style="font-size: 14px; font-weight: bold; color: #059669; margin: 0 0 8px 0;">✅ Growth Opportunities</h4>
                      ${report.forecasting_data.growth_opportunities
                        .map(
                          (opp: any) => {
                            // Handle string format like "Spend showing strong 13.6% growth potential over 7 day"
                            if (typeof opp === 'string') {
                              const match = opp.match(/(\w+)\s+showing\s+strong\s+([\d.]+)%\s+growth\s+potential\s+over\s+(\d+)\s+(\w+)/);
                              return `
                              <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px; padding: 12px; margin-bottom: 8px; font-size: 12px;">
                                <div style="font-weight: bold; color: #065f46; margin-bottom: 4px;">🚀 GROWTH OPPORTUNITY</div>
                                <div style="color: #047857; margin-bottom: 4px;">${opp}</div>
                                ${match ? `<div style="color: #059669; font-size: 11px;">Growth Rate: <strong>+${match[2]}%</strong> | Timeline: <strong>${match[3]} ${match[4]}</strong></div>` : ''}
                              </div>`;
                            } else {
                              return `
                              <div style="background: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 6px; padding: 12px; margin-bottom: 8px; font-size: 12px;">
                                <div style="font-weight: bold; color: #065f46; margin-bottom: 4px;">${(opp.opportunity_type || 'growth opportunity').replace("_", " ").toUpperCase()}</div>
                                <div style="color: #047857; margin-bottom: 4px;">${opp.description || 'Growth potential identified'}</div>
                                ${opp.potential_impact ? `<div style="color: #059669; font-size: 11px;">Impact: <strong>${opp.potential_impact}</strong></div>` : ""}
                              </div>`;
                            }
                          }
                        )
                        .join("")}
                    </div>
                  `
                      : ""
                  }

                  ${
                    report.forecasting_data.danger_zones &&
                    report.forecasting_data.danger_zones.length > 0
                      ? `
                    <div>
                      <h4 style="font-size: 14px; font-weight: bold; color: #dc2626; margin: 0 0 8px 0;">⚠️ Danger Zones</h4>
                      ${report.forecasting_data.danger_zones
                        .map(
                          (danger: any) => `
                        <div style="background: #fef2f2; border: 1px solid #fca5a5; border-radius: 6px; padding: 10px; margin-bottom: 6px; font-size: 11px;">
                          <div style="font-weight: bold; color: #991b1b; margin-bottom: 3px;">${(danger.risk_type || '').replace("_", " ").toUpperCase()}</div>
                          <div style="color: #dc2626;">${danger.description}</div>
                          ${danger.severity_level ? `<div style="color: #b91c1c; font-size: 10px; margin-top: 3px;">Severity: <strong>${danger.severity_level}</strong></div>` : ""}
                        </div>
                      `
                        )
                        .join("")}
                    </div>
                  `
                      : ""
                  }
                </div>
              `
                  : ""
              }
            </div>
          `
              : ""
          }

          <!-- Footer -->
          <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280;">
            Generated by BenchBot | ${new Date().toLocaleDateString()} | Page 1 of 1
          </div>
        </div>
      `);

      document.body.appendChild(container);

      // Convert to canvas and generate PDF
      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: "#ffffff",
      });

      document.body.removeChild(container);

      // Create PDF
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF("p", "mm", "a4");

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;

      pdf.addImage(imgData, "PNG", 0, 0, pdfWidth, pdfHeight);

      // Generate blob and trigger download
      const pdfBlob = pdf.output("blob");

      if (onGenerate) {
        onGenerate(pdfBlob);
      }

      // Trigger download with safe filename generation
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement("a");
      a.href = url;
      const safeClientName = (report?.client_name || "Client")
        .replace(/[^a-zA-Z0-9-_\s]/g, "")
        .replace(/\s+/g, "-")
        .toLowerCase()
        .slice(0, 50)
        .replace(/^-+|-+$/g, "")
        || "client";
      a.download = `benchbot-report-${safeClientName}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      console.log("[PDFGenerator] PDF generation completed successfully");
      
      // Add user-visible feedback for debugging
      if (process.env.NODE_ENV === 'development') {
        alert("PDF generated successfully! Check browser downloads.");
      }
    } catch (error) {
      const isDevelopment = process.env.NODE_ENV === 'development';
      console.error("[PDFGenerator] PDF generation failed:", {
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: isDevelopment ? (error instanceof Error ? error.stack : undefined) : undefined,
        reportData: {
          hasReport: !!report,
          clientName: isDevelopment ? report?.client_name : undefined,
          reportStructure: isDevelopment ? (report ? Object.keys(report) : []) : undefined
        },
        timestamp: new Date().toISOString()
      });
      alert("Failed to generate PDF. Please try again.");
    }
  };

  const [isGenerating, setIsGenerating] = React.useState(false);

  const handleClick = async () => {
    // FIRST LOG - This should appear immediately when button is clicked
    console.log("🔴 [PDFGenerator] HANDLE CLICK - Button handler triggered");
    console.warn("🔴 [PDFGenerator] WARNING LEVEL LOG - Button click detected");
    
    setIsGenerating(true);
    try {
      await generatePDF();
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isGenerating}
      className={`flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {isGenerating ? "⏳ Generating..." : "📄 Download PDF"}
    </button>
  );
}
