import React from 'react';

interface CSVExporterProps {
  report: any;
  rawData?: any[];
  className?: string;
}

export default function CSVExporter({ report, rawData, className }: CSVExporterProps) {
  const exportToCSV = () => {
    try {
      // Prepare KPI Summary data
      const kpiData = report.high_level ? report.high_level.map((metric: any) => {
        const formatValue = (label: string, value: number) => {
          const currencyMetrics = ['Spend', 'CPL', 'CPA', 'CPC', 'CPM'];
          const percentMetrics = ['CTR', 'CVR'];
          
          if (currencyMetrics.includes(label)) {
            return value; // Keep as number for CSV
          }
          if (percentMetrics.includes(label)) {
            return value * 100; // Convert to percentage
          }
          return value;
        };

        return {
          'Metric': metric.label,
          'Definition': metric.definition || '',
          'Current': formatValue(metric.label, metric.current),
          'Previous': formatValue(metric.label, metric.previous),
          'Percent Change': metric.pct_change || 0,
          'Trend Direction': metric.trend_direction || 'flat',
          'Confidence': metric.confidence || 'high'
        };
      }) : [];

      // Prepare warnings data
      const warningsData = report.data_warnings ? report.data_warnings.map((warning: any) => ({
        'Warning Type': warning.type,
        'Severity': warning.severity,
        'Message': warning.message,
        'Affected Metrics': warning.affected_metrics ? warning.affected_metrics.join('; ') : ''
      })) : [];

      // Prepare spend change analysis
      const spendAnalysisData = report.spend_change_analysis ? report.spend_change_analysis.map((reason: any) => ({
        'Reason': reason.reason,
        'Likelihood': reason.likelihood,
        'Details': reason.details || ''
      })) : [];

      // Create CSV content
      let csvContent = '';

      // Report Header
      csvContent += `BenchBot Report for ${report.client_name}\n`;
      csvContent += `Period: ${report.period_label}\n`;
      csvContent += `Generated: ${report.data_freshness}\n`;
      if (report.period_dates) {
        csvContent += `Current Period: ${report.period_dates.current}\n`;
        csvContent += `Previous Period: ${report.period_dates.previous}\n`;
      }
      csvContent += '\n';

      // KPI Summary Section
      if (kpiData.length > 0) {
        csvContent += 'KPI SUMMARY\n';
        csvContent += Object.keys(kpiData[0]).join(',') + '\n';
        
        kpiData.forEach(row => {
          csvContent += Object.values(row).map(value => {
            // Escape quotes and wrap in quotes if contains comma/quote
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
              return '"' + stringValue.replace(/"/g, '""') + '"';
            }
            return stringValue;
          }).join(',') + '\n';
        });
        csvContent += '\n';
      }

      // Data Warnings Section
      if (warningsData.length > 0) {
        csvContent += 'DATA WARNINGS\n';
        csvContent += Object.keys(warningsData[0]).join(',') + '\n';
        
        warningsData.forEach(row => {
          csvContent += Object.values(row).map(value => {
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
              return '"' + stringValue.replace(/"/g, '""') + '"';
            }
            return stringValue;
          }).join(',') + '\n';
        });
        csvContent += '\n';
      }

      // Spend Change Analysis Section
      if (spendAnalysisData.length > 0) {
        csvContent += 'SPEND CHANGE ANALYSIS\n';
        csvContent += Object.keys(spendAnalysisData[0]).join(',') + '\n';
        
        spendAnalysisData.forEach(row => {
          csvContent += Object.values(row).map(value => {
            const stringValue = String(value);
            if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
              return '"' + stringValue.replace(/"/g, '""') + '"';
            }
            return stringValue;
          }).join(',') + '\n';
        });
        csvContent += '\n';
      }

      // Executive Summary Section
      if (report.interpretation) {
        csvContent += 'EXECUTIVE SUMMARY\n';
        csvContent += 'Content\n';
        const cleanInterpretation = report.interpretation
          .replace(/\*\*/g, '') // Remove markdown bold
          .replace(/\n/g, ' ') // Replace newlines with spaces
          .replace(/"/g, '""'); // Escape quotes
        csvContent += '"' + cleanInterpretation + '"\n';
        csvContent += '\n';
      }

      // Analyst Notes Section
      if (report.analyst_notes) {
        csvContent += 'ANALYST NOTES\n';
        csvContent += 'Notes\n';
        const cleanNotes = report.analyst_notes
          .replace(/\n/g, ' ')
          .replace(/"/g, '""');
        csvContent += '"' + cleanNotes + '"\n';
        csvContent += '\n';
      }

      // Raw Data Section (if available)
      if (rawData && rawData.length > 0) {
        csvContent += 'RAW DATA\n';
        
        // Get headers from first row
        const headers = Object.keys(rawData[0]);
        csvContent += headers.join(',') + '\n';
        
        // Add data rows
        rawData.forEach(row => {
          csvContent += headers.map(header => {
            const value = String(row[header] || '');
            if (value.includes(',') || value.includes('"') || value.includes('\n')) {
              return '"' + value.replace(/"/g, '""') + '"';
            }
            return value;
          }).join(',') + '\n';
        });
      }

      // Create and download file
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `benchbot-report-${report.client_name.replace(/\s+/g, '-').toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

    } catch (error) {
      console.error('CSV export failed:', error);
      alert('Failed to export CSV. Please try again.');
    }
  };

  return (
    <button
      onClick={exportToCSV}
      className={`px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2 ${className}`}
    >
      📊 Export CSV
    </button>
  );
}