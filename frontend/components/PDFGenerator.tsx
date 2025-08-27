import React from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

interface PDFGeneratorProps {
  report: any;
  onGenerate?: (pdfBlob: Blob) => void;
  className?: string;
}

export default function PDFGenerator({ report, onGenerate, className }: PDFGeneratorProps) {
  const generatePDF = async () => {
    try {
      // Create a temporary container for the PDF content
      const container = document.createElement('div');
      container.style.position = 'fixed';
      container.style.left = '-9999px';
      container.style.top = '-9999px';
      container.style.width = '800px';
      container.style.padding = '20px';
      container.style.backgroundColor = 'white';
      container.style.fontFamily = 'Arial, sans-serif';
      
      // Build the HTML content for the PDF
      container.innerHTML = `
        <div style="max-width: 760px; margin: 0 auto; color: #333;">
          <!-- Header -->
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #e5e7eb; padding-bottom: 20px;">
            <h1 style="font-size: 24px; font-weight: bold; margin: 0 0 10px 0; color: #1f2937;">
              BenchBot Report for ${report.client_name}
            </h1>
            <p style="font-size: 14px; color: #6b7280; margin: 0;">
              ${report.period_label} | ${report.data_freshness}
            </p>
            ${report.period_dates ? `
              <div style="font-size: 12px; color: #6b7280; margin-top: 8px;">
                <div>Current: ${report.period_dates.current}</div>
                <div>Previous: ${report.period_dates.previous}</div>
              </div>
            ` : ''}
          </div>

          <!-- Data Warnings -->
          ${report.data_warnings && report.data_warnings.length > 0 ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #dc2626; margin: 0 0 15px 0;">
                ⚠️ Data Quality Warnings
              </h2>
              ${report.data_warnings.map((warning: any) => `
                <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 6px; padding: 12px; margin-bottom: 10px;">
                  <div style="font-weight: bold; color: #dc2626; margin-bottom: 4px;">
                    ${warning.severity.toUpperCase()} - ${warning.type.replace('_', ' ').toUpperCase()}
                  </div>
                  <div style="color: #7f1d1d;">${warning.message}</div>
                  ${warning.affected_metrics ? `
                    <div style="font-size: 11px; color: #991b1b; margin-top: 4px;">
                      Affects: ${warning.affected_metrics.join(', ')}
                    </div>
                  ` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}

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
                ${report.high_level ? report.high_level.map((metric: any, index: number) => {
                  const formatValue = (label: string, value: number) => {
                    const currencyMetrics = ['Spend', 'CPL', 'CPA', 'CPC', 'CPM'];
                    const percentMetrics = ['CTR', 'CVR'];
                    
                    if (currencyMetrics.includes(label)) {
                      return `$${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                    }
                    if (percentMetrics.includes(label)) {
                      return `${(value * 100).toFixed(2)}%`;
                    }
                    return value.toLocaleString();
                  };
                  
                  const pctChange = metric.pct_change !== null && metric.pct_change !== undefined
                    ? `${metric.pct_change >= 0 ? '+' : ''}${metric.pct_change.toFixed(1)}%`
                    : 'N/A';
                  
                  const confidenceColor = metric.confidence === 'low' ? '#dc2626' : 
                                        metric.confidence === 'medium' ? '#d97706' : '#059669';
                  
                  return `
                    <tr style="border-bottom: 1px solid #e5e7eb; ${index % 2 === 1 ? 'background: #f9fafb;' : ''}">
                      <td style="padding: 8px; font-weight: 500;">
                        ${metric.label}
                        ${metric.definition ? `<br><span style="font-size: 10px; color: #6b7280;">${metric.definition}</span>` : ''}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace;">
                        ${formatValue(metric.label, metric.current)}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace; color: #6b7280;">
                        ${formatValue(metric.label, metric.previous)}
                      </td>
                      <td style="text-align: right; padding: 8px; font-family: monospace; font-weight: bold;">
                        ${metric.trend_direction === 'up' ? '↑' : metric.trend_direction === 'down' ? '↓' : '→'} ${pctChange}
                      </td>
                      <td style="text-align: center; padding: 8px;">
                        <span style="color: ${confidenceColor}; font-weight: bold; font-size: 10px;">
                          ${metric.confidence === 'low' ? '⚠️ LOW' : metric.confidence === 'medium' ? 'MED' : 'HIGH'}
                        </span>
                      </td>
                    </tr>
                  `;
                }).join('') : ''}
              </tbody>
            </table>
          </div>

          <!-- Spend Change Analysis -->
          ${report.spend_change_analysis && report.spend_change_analysis.length > 0 ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                💡 Why Spend Changed
              </h2>
              ${report.spend_change_analysis.map((reason: any) => `
                <div style="margin-bottom: 10px; padding: 10px; background: #f0f9ff; border-left: 4px solid #3b82f6; border-radius: 4px;">
                  <div style="font-weight: bold; color: #1e40af;">
                    ${reason.likelihood === 'confirmed' ? '✅' : reason.likelihood === 'likely' ? '🔵' : '⚪'} ${reason.reason}
                    <span style="font-size: 11px; background: #dbeafe; color: #1d4ed8; padding: 2px 6px; border-radius: 10px; margin-left: 8px;">
                      ${reason.likelihood}
                    </span>
                  </div>
                  ${reason.details ? `<div style="font-size: 11px; color: #1e40af; margin-top: 4px; font-style: italic;">${reason.details}</div>` : ''}
                </div>
              `).join('')}
            </div>
          ` : ''}

          <!-- Executive Summary -->
          ${report.interpretation ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                Executive Summary
              </h2>
              <div style="line-height: 1.6; font-size: 13px;">
                ${report.interpretation.replace(/\n/g, '<br>').replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')}
              </div>
            </div>
          ` : ''}

          <!-- Analyst Notes -->
          ${report.analyst_notes ? `
            <div style="margin-bottom: 25px;">
              <h2 style="font-size: 18px; font-weight: bold; color: #1f2937; margin: 0 0 15px 0;">
                📝 Analyst Notes
              </h2>
              <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 12px; font-size: 13px; line-height: 1.6;">
                ${report.analyst_notes.replace(/\n/g, '<br>')}
              </div>
            </div>
          ` : ''}

          <!-- Footer -->
          <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; text-align: center; font-size: 11px; color: #6b7280;">
            Generated by BenchBot | ${new Date().toLocaleDateString()} | Page 1 of 1
          </div>
        </div>
      `;

      document.body.appendChild(container);

      // Convert to canvas and generate PDF
      const canvas = await html2canvas(container, {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        backgroundColor: '#ffffff'
      });

      document.body.removeChild(container);

      // Create PDF
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
      
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
      
      // Generate blob and trigger download
      const pdfBlob = pdf.output('blob');
      
      if (onGenerate) {
        onGenerate(pdfBlob);
      }
      
      // Trigger download
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `benchbot-report-${report.client_name.replace(/\s+/g, '-').toLowerCase()}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
    } catch (error) {
      console.error('PDF generation failed:', error);
      alert('Failed to generate PDF. Please try again.');
    }
  };

  return (
    <button
      onClick={generatePDF}
      className={`px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 ${className}`}
    >
      📄 Download PDF
    </button>
  );
}