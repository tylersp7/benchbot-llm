import React from "react";
import { sanitizeText } from "../lib/security";

// PDF Generation Constants
const PDF_CONSTANTS = {
  MARGIN: 20,
  HEADER_HEIGHT: 45,
  CARD_HEIGHT: {
    DEFAULT: 35,
    WITH_DETAILS: 28,
    ANALYSIS: 20
  },
  LINE_HEIGHT: 0.4,
  PAGE_BREAK_THRESHOLD: 20
} as const;

// Color Theme System
const PDF_COLORS = {
  // Base colors
  primary: [79, 70, 229] as const,
  accent: [124, 58, 237] as const,
  gray: {
    50: [249, 250, 251] as const,
    100: [243, 244, 246] as const,
    400: [156, 163, 175] as const,
    600: [107, 114, 128] as const,
    700: [75, 85, 99] as const,
    800: [31, 41, 55] as const,
    900: [17, 24, 39] as const
  },
  // Status colors
  success: [5, 150, 105] as const,
  warning: [217, 119, 6] as const,
  error: [220, 38, 38] as const,
  info: [59, 130, 246] as const,
  // Background colors
  successBg: [220, 252, 231] as const,
  warningBg: [254, 240, 138] as const,
  errorBg: [254, 226, 226] as const,
  infoBg: [219, 234, 254] as const
} as const;

type PDFColor = readonly [number, number, number];
type MutablePDFColor = [number, number, number];

// Utility to convert readonly color arrays to mutable arrays for jsPDF
const toMutableColor = (color: PDFColor): MutablePDFColor => {
  return [color[0], color[1], color[2]];
};

// Utility functions
const isValidPercentage = (value: number): boolean => {
  return isFinite(value) && value >= -10000 && value <= 10000;
};

const isValidNumeric = (value: unknown): value is number => {
  return typeof value === 'number' && isFinite(value);
};

// Standardized text sanitization
const sanitizeForPDF = (text: string): string => {
  if (!text || typeof text !== 'string') return '';
  
  return text
    // Remove dangerous control characters but preserve international text
    .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g, '')
    // Normalize whitespace
    .replace(/\s+/g, ' ')
    // Remove markdown formatting
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .trim();
};

// Color management utilities
const getThemeColor = (type: 'trend' | 'confidence' | 'performance' | 'likelihood', value: string | number): PDFColor => {
  switch (type) {
    case 'trend':
      if (typeof value === 'number') {
        return value > 0 ? toMutableColor(PDF_COLORS.success) : value < 0 ? PDF_COLORS.error : PDF_COLORS.gray[600];
      }
      return PDF_COLORS.gray[600];
    
    case 'confidence':
      if (value === 'high') return toMutableColor(PDF_COLORS.success);
      if (value === 'medium') return PDF_COLORS.warning;
      if (value === 'low') return PDF_COLORS.error;
      return PDF_COLORS.gray[600];
    
    case 'performance':
      if (value === 'excellent') return toMutableColor(PDF_COLORS.success);
      if (value === 'good') return PDF_COLORS.info;
      if (value === 'average') return PDF_COLORS.warning;
      return PDF_COLORS.error;
    
    case 'likelihood':
      if (value === 'confirmed') return toMutableColor(PDF_COLORS.success);
      if (value === 'likely') return PDF_COLORS.info;
      return PDF_COLORS.warning;
    
    default:
      return PDF_COLORS.gray[600];
  }
};

