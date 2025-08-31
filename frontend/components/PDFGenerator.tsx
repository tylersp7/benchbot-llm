import React from "react";
import { sanitizeText } from "../lib/security";

interface MetricData {
  label: string;
  current: number;
  previous: number;
  pct_change: number | null;
  trend_direction: "up" | "down" | "stable";
  confidence: "low" | "medium" | "high";
  definition?: string;
}

interface DataWarning {
  severity: string;
  type: string;
  message: string;
  affected_metrics?: string[];
}

interface ReportData {
  client_name?: string;
  period_label?: string;
  data_freshness?: string;
  period_dates?: {
    current: string;
    previous: string;
  };
  high_level?: MetricData[];
  data_warnings?: DataWarning[];
  spend_change_analysis?: Array<{
    reason: string;
    likelihood: string;
    details?: string;
  }>;
  interpretation?: string;
  analyst_notes?: string;
  forecasting_data?: {
    overall_trend?: string;
    trend_projections?: Array<{
      metric_name?: string;
      metric?: string;
      trend_direction?: string;
      period?: string;
      growth_rate?: number;
      method?: string;
      confidence?: number;
      projected_values?: (number | string)[];
    }>;
    industry_benchmarks?: Array<{
      metric_name?: string;
      performance_assessment?: string;
      current_value?: number;
      percentile?: number;
      benchmark_data?: {
        p25?: number;
        p75?: number;
      };
    }>;
    forecast_insights?: Array<{
      insight_type?: string;
      title?: string;
      description: string;
      impact_level?: string;
    }>;
    growth_opportunities?: Array<string | {
      opportunity_type?: string;
      description?: string;
      potential_impact?: string;
    }>;
    danger_zones?: Array<{
      risk_type?: string;
      description: string;
      severity_level?: string;
    }>;
  };
}

interface PDFGeneratorProps {
  report: ReportData;
  onGenerate?: (pdfBlob: Blob) => void;
  className?: string;
}

