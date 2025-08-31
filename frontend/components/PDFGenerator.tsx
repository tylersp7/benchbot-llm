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
      
      // Helper function to add text with word wrapping and better spacing
      const addText = (text: string, fontSize: number = 10, isBold: boolean = false, color: [number, number, number] = [0, 0, 0], extraSpacing: number = 2) => {
        // Clean text of problematic Unicode characters and replace with ASCII equivalents
        const cleanText = text
          .replace(/[^\x20-\x7E]/g, ' ') // Replace non-ASCII with spaces
          .replace(/\s+/g, ' ') // Normalize multiple spaces
          .trim();
        
        pdf.setFontSize(fontSize);
        pdf.setFont("helvetica", isBold ? "bold" : "normal");
        pdf.setTextColor(color[0], color[1], color[2]);
        
        const lines = pdf.splitTextToSize(cleanText, usableWidth);
        const lineHeight = fontSize * 0.4; // Better line height for readability
        
        checkPageBreak(lines.length * lineHeight + extraSpacing);
        
        pdf.text(lines, margin, yPosition);
        yPosition += lines.length * lineHeight + extraSpacing;
      };

      // Helper function to add section headers with better styling
      const addSectionHeader = (title: string, fontSize: number = 16, addLine: boolean = true) => {
        yPosition += 8; // Add space before section
        addText(title, fontSize, true, [31, 41, 55], 4);
        
        if (addLine) {
          // Add a subtle line under major headers
          pdf.setDrawColor(229, 231, 235);
          pdf.setLineWidth(0.5);
          pdf.line(margin, yPosition, pageWidth - margin, yPosition);
          yPosition += 6;
        }
      };

      // Helper function to add KPI rows in table format
      const addKPIRow = (metric: MetricData) => {
        checkPageBreak(20);
        
        const label = sanitizeText(metric.label || 'Unknown Metric');
        const current = formatValue(label, metric.current);
        const previous = formatValue(label, metric.previous);
        
        let pctChange = "N/A";
        let trendSymbol = "->";
        if (metric.pct_change !== null && metric.pct_change !== undefined && typeof metric.pct_change === 'number') {
          try {
            pctChange = `${metric.pct_change >= 0 ? "+" : ""}${metric.pct_change.toFixed(1)}%`;
            trendSymbol = metric.pct_change > 0 ? "↑" : metric.pct_change < 0 ? "↓" : "→";
          } catch (error) {
            console.warn('Error formatting percentage change:', error);
          }
        }
        
        // Create a table-like layout
        const startY = yPosition;
        
        // Metric name (bold)
        pdf.setFontSize(12);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(31, 41, 55);
        pdf.text(label, margin, yPosition);
        yPosition += 5;
        
        // Definition (if available)
        if (metric.definition) {
          pdf.setFontSize(9);
          pdf.setFont("helvetica", "normal");
          pdf.setTextColor(107, 114, 128);
          const defLines = pdf.splitTextToSize(sanitizeText(metric.definition), usableWidth * 0.7);
          pdf.text(defLines, margin, yPosition);
          yPosition += defLines.length * 3.5;
        }
        
        // Values row
        pdf.setFontSize(10);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(0, 0, 0);
        
        const valuesText = `Current: ${current}  |  Previous: ${previous}  |  Change: ${trendSymbol} ${pctChange}`;
        pdf.text(valuesText, margin, yPosition);
        yPosition += 4;
        
        // Confidence
        pdf.setFontSize(8);
        const confidenceColor = metric.confidence === "low" ? [220, 38, 38] : 
                               metric.confidence === "medium" ? [217, 119, 6] : [5, 150, 105];
        pdf.setTextColor(confidenceColor[0], confidenceColor[1], confidenceColor[2]);
        pdf.text(`Confidence: ${(metric.confidence || 'unknown').toUpperCase()}`, margin, yPosition);
        
        yPosition += 8; // Space between metrics
        
        // Add subtle separator line
        pdf.setDrawColor(243, 244, 246);
        pdf.setLineWidth(0.2);
        pdf.line(margin, yPosition - 2, pageWidth - margin, yPosition - 2);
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
      
      // Header Section with better formatting
      const clientName = sanitizeText(report.client_name || 'Unknown Client');
      const periodLabel = sanitizeText(report.period_label || '');
      const dataFreshness = sanitizeText(report.data_freshness || '');
      
      // Main title
      addText(`BenchBot Report for ${clientName}`, 20, true, [31, 41, 55], 6);
      
      // Subtitle
      addText(`${periodLabel} | ${dataFreshness}`, 12, false, [107, 114, 128], 4);
      
      // Period dates
      if (report.period_dates) {
        addText(`Current Period: ${sanitizeText(report.period_dates.current)}`, 10, false, [107, 114, 128]);
        addText(`Previous Period: ${sanitizeText(report.period_dates.previous)}`, 10, false, [107, 114, 128]);
      }
      
      // Data Warnings Section
      if (report.data_warnings && report.data_warnings.length > 0) {
        addSectionHeader("WARNING: Data Quality Issues", 16);
        
        report.data_warnings.forEach((warning: any) => {
          const severity = (warning.severity || '').toUpperCase();
          const type = (warning.type || '').replace("_", " ").toUpperCase();
          addText(`${severity} - ${type}`, 11, true, [220, 38, 38]);
          addText(warning.message, 10, false, [127, 29, 29]);
          
          if (warning.affected_metrics) {
            addText(`Affected Metrics: ${warning.affected_metrics.join(", ")}`, 9, false, [153, 27, 27]);
          }
          yPosition += 4;
        });
      }
      
      // KPI Summary Section with improved table layout
      addSectionHeader("Key Performance Indicators", 18);
      
      if (report.high_level && Array.isArray(report.high_level)) {
        report.high_level.forEach((metric) => {
          if (!metric || typeof metric !== 'object') {
            console.warn('Invalid metric data, skipping:', metric);
            return;
          }
          
          addKPIRow(metric);
        });
      }
      
      // Spend Change Analysis Section
      if (report.spend_change_analysis && report.spend_change_analysis.length > 0) {
        addSectionHeader("Spend Change Analysis", 16);
        
        report.spend_change_analysis.forEach((reason: any) => {
          const likelihood = reason.likelihood === "confirmed" ? "[CONFIRMED]" : 
                           reason.likelihood === "likely" ? "[LIKELY]" : "[POSSIBLE]";
          
          addText(`${likelihood} ${reason.reason}`, 11, true, [30, 64, 175]);
          if (reason.details) {
            addText(`Details: ${reason.details}`, 10, false, [30, 64, 175]);
          }
          yPosition += 4;
        });
      }
      
      // Executive Summary Section
      if (report.interpretation) {
        addSectionHeader("Executive Summary", 16);
        
        // Clean and format the interpretation text
        const cleanInterpretation = (report.interpretation || '')
          .replace(/\*\*(.*?)\*\*/g, '$1') // Remove markdown bold
          .replace(/[^\x20-\x7E]/g, ' ') // Replace non-ASCII characters
          .replace(/\s+/g, ' ') // Normalize spaces
          .trim();
        
        addText(cleanInterpretation, 11, false, [0, 0, 0], 4);
      }
      
      // Analyst Notes Section
      if (report.analyst_notes) {
        addSectionHeader("Analyst Notes", 16);
        
        // Add background box for analyst notes
        const notesStartY = yPosition;
        const cleanNotes = sanitizeText(report.analyst_notes);
        
        // Calculate text height for background box
        const noteLines = pdf.splitTextToSize(cleanNotes, usableWidth - 10);
        const notesHeight = noteLines.length * 4.4 + 8;
        
        checkPageBreak(notesHeight);
        
        // Draw background box
        pdf.setFillColor(255, 251, 235); // Light yellow background
        pdf.setDrawColor(253, 230, 138); // Yellow border
        pdf.setLineWidth(0.5);
        pdf.roundedRect(margin, yPosition - 2, usableWidth, notesHeight, 2, 2, 'FD');
        
        yPosition += 4;
        addText(cleanNotes, 11, false, [0, 0, 0], 4);
        yPosition += 4;
      }
      
      // Forecasting Data Section
      if (report.forecasting_data) {
        addSectionHeader("Forecasting Insights", 18);
        
        // Overall trend with visual emphasis
        if (report.forecasting_data.overall_trend) {
          const trend = report.forecasting_data.overall_trend.charAt(0).toUpperCase() + report.forecasting_data.overall_trend.slice(1);
          const trendColor: [number, number, number] = report.forecasting_data.overall_trend === "positive" ? [5, 150, 105] : 
                                                      report.forecasting_data.overall_trend === "negative" ? [220, 38, 38] : [107, 114, 128];
          
          addText(`Overall Market Trend: ${trend}`, 14, true, trendColor, 6);
        }
        
        // Trend Projections with better grouping
        if (report.forecasting_data.trend_projections && report.forecasting_data.trend_projections.length > 0) {
          addSectionHeader(`Trend Projections (${report.forecasting_data.trend_projections.length} metrics)`, 14, false);
          
          // Group projections by metric to avoid repetition
          const groupedProjections: { [key: string]: any[] } = {};
          report.forecasting_data.trend_projections.forEach((projection: any) => {
            const metricName = projection.metric_name || projection.metric || 'Unknown Metric';
            if (!groupedProjections[metricName]) {
              groupedProjections[metricName] = [];
            }
            groupedProjections[metricName].push(projection);
          });
          
          // Display only meaningful projections (skip zero growth)
          Object.entries(groupedProjections).forEach(([metricName, projections]) => {
            const meaningfulProjections = projections.filter(p => 
              Math.abs(p.growth_rate || 0) > 0.1 && (p.confidence || 0) > 0.3
            );
            
            if (meaningfulProjections.length > 0) {
              checkPageBreak(25);
              
              // Metric name
              addText(sanitizeText(metricName), 12, true, [31, 41, 55]);
              
              meaningfulProjections.forEach((projection: any) => {
                const period = (projection.period || '').replace('_day', ' day');
                const growthRate = projection.growth_rate || 0;
                const growthText = growthRate > 0 ? `+${growthRate.toFixed(1)}%` : `${growthRate.toFixed(1)}%`;
                const confidence = (projection.confidence || 0) >= 0.8 ? "High" : (projection.confidence || 0) >= 0.6 ? "Medium" : "Low";
                const trendSymbol = growthRate > 5 ? "↗" : growthRate < -5 ? "↘" : "→";
                
                const projectionText = `${trendSymbol} ${period}: ${growthText} growth (${confidence} confidence)`;
                addText(projectionText, 10, false, growthRate > 0 ? [5, 150, 105] : [220, 38, 38]);
              });
              
              yPosition += 4;
            }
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
        
        // Industry Benchmarks
        if (report.forecasting_data.industry_benchmarks && report.forecasting_data.industry_benchmarks.length > 0) {
          addSectionHeader(`Industry Benchmarks (${report.forecasting_data.industry_benchmarks.length})`, 14, false);
          
          report.forecasting_data.industry_benchmarks.forEach((benchmark: any) => {
            checkPageBreak(15);
            
            const metricName = sanitizeText(benchmark.metric_name || 'Unknown Metric');
            const assessment = (benchmark.performance_assessment || '').replace("_", " ");
            const currentValue = (benchmark.current_value || 0).toFixed(3);
            const percentile = Math.round(benchmark.percentile || 0);
            
            // Metric name and assessment
            const assessmentColor: [number, number, number] = assessment.includes("above") ? [5, 150, 105] : 
                                                            assessment.includes("below") ? [220, 38, 38] : [107, 114, 128];
            
            addText(`${metricName} - ${assessment.toUpperCase()}`, 12, true, assessmentColor);
            addText(`Your Value: ${currentValue} (${percentile}th percentile)`, 10);
            
            if (benchmark.benchmark_data) {
              const p25 = (benchmark.benchmark_data.p25 || 0).toFixed(3);
              const p75 = (benchmark.benchmark_data.p75 || 0).toFixed(3);
              addText(`Industry Range: 25th percentile: ${p25}, 75th percentile: ${p75}`, 9, false, [107, 114, 128]);
            }
            yPosition += 4;
          });
        }

        // Strategic Insights
        if (report.forecasting_data.forecast_insights && report.forecasting_data.forecast_insights.length > 0) {
          addSectionHeader(`Strategic Insights (${report.forecasting_data.forecast_insights.length})`, 14, false);
          
          report.forecasting_data.forecast_insights.forEach((insight: any) => {
            checkPageBreak(15);
            
            const insightType = (insight.insight_type || '').replace("_", " ").toUpperCase();
            const title = sanitizeText(insight.title || '');
            
            addText(`${insightType}: ${title}`, 12, true, [146, 64, 14]);
            addText(sanitizeText(insight.description), 10, false, [120, 53, 15]);
            
            if (insight.impact_level) {
              addText(`Impact Level: ${insight.impact_level.toUpperCase()}`, 9, false, [161, 98, 7]);
            }
            yPosition += 4;
          });
        }
        
        // Growth Opportunities
        if (report.forecasting_data.growth_opportunities && report.forecasting_data.growth_opportunities.length > 0) {
          addSectionHeader("Growth Opportunities", 14, false);
          
          report.forecasting_data.growth_opportunities.slice(0, 10).forEach((opp: any) => {
            checkPageBreak(8);
            
            if (typeof opp === 'string') {
              // Parse growth opportunity strings like "Spend showing strong 13.6% growth potential over 7 day"
              const match = opp.match(/(\w+)\s+showing\s+strong\s+([\d.]+)%\s+growth\s+potential\s+over\s+(\d+)\s+(\w+)/);
              if (match) {
                const [, metric, rate, period, unit] = match;
                addText(`+ ${metric}: ${rate}% growth potential (${period} ${unit} forecast)`, 10, false, [4, 120, 87]);
              } else {
                addText(`+ ${sanitizeText(opp)}`, 10, false, [4, 120, 87]);
              }
            } else {
              const oppType = (opp.opportunity_type || 'Growth Opportunity').replace("_", " ");
              addText(`+ ${oppType}`, 11, true, [6, 95, 70]);
              if (opp.description) {
                addText(`  ${sanitizeText(opp.description)}`, 10, false, [4, 120, 87]);
              }
              if (opp.potential_impact) {
                addText(`  Impact: ${opp.potential_impact}`, 9, false, [5, 150, 105]);
              }
            }
            yPosition += 2;
          });
        }
        
        // Danger Zones
        if (report.forecasting_data.danger_zones && report.forecasting_data.danger_zones.length > 0) {
          addSectionHeader("Risk Alerts", 14, false);
          
          report.forecasting_data.danger_zones.forEach((danger: any) => {
            checkPageBreak(10);
            
            const riskType = (danger.risk_type || 'Risk').replace("_", " ").toUpperCase();
            addText(`⚠ ${riskType}`, 11, true, [153, 27, 27]);
            addText(sanitizeText(danger.description), 10, false, [220, 38, 38]);
            
            if (danger.severity_level) {
              addText(`Severity Level: ${danger.severity_level.toUpperCase()}`, 9, true, [185, 28, 28]);
            }
            yPosition += 4;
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