const getThemeBackground = (type: 'trend' | 'confidence' | 'performance' | 'likelihood', value: string | number): PDFColor => {
  switch (type) {
    case 'confidence':
      if (value === 'high') return toMutableColor(PDF_COLORS.successBg);
      if (value === 'medium') return PDF_COLORS.warningBg;
      if (value === 'low') return PDF_COLORS.errorBg;
      return PDF_COLORS.gray[50];
    
    case 'performance':
      if (value === 'excellent') return toMutableColor(PDF_COLORS.successBg);
      if (value === 'good') return PDF_COLORS.infoBg;
      if (value === 'average') return PDF_COLORS.warningBg;
      return PDF_COLORS.errorBg;
    
    case 'likelihood':
      if (value === 'confirmed') return toMutableColor(PDF_COLORS.successBg);
      if (value === 'likely') return PDF_COLORS.infoBg;
      return PDF_COLORS.warningBg;
    
    default:
      return PDF_COLORS.gray[50];
  }
};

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
      const margin = PDF_CONSTANTS.MARGIN;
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
        // Clean only dangerous control characters while preserving international text
        const cleanText = text
          .replace(/[\u0000-\u001F\u007F-\u009F]/g, '') // Remove only control characters
          .replace(/[\u2028\u2029]/g, ' ') // Replace line/paragraph separators with space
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

      // Helper function to add KPI cards in website-style format
      const addKPICard = (metric: MetricData) => {
        if (!metric || typeof metric !== 'object') {
          console.warn('Invalid metric data, skipping:', metric);
          return;
        }
        
        const cardHeight = PDF_CONSTANTS.CARD_HEIGHT.DEFAULT;
        checkPageBreak(cardHeight + 5);
        
        const label = sanitizeForPDF(metric.label || 'Unknown Metric');
        const current = formatValue(label, metric.current);
        const previous = formatValue(label, metric.previous);
        
        let pctChange = "N/A";
        let trendSymbol = "→";
        let changeColor: PDFColor = PDF_COLORS.gray[600]; // default gray
        
        if (isValidNumeric(metric.pct_change) && isValidPercentage(metric.pct_change)) {
          try {
            pctChange = `${metric.pct_change >= 0 ? "+" : ""}${metric.pct_change.toFixed(1)}%`;
            trendSymbol = metric.pct_change > 0 ? "↑" : metric.pct_change < 0 ? "↓" : "→";
            
            // Color logic based on metric type and trend
            const costMetrics = ["CPL", "CPA", "CPC", "CPM"];
            const isCostMetric = costMetrics.includes(label);
            
            if (metric.pct_change > 0) {
              // Up trend: good for volume metrics (green), bad for cost metrics (red)
              changeColor = isCostMetric ? PDF_COLORS.error : toMutableColor(PDF_COLORS.success);
            } else if (metric.pct_change < 0) {
              // Down trend: bad for volume metrics (red), good for cost metrics (green)
              changeColor = isCostMetric ? toMutableColor(PDF_COLORS.success) : PDF_COLORS.error;
            }
          } catch (error) {
            console.warn('Error formatting percentage change:', error);
          }
        }
        
        const startY = yPosition;
        
        // Draw card background (light gray)
        pdf.setFillColor(...toMutableColor(PDF_COLORS.gray[50]));
        pdf.setDrawColor(...toMutableColor(PDF_COLORS.gray[100]));
        pdf.setLineWidth(0.5);
        pdf.roundedRect(margin, startY, usableWidth, cardHeight, 3, 3, 'FD');
        
        // Card content layout
        const cardMargin = margin + 8;
        let cardY = startY + 6;
        
        // Metric name (top left)
        pdf.setFontSize(12);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(31, 41, 55);
        pdf.text(label, cardMargin, cardY);
        
        // Current value (large, prominent)
        pdf.setFontSize(16);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(17, 24, 39);
        pdf.text(current, cardMargin, cardY + 8);
        
        // Change indicator (right side with trend arrow)
        const changeText = `${trendSymbol} ${pctChange}`;
        pdf.setFontSize(12);
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(changeColor[0], changeColor[1], changeColor[2]);
        const changeWidth = pdf.getTextWidth(changeText);
        pdf.text(changeText, pageWidth - margin - 8 - changeWidth, cardY + 8);
        
        // Previous value (smaller, below current)
        pdf.setFontSize(9);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(107, 114, 128);
        pdf.text(`Previous: ${previous}`, cardMargin, cardY + 16);
        
        // Confidence badge (bottom right)
        if (metric.confidence && typeof metric.confidence === 'string') {
          const confidenceText = `${metric.confidence.toUpperCase()} CONFIDENCE`;
          const badgeColor = getThemeBackground('confidence', metric.confidence);
          const textColor = getThemeColor('confidence', metric.confidence);
          
          const badgeWidth = pdf.getTextWidth(confidenceText) + 6;
          const badgeHeight = 6;
          const badgeX = pageWidth - margin - 8 - badgeWidth;
          const badgeY = startY + cardHeight - badgeHeight - 4;
          
          // Draw confidence badge
          pdf.setFillColor(...badgeColor);
          pdf.roundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 1, 1, 'F');
          
          // Badge text
          pdf.setFontSize(7);
          pdf.setFont("helvetica", "bold");
          pdf.setTextColor(...textColor);
          pdf.text(confidenceText, badgeX + 3, badgeY + 4);
        }
        
        yPosition += cardHeight + 8; // Space between cards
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
      
      // Professional Header Section matching website design
      const clientName = sanitizeText(report.client_name || 'Unknown Client');
      const periodLabel = sanitizeText(report.period_label || '');
      const dataFreshness = sanitizeText(report.data_freshness || '');
      
      // Header background with gradient-like effect
      const headerHeight = 45;
      pdf.setFillColor(79, 70, 229); // Indigo gradient start
      pdf.roundedRect(margin, yPosition - 5, usableWidth, headerHeight, 5, 5, 'F');
      
      // BenchBot logo area (simulated)
      pdf.setFillColor(124, 58, 237); // Purple accent
      pdf.roundedRect(margin + 5, yPosition, 8, 8, 2, 2, 'F');
      
      // Main title in white
      pdf.setFontSize(22);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(255, 255, 255);
      pdf.text("🤖 BenchBot Report", margin + 18, yPosition + 6);
      
      // Client name
      pdf.setFontSize(16);
      pdf.setFont("helvetica", "normal");
      pdf.text(`for ${clientName}`, margin + 18, yPosition + 16);
      
      // Generated date (top right)
      const dateText = new Date().toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric'
      });
      pdf.setFontSize(9);
      const dateWidth = pdf.getTextWidth(dateText);
      pdf.text(dateText, pageWidth - margin - 5 - dateWidth, yPosition + 6);
      
      // Period info (bottom right)
      pdf.setFontSize(8);
      const periodText = `${periodLabel}`;
      const periodWidth = pdf.getTextWidth(periodText);
      pdf.text(periodText, pageWidth - margin - 5 - periodWidth, yPosition + 16);
      
      yPosition += headerHeight + 10;
      
      // Period dates in a subtle info box
      if (report.period_dates) {
        checkPageBreak(20);
        const infoBoxHeight = 16;
        
        // Light info background
        pdf.setFillColor(249, 250, 251);
        pdf.setDrawColor(209, 213, 219);
        pdf.setLineWidth(0.5);
        pdf.roundedRect(margin, yPosition, usableWidth, infoBoxHeight, 2, 2, 'FD');
        
        yPosition += 6;
        pdf.setFontSize(10);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(75, 85, 99);
        pdf.text("📅 Analysis Period:", margin + 8, yPosition);
        
        pdf.setFontSize(9);
        pdf.setTextColor(107, 114, 128);
        pdf.text(`Current: ${sanitizeText(report.period_dates.current)}`, margin + 8, yPosition + 6);
        pdf.text(`Previous: ${sanitizeText(report.period_dates.previous)}`, margin + 100, yPosition + 6);
        
        yPosition += 14;
      }
      
      // Data freshness info
      if (dataFreshness) {
        pdf.setFontSize(8);
        pdf.setFont("helvetica", "italic");
        pdf.setTextColor(156, 163, 175);
        pdf.text(`🕒 ${dataFreshness}`, margin, yPosition);
        yPosition += 8;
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
      
      // KPI Summary Section with website-style cards
      addSectionHeader("📊 Key Performance Indicators", 18);
      
      if (report.high_level && Array.isArray(report.high_level)) {
        // Add description
        addText("Performance metrics comparing current period to previous period:", 10, false, [107, 114, 128], 6);
        
        report.high_level.forEach((metric) => {
          if (!metric || typeof metric !== 'object') {
            console.warn('Invalid metric data, skipping:', metric);
            return;
          }
          
          addKPICard(metric);
        });
      }
      
      // Spend Change Analysis Section with visual likelihood indicators
      if (report.spend_change_analysis && report.spend_change_analysis.length > 0) {
        addSectionHeader("💰 Spend Change Analysis", 16);
        addText("Why spend changed - analysis of potential contributing factors:", 10, false, [107, 114, 128], 6);
        
        report.spend_change_analysis.forEach((reason: any) => {
          checkPageBreak(20);
          
          let likelihoodColor: [number, number, number];
          let likelihoodBg: [number, number, number];
          let likelihoodIcon: string;
          let likelihoodLabel: string;
          
          if (reason.likelihood === "confirmed") {
            likelihoodColor = [5, 150, 105]; // green
            likelihoodBg = [220, 252, 231]; // light green
            likelihoodIcon = "✓";
            likelihoodLabel = "CONFIRMED";
          } else if (reason.likelihood === "likely") {
            likelihoodColor = [59, 130, 246]; // blue
            likelihoodBg = [219, 234, 254]; // light blue
            likelihoodIcon = "●";
            likelihoodLabel = "LIKELY";
          } else {
            likelihoodColor = [217, 119, 6]; // orange
            likelihoodBg = [254, 240, 138]; // light orange
            likelihoodIcon = "?";
            likelihoodLabel = "POSSIBLE";
          }
          
          const cardHeight = reason.details ? 20 : 14;
          const startY = yPosition;
          
          // Draw analysis card
          pdf.setFillColor(likelihoodBg[0], likelihoodBg[1], likelihoodBg[2]);
          pdf.setDrawColor(likelihoodColor[0], likelihoodColor[1], likelihoodColor[2]);
          pdf.setLineWidth(0.5);
          pdf.roundedRect(margin, startY, usableWidth, cardHeight, 3, 3, 'FD');
          
          const cardMargin = margin + 8;
          let cardY = startY + 6;
          
          // Likelihood badge
          const badgeText = `${likelihoodIcon} ${likelihoodLabel}`;
          pdf.setFontSize(9);
          pdf.setFont("helvetica", "bold");
          pdf.setTextColor(likelihoodColor[0], likelihoodColor[1], likelihoodColor[2]);
          pdf.text(badgeText, cardMargin, cardY);
          
          // Reason text
          pdf.setFontSize(11);
          pdf.setFont("helvetica", "normal");
          pdf.setTextColor(31, 41, 55);
          const reasonLines = pdf.splitTextToSize(reason.reason, usableWidth - 20);
          pdf.text(reasonLines, cardMargin, cardY + 6);
          
          // Details (if available)
          if (reason.details) {
            pdf.setFontSize(9);
            pdf.setTextColor(75, 85, 99);
            const detailLines = pdf.splitTextToSize(`Details: ${reason.details}`, usableWidth - 20);
            pdf.text(detailLines, cardMargin, cardY + 12);
          }
          
          yPosition += cardHeight + 6;
        });
      }
      
      // Executive Summary Section with enhanced presentation
      if (report.interpretation) {
        addSectionHeader("📈 Executive Summary", 16);
        
        // Clean and format the interpretation text while preserving international characters
        const cleanInterpretation = (report.interpretation || '')
          .replace(/\*\*(.*?)\*\*/g, '$1') // Remove markdown bold
          .replace(/[\u0000-\u001F\u007F-\u009F\u2028\u2029]+/g, ' ') // Remove only control characters
          .replace(/\s+/g, ' ') // Normalize spaces
          .trim();
        
        // Calculate text height for background box
        const summaryLines = pdf.splitTextToSize(cleanInterpretation, usableWidth - 16);
        const summaryHeight = summaryLines.length * 4.4 + 12;
        
        checkPageBreak(summaryHeight);
        
        // Draw summary background box with subtle gradient effect
        pdf.setFillColor(248, 250, 252); // Very light blue-gray
        pdf.setDrawColor(148, 163, 184); // Subtle border
        pdf.setLineWidth(0.5);
        pdf.roundedRect(margin, yPosition - 2, usableWidth, summaryHeight, 4, 4, 'FD');
        
        // Add a small accent line on the left
        pdf.setFillColor(79, 70, 229); // Indigo accent
        pdf.roundedRect(margin + 4, yPosition + 2, 2, summaryHeight - 8, 1, 1, 'F');
        
        yPosition += 6;
        addText(cleanInterpretation, 11, false, [30, 41, 59], 4);
        yPosition += 6;
      }
      
      // Analyst Notes Section
      if (report.analyst_notes) {
        addSectionHeader("Analyst Notes", 16);
        
        // Add background box for analyst notes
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
      
      // Forecasting Data Section with enhanced visual design
      if (report.forecasting_data) {
        addSectionHeader("🔮 Forecasting & Strategic Insights", 18);
        
        // Overall trend with visual emphasis and background
        if (report.forecasting_data.overall_trend) {
          const trend = report.forecasting_data.overall_trend.charAt(0).toUpperCase() + report.forecasting_data.overall_trend.slice(1);
          const trendColor: [number, number, number] = report.forecasting_data.overall_trend === "positive" ? [5, 150, 105] : 
                                                      report.forecasting_data.overall_trend === "negative" ? [220, 38, 38] : [107, 114, 128];
          
          // Create a highlighted box for overall trend
          checkPageBreak(20);
          const boxHeight = 16;
          const boxColor: [number, number, number] = report.forecasting_data.overall_trend === "positive" ? [220, 252, 231] : 
                          report.forecasting_data.overall_trend === "negative" ? [254, 226, 226] : [249, 250, 251];
          
          pdf.setFillColor(boxColor[0], boxColor[1], boxColor[2]);
          pdf.setDrawColor(trendColor[0], trendColor[1], trendColor[2]);
          pdf.setLineWidth(1);
          pdf.roundedRect(margin, yPosition, usableWidth, boxHeight, 3, 3, 'FD');
          
          // Trend text with icon
          const trendIcon = report.forecasting_data.overall_trend === "positive" ? "📈" : 
                           report.forecasting_data.overall_trend === "negative" ? "📉" : "➡️";
          
          yPosition += 10;
          addText(`${trendIcon} Overall Market Trend: ${trend.toUpperCase()}`, 14, true, trendColor, 8);
        }
        
        // Trend Projections with tabbed design aesthetics
        if (report.forecasting_data.trend_projections && report.forecasting_data.trend_projections.length > 0) {
          addSectionHeader(`📈 Trend Projections (${report.forecasting_data.trend_projections.length} metrics)`, 14, false);
          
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
        
        // Industry Benchmarks with visual performance indicators
        if (report.forecasting_data.industry_benchmarks && report.forecasting_data.industry_benchmarks.length > 0) {
          addSectionHeader(`🏆 Industry Benchmarks (${report.forecasting_data.industry_benchmarks.length})`, 14, false);
          
          report.forecasting_data.industry_benchmarks.forEach((benchmark: any) => {
            const cardHeight = 28;
            checkPageBreak(cardHeight + 5);
            
            const metricName = sanitizeText(benchmark.metric_name || 'Unknown Metric');
            const assessment = (benchmark.performance_assessment || '').replace("_", " ");
            const currentValue = (benchmark.current_value || 0).toFixed(3);
            const percentile = Math.round(benchmark.percentile || 0);
            
            const startY = yPosition;
            
            // Performance color coding
            let performanceColor: [number, number, number];
            let performanceBg: [number, number, number];
            let performanceIcon: string;
            
            if (assessment.includes("excellent") || percentile >= 90) {
              performanceColor = [5, 150, 105]; // green
              performanceBg = [220, 252, 231]; // light green
              performanceIcon = "⭐";
            } else if (assessment.includes("good") || percentile >= 75) {
              performanceColor = [59, 130, 246]; // blue
              performanceBg = [219, 234, 254]; // light blue
              performanceIcon = "💪";
            } else if (assessment.includes("average") || percentile >= 50) {
              performanceColor = [217, 119, 6]; // yellow/orange
              performanceBg = [254, 240, 138]; // light yellow
              performanceIcon = "⚠️";
            } else {
              performanceColor = [220, 38, 38]; // red
              performanceBg = [254, 226, 226]; // light red
              performanceIcon = "📉";
            }
            
            // Draw benchmark card
            pdf.setFillColor(performanceBg[0], performanceBg[1], performanceBg[2]);
            pdf.setDrawColor(performanceColor[0], performanceColor[1], performanceColor[2]);
            pdf.setLineWidth(0.5);
            pdf.roundedRect(margin, startY, usableWidth, cardHeight, 3, 3, 'FD');
            
            const cardMargin = margin + 8;
            let cardY = startY + 6;
            
            // Metric name with icon
            pdf.setFontSize(12);
            pdf.setFont("helvetica", "bold");
            pdf.setTextColor(performanceColor[0], performanceColor[1], performanceColor[2]);
            pdf.text(`${performanceIcon} ${metricName}`, cardMargin, cardY);
            
            // Assessment and percentile
            pdf.setFontSize(10);
            pdf.setFont("helvetica", "bold");
            pdf.text(`${assessment.toUpperCase()} (${percentile}th percentile)`, cardMargin, cardY + 6);
            
            // Current value
            pdf.setFontSize(9);
            pdf.setFont("helvetica", "normal");
            pdf.setTextColor(31, 41, 55);
            pdf.text(`Your Value: ${currentValue}`, cardMargin, cardY + 12);
            
            // Industry range (if available)
            if (benchmark.benchmark_data) {
              const p25 = (benchmark.benchmark_data.p25 || 0).toFixed(3);
              const p75 = (benchmark.benchmark_data.p75 || 0).toFixed(3);
              pdf.setTextColor(107, 114, 128);
              pdf.text(`Industry Range: P25: ${p25}, P75: ${p75}`, cardMargin, cardY + 18);
            }
            
            yPosition += cardHeight + 6;
          });
        }

        // Strategic Insights with enhanced visual design
        if (report.forecasting_data.forecast_insights && report.forecasting_data.forecast_insights.length > 0) {
          addSectionHeader(`💡 Strategic Insights (${report.forecasting_data.forecast_insights.length})`, 14, false);
          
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
        
        // Growth Opportunities with enhanced visual design
        if (report.forecasting_data.growth_opportunities && report.forecasting_data.growth_opportunities.length > 0) {
          addSectionHeader("🚀 Growth Opportunities", 14, false);
          
          report.forecasting_data.growth_opportunities.slice(0, 10).forEach((opp: any) => {
            checkPageBreak(8);
            
            if (typeof opp === 'string' && opp.trim()) {
              try {
                // Safe regex parsing with validation
                const cleanOpp = sanitizeForPDF(opp);
                const match = cleanOpp.match(/(\w+)\s+showing\s+strong\s+([\d.]+)%\s+growth\s+potential\s+over\s+(\d+)\s+(\w+)/);
                
                if (match && match.length >= 5) {
                  const [, metric, rate, period, unit] = match;
                  
                  // Validate all captured groups are non-empty strings
                  if (metric?.trim() && rate?.trim() && period?.trim() && unit?.trim()) {
                    const numericRate = parseFloat(rate);
                    const numericPeriod = parseInt(period, 10);
                    
                    // Validate numeric values are reasonable
                    if (isValidPercentage(numericRate) && numericPeriod > 0 && numericPeriod <= 365) {
                      addText(`+ ${metric}: ${rate}% growth potential (${period} ${unit} forecast)`, 10, false, toMutableColor(PDF_COLORS.success));
                    } else {
                      // Fallback if values are out of reasonable range
                      addText(`+ ${cleanOpp}`, 10, false, toMutableColor(PDF_COLORS.success));
                    }
                  } else {
                    // Fallback if any group is empty
                    addText(`+ ${cleanOpp}`, 10, false, toMutableColor(PDF_COLORS.success));
                  }
                } else {
                  // No regex match, use original text
                  addText(`+ ${cleanOpp}`, 10, false, toMutableColor(PDF_COLORS.success));
                }
              } catch (error) {
                console.warn('Error parsing growth opportunity string:', error);
                addText(`+ ${sanitizeForPDF(opp)}`, 10, false, toMutableColor(PDF_COLORS.success));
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
        
        // Danger Zones with enhanced visual alerts
        if (report.forecasting_data.danger_zones && report.forecasting_data.danger_zones.length > 0) {
          addSectionHeader("⚠️ Risk Alerts & Danger Zones", 14, false);
          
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