export default function PDFGenerator({
  report,
  onGenerate,
  className,
}: PDFGeneratorProps) {
  const generatePDF = async () => {
    console.log("[PDFGenerator] Button clicked - PDF generation requested");
    
    if (!report) {
      console.error("[PDFGenerator] CRITICAL: No report data provided!");
      alert("Cannot generate PDF: No report data available");
      return;
    }
    
    // Only need jsPDF for text-based PDF generation
    let jsPDF;
    try {
      jsPDF = (await import('jspdf')).default;
      console.log("[PDFGenerator] jsPDF loaded successfully");
    } catch (error) {
      console.error("[PDFGenerator] CRITICAL: Failed to load jsPDF:", error);
      alert("Cannot generate PDF: Required library failed to load");
      return;
    }
    
    const isDevelopment = process.env.NODE_ENV === 'development';
    console.log("[PDFGenerator] Starting text-based PDF generation with report:", {
      hasReport: !!report,
      clientName: isDevelopment ? report?.client_name : undefined,
      hasHighLevel: !!report?.high_level,
      hasForecastingData: !!report?.forecasting_data,
    });
    
    try {
      // Create PDF with proper text content
      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 20;
      const usableWidth = pageWidth - (margin * 2);
      let yPosition = margin;
      
      // Helper function to check if we need a new page
      const checkPageBreak = (neededHeight: number) => {
        if (yPosition + neededHeight > pageHeight - margin) {
          pdf.addPage();
          yPosition = margin;
          return true;
        }
        return false;
      };
      
      // Helper function to add text with word wrapping
      const addText = (text: string, fontSize: number = 10, isBold: boolean = false, color: [number, number, number] = [0, 0, 0]) => {
        pdf.setFontSize(fontSize);
        pdf.setFont("helvetica", isBold ? "bold" : "normal");
        pdf.setTextColor(color[0], color[1], color[2]);
        
        const lines = pdf.splitTextToSize(text, usableWidth);
        const lineHeight = fontSize * 0.3527; // Convert pt to mm
        
        checkPageBreak(lines.length * lineHeight);
        
        pdf.text(lines, margin, yPosition);
        yPosition += lines.length * lineHeight + 2;
      };
      
      // Helper function to format values with proper error handling
      const formatValue = (label: string, value: number): string => {
        if (typeof value !== 'number' || isNaN(value)) {
          return 'N/A';
        }
        
        const currencyMetrics = ["Spend", "CPL", "CPA", "CPC", "CPM"];
        const percentMetrics = ["CTR", "CVR"];

        try {
          if (currencyMetrics.includes(label)) {
            return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          }
          if (percentMetrics.includes(label)) {
            return `${(value * 100).toFixed(2)}%`;
          }
          return value.toLocaleString();
        } catch (error) {
          console.warn(`Error formatting value for ${label}:`, error);
          return value.toString();
        }
      };
      
      // Header
      const clientName = sanitizeText(report.client_name || 'Unknown Client');
      const periodLabel = sanitizeText(report.period_label || '');
      const dataFreshness = sanitizeText(report.data_freshness || '');
      
      addText(`BenchBot Report for ${clientName}`, 18, true, [31, 41, 55]);
      addText(`${periodLabel} | ${dataFreshness}`, 12, false, [107, 114, 128]);
      
      if (report.period_dates) {
        addText(`Current: ${sanitizeText(report.period_dates.current)}`, 10, false, [107, 114, 128]);
        addText(`Previous: ${sanitizeText(report.period_dates.previous)}`, 10, false, [107, 114, 128]);
      }
      
      yPosition += 5;
      
      // Data Warnings
      if (report.data_warnings && report.data_warnings.length > 0) {
        addText("⚠️ Data Quality Warnings", 16, true, [220, 38, 38]);
        
        report.data_warnings.forEach((warning: any) => {
          const severity = (warning.severity || '').toUpperCase();
          const type = (warning.type || '').replace("_", " ").toUpperCase();
          addText(`${severity} - ${type}`, 11, true, [220, 38, 38]);
          addText(warning.message, 10, false, [127, 29, 29]);
          
          if (warning.affected_metrics) {
            addText(`Affects: ${warning.affected_metrics.join(", ")}`, 9, false, [153, 27, 27]);
          }
          yPosition += 3;
        });
      }
      
      // KPI Summary
      addText("KPI Summary", 16, true, [31, 41, 55]);
      
      if (report.high_level && Array.isArray(report.high_level)) {
        report.high_level.forEach((metric) => {
          if (!metric || typeof metric !== 'object') {
            console.warn('Invalid metric data, skipping:', metric);
            return;
          }
          
          checkPageBreak(15);
          
          const label = sanitizeText(metric.label || 'Unknown Metric');
          const current = formatValue(label, metric.current);
          const previous = formatValue(label, metric.previous);
          
          let pctChange = "N/A";
          if (metric.pct_change !== null && metric.pct_change !== undefined && typeof metric.pct_change === 'number') {
            try {
              pctChange = `${metric.pct_change >= 0 ? "+" : ""}${metric.pct_change.toFixed(1)}%`;
            } catch (error) {
              console.warn('Error formatting percentage change:', error);
            }
          }
          
          const trend = metric.trend_direction === "up" ? "↑" : 
                       metric.trend_direction === "down" ? "↓" : "→";
          
          addText(label, 11, true);
          if (metric.definition) {
            addText(sanitizeText(metric.definition), 9, false, [107, 114, 128]);
          }
          addText(`Current: ${current} | Previous: ${previous} | Change: ${trend} ${pctChange}`, 10);
          addText(`Confidence: ${metric.confidence?.toUpperCase() || 'UNKNOWN'}`, 9, false, [107, 114, 128]);
          yPosition += 2;
        });
      }
      
      // Spend Change Analysis
      if (report.spend_change_analysis && report.spend_change_analysis.length > 0) {
        yPosition += 5;
        addText("💡 Why Spend Changed", 16, true, [31, 41, 55]);
        
        report.spend_change_analysis.forEach((reason: any) => {
          const likelihood = reason.likelihood === "confirmed" ? "✅" : reason.likelihood === "likely" ? "🔵" : "⚪";
          addText(`${likelihood} ${reason.reason} (${reason.likelihood})`, 11, true, [30, 64, 175]);
          if (reason.details) {
            addText(reason.details, 10, false, [30, 64, 175]);
          }
          yPosition += 2;
        });
      }
      
      // Executive Summary
      if (report.interpretation) {
        yPosition += 5;
        addText("Executive Summary", 16, true, [31, 41, 55]);
        const cleanInterpretation = (report.interpretation || '').replace(/\*\*(.*?)\*\*/g, '$1');
        addText(cleanInterpretation, 10);
        yPosition += 3;
      }
      
      // Analyst Notes
      if (report.analyst_notes) {
        yPosition += 5;
        addText("📝 Analyst Notes", 16, true, [31, 41, 55]);
        addText(report.analyst_notes, 10);
        yPosition += 3;
      }
      
      // Forecasting Data
      if (report.forecasting_data) {
        yPosition += 5;
        addText("🔮 Forecasting Insights", 18, true, [31, 41, 55]);
        
        // Overall trend
        if (report.forecasting_data.overall_trend) {
          const trend = report.forecasting_data.overall_trend.charAt(0).toUpperCase() + report.forecasting_data.overall_trend.slice(1);
          addText(`Overall Trend: ${trend}`, 12, true);
        }
        
        // Trend Projections
        if (report.forecasting_data.trend_projections && report.forecasting_data.trend_projections.length > 0) {
          yPosition += 3;
          addText(`📈 Trend Projections (${report.forecasting_data.trend_projections.length})`, 14, true, [55, 65, 81]);
          
          report.forecasting_data.trend_projections.slice(0, 15).forEach((projection: any) => {
            checkPageBreak(20);
            
            const metricName = projection.metric_name || projection.metric || 'Unknown Metric';
            const trendDirection = projection.trend_direction === "increasing" ? "📈" : projection.trend_direction === "decreasing" ? "📉" : "➡️";
            const period = (projection.period || '').replace('_day', ' day');
            const growthRate = (projection.growth_rate || 0) > 0 ? "+" : "";
            const confidence = (projection.confidence || 0) >= 0.8 ? "High" : (projection.confidence || 0) >= 0.6 ? "Medium" : "Low";
            
            addText(`${trendDirection} ${metricName}`, 11, true);
            addText(`Period: ${period} | Growth Rate: ${growthRate}${(projection.growth_rate || 0).toFixed(1)}%`, 10);
            addText(`Method: ${(projection.method || 'moving_average').replace('_', ' ')} | Confidence: ${confidence}`, 10);
            
            if (projection.projected_values && projection.projected_values.length > 0) {
              const values = projection.projected_values.slice(0, 3).map((val: any) => 
                typeof val === "number" ? val.toFixed(2) : val
              ).join(", ");
              addText(`Projected Values: ${values}`, 9, false, [107, 114, 128]);
            }
            yPosition += 3;
          });
        }
        
        // Industry Benchmarks
        if (report.forecasting_data.industry_benchmarks && report.forecasting_data.industry_benchmarks.length > 0) {
          yPosition += 3;
          addText(`📊 Industry Benchmarks (${report.forecasting_data.industry_benchmarks.length})`, 14, true, [55, 65, 81]);
          
          report.forecasting_data.industry_benchmarks.forEach((benchmark: any) => {
            checkPageBreak(15);
            
            const metricName = benchmark.metric_name || 'Unknown Metric';
            const assessment = (benchmark.performance_assessment || '').replace("_", " ");
            const currentValue = (benchmark.current_value || 0).toFixed(3);
            const percentile = (benchmark.percentile || 0).toFixed(0);
            
            addText(`${metricName} - ${assessment}`, 11, true);
            addText(`Your Value: ${currentValue} | Percentile: ${percentile}th`, 10);
            
            if (benchmark.benchmark_data) {
              const p25 = (benchmark.benchmark_data.p25 || 0).toFixed(3);
              const p75 = (benchmark.benchmark_data.p75 || 0).toFixed(3);
              addText(`Industry 25th: ${p25} | 75th: ${p75}`, 9, false, [107, 114, 128]);
            }
            yPosition += 2;
          });
        }
        
        // Strategic Insights
        if (report.forecasting_data.forecast_insights && report.forecasting_data.forecast_insights.length > 0) {
          yPosition += 3;
          addText(`💡 Strategic Insights (${report.forecasting_data.forecast_insights.length})`, 14, true, [55, 65, 81]);
          
          report.forecasting_data.forecast_insights.forEach((insight: any) => {
            checkPageBreak(15);
            
            const insightType = (insight.insight_type || '').replace("_", " ").toUpperCase();
            const title = insight.title || '';
            addText(`${insightType}: ${title}`, 11, true, [146, 64, 14]);
            addText(insight.description, 10, false, [120, 53, 15]);
            
            if (insight.impact_level) {
              addText(`Impact Level: ${insight.impact_level}`, 9, false, [161, 98, 7]);
            }
            yPosition += 2;
          });
        }
        
        // Growth Opportunities
        if (report.forecasting_data.growth_opportunities && report.forecasting_data.growth_opportunities.length > 0) {
          yPosition += 3;
          addText("✅ Growth Opportunities", 14, true, [5, 150, 105]);
          
          report.forecasting_data.growth_opportunities.forEach((opp: any) => {
            checkPageBreak(10);
            
            if (typeof opp === 'string') {
              addText(`🚀 ${opp}`, 10, false, [4, 120, 87]);
            } else {
              const oppType = (opp.opportunity_type || 'growth opportunity').replace("_", " ").toUpperCase();
              addText(`🚀 ${oppType}`, 11, true, [6, 95, 70]);
              addText(opp.description || 'Growth potential identified', 10, false, [4, 120, 87]);
              if (opp.potential_impact) {
                addText(`Impact: ${opp.potential_impact}`, 9, false, [5, 150, 105]);
              }
            }
            yPosition += 2;
          });
        }
        
        // Danger Zones
        if (report.forecasting_data.danger_zones && report.forecasting_data.danger_zones.length > 0) {
          yPosition += 3;
          addText("⚠️ Danger Zones", 14, true, [220, 38, 38]);
          
          report.forecasting_data.danger_zones.forEach((danger: any) => {
            checkPageBreak(10);
            
            const riskType = (danger.risk_type || '').replace("_", " ").toUpperCase();
            addText(riskType, 11, true, [153, 27, 27]);
            addText(danger.description, 10, false, [220, 38, 38]);
            
            if (danger.severity_level) {
              addText(`Severity: ${danger.severity_level}`, 9, false, [185, 28, 28]);
            }
            yPosition += 2;
          });
        }
      }
      
      // Footer on last page
      const totalPages = pdf.internal.pages.length - 1; // -1 because pages array includes a null first element
      for (let i = 1; i <= totalPages; i++) {
        pdf.setPage(i);
        pdf.setFontSize(9);
        pdf.setTextColor(107, 114, 128);
        pdf.text(`Generated by BenchBot | ${new Date().toLocaleDateString()} | Page ${i} of ${totalPages}`, 
          pageWidth / 2, pageHeight - 10, { align: 'center' });
      }
      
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
      
      console.log("[PDFGenerator] Text-based PDF generation completed successfully");
      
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
