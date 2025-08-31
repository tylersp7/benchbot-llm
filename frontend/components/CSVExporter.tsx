import React from "react";
import { sanitizeCSVValue } from "../lib/security";

interface CSVExporterProps {
  report: any;
  rawData?: any[];
  className?: string;
}

export default function CSVExporter({
  report,
  rawData,
  className,
}: CSVExporterProps) {
  const [isExporting, setIsExporting] = React.useState(false);
  
  const exportToCSV = () => {
    // Log button click immediately
    console.log("[CSVExporter] Button clicked - CSV export requested");
    
    // Check for critical dependencies early
    try {
      // Verify File and Blob APIs are available
      if (!window.Blob) {
        console.error("[CSVExporter] CRITICAL: Blob API not available!");
        alert("Cannot export CSV: Blob API not supported in this browser");
        return;
      }
      
      if (!window.URL || !window.URL.createObjectURL) {
        console.error("[CSVExporter] CRITICAL: URL.createObjectURL not available!");
        alert("Cannot export CSV: URL API not supported in this browser");
        return;
      }
      
      console.log("[CSVExporter] Browser APIs available - proceeding with export");
    } catch (error) {
      console.error("[CSVExporter] CRITICAL: Browser compatibility check failed:", error);
      alert("Cannot export CSV: Browser compatibility issues detected");
      return;
    }
    
    // Check for critical data early
    if (!report) {
      console.error("[CSVExporter] CRITICAL: No report data provided!");
      alert("Cannot export CSV: No report data available");
      return;
    }
    
    if (!rawData || rawData.length === 0) {
      console.error("[CSVExporter] CRITICAL: No raw data provided!");
      alert("Cannot export CSV: No raw data available");
      return;
    }
    
    console.log("[CSVExporter] Critical data validation passed");
    
    const isDevelopment = process.env.NODE_ENV === 'development';
    console.log("[CSVExporter] Starting CSV export with report:", {
      hasReport: !!report,
      clientName: isDevelopment ? report?.client_name : undefined,
      hasHighLevel: !!report?.high_level,
      hasForecastingData: !!report?.forecasting_data,
      hasRawData: !!rawData,
      rawDataLength: rawData?.length,
      reportKeys: isDevelopment ? (report ? Object.keys(report) : []) : undefined
    });
    
    try {
      // Prepare KPI Summary data
      const kpiData = report.high_level
        ? report.high_level.map((metric: any) => {
            const formatValue = (label: string, value: number) => {
              const currencyMetrics = ["Spend", "CPL", "CPA", "CPC", "CPM"];
              const percentMetrics = ["CTR", "CVR"];

              if (currencyMetrics.includes(label)) {
                return `$${value.toFixed(2)}`; // Format as currency for CSV
              }
              if (percentMetrics.includes(label)) {
                return `${(value * 100).toFixed(2)}%`; // Convert to percentage with % symbol
              }
              return typeof value === 'number' ? value.toFixed(2) : value;
            };

            return {
              Metric: metric.label,
              Definition: metric.definition || "",
              Current: formatValue(metric.label, metric.current),
              Previous: formatValue(metric.label, metric.previous),
              "Percent Change": metric.pct_change || 0,
              "Trend Direction": metric.trend_direction || "flat",
              Confidence: metric.confidence || "high",
            };
          })
        : [];

      // Prepare warnings data
      const warningsData = report.data_warnings
        ? report.data_warnings.map((warning: any) => ({
            "Warning Type": warning.type,
            Severity: warning.severity,
            Message: warning.message,
            "Affected Metrics": warning.affected_metrics
              ? warning.affected_metrics.join("; ")
              : "",
          }))
        : [];

      // Prepare spend change analysis
      const spendAnalysisData = report.spend_change_analysis
        ? report.spend_change_analysis.map((reason: any) => ({
            Reason: reason.reason,
            Likelihood: reason.likelihood,
            Details: reason.details || "",
          }))
        : [];

      // Create CSV content
      let csvContent = "";

      // Report Header with proper null handling
      csvContent += `BenchBot Report for ${sanitizeCSVValue(report.client_name || 'Client')}\n`;
      csvContent += `Period: ${sanitizeCSVValue(report.period_label || 'Not specified')}\n`;
      csvContent += `Generated: ${sanitizeCSVValue(report.data_freshness || new Date().toISOString())}\n`;
      if (report.period_dates) {
        csvContent += `Current Period: ${sanitizeCSVValue(report.period_dates.current || 'Not specified')}\n`;
        csvContent += `Previous Period: ${sanitizeCSVValue(report.period_dates.previous || 'Not specified')}\n`;
      }
      csvContent += "\n";

      // KPI Summary Section with improved headers
      if (kpiData.length > 0) {
        csvContent += "=== KPI PERFORMANCE SUMMARY ===\n";
        csvContent += Object.keys(kpiData[0]).join(",") + "\n";

        kpiData.forEach(row => {
          csvContent +=
            Object.values(row)
              .map(value => sanitizeCSVValue(String(value)))
              .join(",") + "\n";
        });
        csvContent += "\n";
      }

      // Data Warnings Section
      if (warningsData.length > 0) {
        csvContent += "=== DATA QUALITY WARNINGS ===\n";
        csvContent += Object.keys(warningsData[0]).join(",") + "\n";

        warningsData.forEach(row => {
          csvContent +=
            Object.values(row)
              .map(value => sanitizeCSVValue(String(value)))
              .join(",") + "\n";
        });
        csvContent += "\n";
      }

      // Spend Change Analysis Section
      if (spendAnalysisData.length > 0) {
        csvContent += "=== SPEND CHANGE ANALYSIS ===\n";
        csvContent += Object.keys(spendAnalysisData[0]).join(",") + "\n";

        spendAnalysisData.forEach(row => {
          csvContent +=
            Object.values(row)
              .map(value => sanitizeCSVValue(String(value)))
              .join(",") + "\n";
        });
        csvContent += "\n";
      }

      // Executive Summary Section
      if (report.interpretation) {
        csvContent += "=== EXECUTIVE SUMMARY ===\n";
        csvContent += "Content\n";
        const cleanInterpretation = (report.interpretation || '')
          .replace(/\*\*/g, "") // Remove markdown bold
          .replace(/\n/g, " ") // Replace newlines with spaces
          .replace(/"/g, '""'); // Escape quotes
        csvContent += '"' + cleanInterpretation + '"\n';
        csvContent += "\n";
      }

      // Analyst Notes Section
      if (report.analyst_notes) {
        csvContent += "=== ANALYST NOTES ===\n";
        csvContent += "Notes\n";
        const cleanNotes = (report.analyst_notes || '')
          .replace(/\n/g, " ")
          .replace(/"/g, '""');
        csvContent += '"' + cleanNotes + '"\n';
        csvContent += "\n";
      }

      // Forecasting Data Section
      if (report.forecasting_data) {
        const forecastingData = report.forecasting_data;

        // Overall Trend
        csvContent += "=== FORECASTING OVERVIEW ===\n";
        csvContent += "Overall Trend\n";
        csvContent += `"${forecastingData.overall_trend}"\n`;
        csvContent += "\n";

        // Trend Projections
        if (
          forecastingData.trend_projections &&
          forecastingData.trend_projections.length > 0
        ) {
          csvContent += "=== TREND PROJECTIONS ===\n";
          csvContent +=
            "Metric,Period (Days),Trend Direction,Growth Rate (%),Confidence,Method,Projected Value 1,Projected Value 2,Projected Value 3\n";

          forecastingData.trend_projections.forEach((projection: any) => {
            const projectedValues = projection.projected_values || [];
            const val1 = projectedValues[0]
              ? typeof projectedValues[0] === "number"
                ? projectedValues[0].toFixed(2)
                : projectedValues[0]
              : "";
            const val2 = projectedValues[1]
              ? typeof projectedValues[1] === "number"
                ? projectedValues[1].toFixed(2)
                : projectedValues[1]
              : "";
            const val3 = projectedValues[2]
              ? typeof projectedValues[2] === "number"
                ? projectedValues[2].toFixed(2)
                : projectedValues[2]
              : "";

            csvContent +=
              [
                projection.metric_name || projection.metric || 'Unknown Metric',
                projection.period || 'Unknown Period',
                projection.trend_direction || 'stable',
                (projection.growth_rate || 0).toFixed(1),
                projection.confidence >= 0.8
                  ? "High"
                  : projection.confidence >= 0.6
                    ? "Medium"
                    : "Low",
                (projection.method || 'moving_average').replace("_", " "),
                val1,
                val2,
                val3,
              ]
                .map(value => sanitizeCSVValue(String(value)))
                .join(",") + "\n";
          });
          csvContent += "\n";
        }

        // Industry Benchmarks
        if (
          forecastingData.industry_benchmarks &&
          forecastingData.industry_benchmarks.length > 0
        ) {
          csvContent += "=== INDUSTRY BENCHMARKS ===\n";
          csvContent +=
            "Metric,Industry,Current Value,Percentile,Performance Assessment,P25,P50,P75,P90,Recommendations\n";

          forecastingData.industry_benchmarks.forEach((benchmark: any) => {
            const recommendations = benchmark.recommendations
              ? benchmark.recommendations.join("; ")
              : "";
            csvContent +=
              [
                benchmark.metric_name || 'Unknown Metric',
                (benchmark.industry || 'unknown').replace("_", " "),
                (benchmark.current_value || 0).toFixed(3),
                (benchmark.percentile || 0).toFixed(0),
                (benchmark.performance_assessment || 'average').replace("_", " "),
                (benchmark.benchmark_data?.p25 || 0).toFixed(3),
                (benchmark.benchmark_data?.p50 || 0).toFixed(3),
                (benchmark.benchmark_data?.p75 || 0).toFixed(3),
                (benchmark.benchmark_data?.p90 || 0).toFixed(3),
                recommendations,
              ]
                .map(value => sanitizeCSVValue(String(value)))
                .join(",") + "\n";
          });
          csvContent += "\n";
        }

        // Strategic Insights
        if (
          forecastingData.forecast_insights &&
          forecastingData.forecast_insights.length > 0
        ) {
          csvContent += "=== STRATEGIC INSIGHTS ===\n";
          csvContent +=
            "Insight Type,Title,Description,Impact Level,Confidence\n";

          forecastingData.forecast_insights.forEach((insight: any) => {
            csvContent +=
              [
                (insight.insight_type || insight.type || 'general').replace("_", " "),
                insight.title || 'Strategic Insight',
                insight.description || '',
                insight.impact_level || 'medium',
                insight.confidence
                  ? insight.confidence >= 0.8
                    ? "High"
                    : insight.confidence >= 0.6
                      ? "Medium"
                      : "Low"
                  : "Medium",
              ]
                .map(value => sanitizeCSVValue(String(value)))
                .join(",") + "\n";
          });
          csvContent += "\n";
        }

        // Growth Opportunities
        if (
          forecastingData.growth_opportunities &&
          forecastingData.growth_opportunities.length > 0
        ) {
          csvContent += "=== GROWTH OPPORTUNITIES ===\n";
          csvContent +=
            "Opportunity Type,Description,Potential Impact,Priority\n";

          // Handle both string array and object array formats
          const opportunities = Array.isArray(forecastingData.growth_opportunities)
            ? forecastingData.growth_opportunities
            : [];
          
          opportunities.forEach((opportunity: any, index: number) => {
            // Handle string format (like "Spend showing strong 13.6% growth potential over 7 day")
            if (typeof opportunity === 'string') {
              const parts = opportunity.match(/(\w+)\s+showing\s+strong\s+([\d.]+)%\s+growth\s+potential\s+over\s+(\d+)\s+(\w+)/);
              if (parts) {
                csvContent +=
                  [
                    'growth opportunity',
                    opportunity,
                    `${parts[2]}% over ${parts[3]} ${parts[4]}`,
                    'high',
                  ]
                    .map(value => sanitizeCSVValue(String(value)))
                    .join(",") + "\n";
              } else {
                csvContent +=
                  [
                    'growth opportunity',
                    opportunity,
                    'positive',
                    'medium',
                  ]
                    .map(value => sanitizeCSVValue(String(value)))
                    .join(",") + "\n";
              }
            } else {
              // Handle object format
              csvContent +=
                [
                  (opportunity.opportunity_type || 'growth opportunity').replace("_", " "),
                  opportunity.description || `Opportunity ${index + 1}`,
                  opportunity.potential_impact || 'positive',
                  opportunity.priority || 'medium',
                ]
                  .map(value => sanitizeCSVValue(String(value)))
                  .join(",") + "\n";
            }
          });
          csvContent += "\n";
        }

        // Danger Zones
        if (
          forecastingData.danger_zones &&
          forecastingData.danger_zones.length > 0
        ) {
          csvContent += "=== RISK ALERTS & DANGER ZONES ===\n";
          csvContent +=
            "Risk Type,Description,Severity Level,Impact Timeline\n";

          forecastingData.danger_zones.forEach((danger: any) => {
            csvContent +=
              [
                (danger.risk_type || 'general risk').replace("_", " "),
                danger.description || 'Risk identified',
                danger.severity_level || 'medium',
                danger.impact_timeline || 'unknown',
              ]
                .map(value => sanitizeCSVValue(String(value)))
                .join(",") + "\n";
          });
          csvContent += "\n";
        }
      }

      // Raw Data Section (if available)
      if (rawData && rawData.length > 0) {
        csvContent += "RAW DATA\n";

        // Get headers from first row
        const headers = Object.keys(rawData[0]);
        csvContent += headers.join(",") + "\n";

        // Add data rows
        rawData.forEach(row => {
          csvContent +=
            headers
              .map(header => sanitizeCSVValue(String(row[header] || "")))
              .join(",") + "\n";
        });
      }

      // Create and download file with safe filename generation
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeClientName = (report?.client_name || "Client")
        .replace(/[^a-zA-Z0-9-_\s]/g, "")
        .replace(/\s+/g, "-")
        .toLowerCase()
        .slice(0, 50)
        .replace(/^-+|-+$/g, "")
        || "client";
      a.download = `benchbot-report-${safeClientName}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      console.log("[CSVExporter] CSV export completed successfully");
      
      // Add user-visible feedback for debugging
      if (process.env.NODE_ENV === 'development') {
        alert("CSV exported successfully! Check browser downloads.");
      }
    } catch (error) {
      const isDevelopment = process.env.NODE_ENV === 'development';
      console.error("[CSVExporter] CSV export failed:", {
        errorMessage: error instanceof Error ? error.message : String(error),
        errorStack: isDevelopment ? (error instanceof Error ? error.stack : undefined) : undefined,
        reportData: {
          hasReport: !!report,
          clientName: isDevelopment ? report?.client_name : undefined,
          reportStructure: isDevelopment ? (report ? Object.keys(report) : []) : undefined,
          hasRawData: !!rawData,
          rawDataLength: rawData?.length
        },
        timestamp: new Date().toISOString()
      });
      alert("Failed to export CSV. Please try again.");
    }
  };

  const handleClick = () => {
    // FIRST LOG - This should appear immediately when button is clicked
    console.log("🔴 [CSVExporter] HANDLE CLICK - Button handler triggered");
    console.warn("🔴 [CSVExporter] WARNING LEVEL LOG - Button click detected");
    
    setIsExporting(true);
    try {
      exportToCSV();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isExporting}
      className={`flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white transition-colors hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      {isExporting ? "⏳ Exporting..." : "📊 Export CSV"}
    </button>
  );
}
