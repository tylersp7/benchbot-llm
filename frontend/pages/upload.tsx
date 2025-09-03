import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import dynamic from "next/dynamic";

// Lazy load markdown renderer to reduce initial bundle size
const ReactMarkdown = dynamic(() => import("react-markdown"), {
  loading: () => <div className="animate-pulse bg-gray-100 h-48 rounded"></div>
});

// Import remarkGfm normally since it's just a plugin config
import remarkGfm from "remark-gfm";
import MetricTable from "../components/MetricTable";
import DataWarnings from "../components/DataWarnings";

// Lazy load heavy components to reduce initial bundle size
const SpendChangeAnalysis = dynamic(() => import("../components/SpendChangeAnalysis"), {
  loading: () => <div className="animate-pulse bg-gray-200 h-32 rounded"></div>
});

const ClientCharts = dynamic(() => import("../components/ClientCharts"), {
  loading: () => <div className="animate-pulse bg-gray-200 h-64 rounded"></div>
});

const PDFGenerator = dynamic(() => import("../components/PDFGenerator"), {
  loading: () => <div className="animate-pulse bg-gray-200 h-12 rounded"></div>
});

const CSVExporter = dynamic(() => import("../components/CSVExporter"), {
  loading: () => <div className="animate-pulse bg-gray-200 h-12 rounded"></div>
});

const ForecastingInsights = dynamic(() => import("../components/ForecastingInsights").then(mod => ({ default: mod.ForecastingInsights })), {
  loading: () => <div className="animate-pulse bg-gray-200 h-48 rounded"></div>
});
import { 
  isValidFile, 
  isValidCSVFile, 
  isFileSizeValid, 
  isValidReportFormData,
  isValidOpenAIResponse,
  safeJsonParse
} from "../lib/type-guards";

// No longer needed - using local API routes
// const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "").replace(/\/+$/, "");

// Helper function to generate markdown from structured report data
function generateMarkdownFromReport(report: any): string {
  const lines: string[] = [];

  // Title and header
  lines.push(`# BenchBot Report for ${report.client_name}`);
  lines.push("");
  lines.push(`**Period:** ${report.period_label}`);

  if (report.period_dates) {
    lines.push(`**Current Period:** ${report.period_dates.current}`);
    lines.push(`**Previous Period:** ${report.period_dates.previous}`);
  }

  if (report.timezone) {
    lines.push(`**Timezone:** ${report.timezone}`);
  }

  if (report.data_freshness) {
    lines.push(`*${report.data_freshness}*`);
  }

  lines.push("");

  // Data warnings section
  if (report.data_warnings && report.data_warnings.length > 0) {
    lines.push("## ⚠️ Data Quality Warnings");
    lines.push("");
    report.data_warnings.forEach((warning: any) => {
      const emoji =
        warning.severity === "high"
          ? "🔴"
          : warning.severity === "medium"
            ? "🟡"
            : "🟢";
      lines.push(`${emoji} **${warning.message}**`);
      if (warning.affected_metrics && warning.affected_metrics.length > 0) {
        lines.push(`   *Affects: ${warning.affected_metrics.join(", ")}*`);
      }
    });
    lines.push("");
  }

  // Executive Summary
  if (report.interpretation) {
    lines.push("## Executive Summary");
    lines.push("");
    lines.push(report.interpretation);
    lines.push("");
  }

  // Spend change analysis
  if (report.spend_change_analysis && report.spend_change_analysis.length > 0) {
    lines.push("## 💡 Why Spend Changed");
    lines.push("");
    report.spend_change_analysis.forEach((reason: any) => {
      const emoji =
        reason.likelihood === "confirmed"
          ? "✅"
          : reason.likelihood === "likely"
            ? "🔵"
            : "⚪";
      lines.push(`${emoji} **${reason.reason}** (${reason.likelihood})`);
      if (reason.details) {
        lines.push(`   *${reason.details}*`);
      }
    });
    lines.push("");
  }

  // Charts placeholder
  lines.push("## 📊 Performance Charts");
  lines.push("");
  lines.push("*Interactive charts are displayed above this section.*");
  lines.push("");

  // Analyst notes
  if (report.analyst_notes) {
    lines.push("## 📝 Analyst Notes");
    lines.push("");
    lines.push(report.analyst_notes);
    lines.push("");
  }

  return lines.join("\n");
}

const RANK_OPTIONS = [
  { value: "spend", label: "Spend (desc)" },
  { value: "conversions", label: "Conversions (desc)" },
  { value: "leads", label: "Leads (desc)" },
  { value: "clicks", label: "Clicks (desc)" },
  { value: "impressions", label: "Impressions (desc)" },
  { value: "ctr", label: "CTR (desc)" },
  { value: "cvr", label: "CVR (desc)" },
  { value: "cpl", label: "CPL (asc)" },
  { value: "cpa", label: "CPA (asc)" },
];

export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [clientName, setClientName] = useState("Acme Co");
  const [topChannels, setTopChannels] = useState<number>(3);
  const [rankBy, setRankBy] = useState<string>("spend");
  const [analystNotes, setAnalystNotes] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null); // markdown
  const [debug, setDebug] = useState<any>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [reportData, setReportData] = useState<any>(null); // Full enhanced report data
  const [rawData, setRawData] = useState<any[]>([]); // Raw CSV data for charts

  // NEW: Forecasting options
  const [enableForecasting, setEnableForecasting] = useState<boolean>(false);
  const [industry, setIndustry] = useState<string>("b2b_saas");

  const handleUpload = async () => {
    if (!file) return;

    // Reset state
    setLoading(true);
    setSummary(null);
    setDebug(null);
    setErrors([]);
    setUploadProgress(0);
    setReportData(null);
    setRawData([]);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", clientName || "Test Client");
    if (analystNotes) {
      formData.append("analyst_notes", analystNotes);
    }

    // NEW: Add forecasting options to form data
    formData.append("enable_forecasting", enableForecasting.toString());
    formData.append("industry", industry);

    try {
      // Use local Vercel API route instead of external backend
      const url = `/api/generate-report`;

      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + Math.random() * 30, 90));
      }, 200);

      const res = await fetch(url, {
        method: "POST",
        body: formData,
        // API key validation handled server-side - no client-side API keys
      });
      const text = await res.text();

      clearInterval(progressInterval);
      setUploadProgress(100);

      const data = safeJsonParse(text, (value): value is any => typeof value === 'object');
      
      setDebug({ status: res.status, url, body: text });

      if (!res.ok) {
        // Enhanced error handling with type validation
        if (data && typeof data === 'object' && 'detail' in data && data.detail && typeof data.detail === 'object') {
          const detail = data.detail as any;
          if ('error_code' in detail) {
            setErrors([detail.message, ...(detail.suggestions || [])]);
          } else {
            setErrors([`Error (${res.status}). See Debug below for details.`]);
          }
        } else {
          setErrors([`Error (${res.status}). See Debug below for details.`]);
        }
        return;
      }

      if (!data) {
        setErrors(["Invalid response format from server"]);
        return;
      }

      // Handle response data from simplified API with validation
      if (data?.report) {
        // Validate report structure before using
        if (isValidOpenAIResponse(data.report)) {
          setReportData(data.report); // Store enhanced report data

          // Generate markdown from structured data for display
          const markdownContent = generateMarkdownFromReport(data.report);
          setSummary(markdownContent);
        } else {
          console.warn("Invalid report structure received:", data.report);
          setReportData(data.report); // Still store it but log warning
          const markdownContent = generateMarkdownFromReport(data.report);
          setSummary(markdownContent);
        }
      }

      // No more separate PDF generation - handled by client-side component
      // Extract raw data for charts
      if (data?.rawData) {
        setRawData(data.rawData); // Store raw data for client-side charts
      }
    } catch (e) {
      console.error(e);
      setErrors([
        "Network error generating report. Please check your connection and try again.",
      ]);
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  // PDF download now handled by PDFGenerator component

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      const file = acceptedFiles[0];
      
      // Validate file with type guards
      if (!isValidFile(file)) {
        setErrors(["Invalid file object"]);
        return;
      }
      
      if (!isValidCSVFile(file)) {
        setErrors(["Please upload a CSV file"]);
        return;
      }
      
      if (!isFileSizeValid(file)) {
        setErrors(["File is too large. Maximum size is 10MB"]);
        return;
      }
      
      setFile(file);
      setErrors([]);
    }
  }, []);

  const onDropRejected = useCallback((rejectedFiles: any[]) => {
    const errors: string[] = [];
    rejectedFiles.forEach((rejection) => {
      rejection.errors.forEach((error: any) => {
        if (error.code === 'file-too-large') {
          errors.push(`File is too large. Maximum size is 10MB.`);
        } else if (error.code === 'file-invalid-type') {
          errors.push(`Invalid file type. Only CSV files are allowed.`);
        } else {
          errors.push(`File error: ${error.message}`);
        }
      });
    });
    setErrors(errors);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDropRejected,
    accept: {
      "text/csv": [".csv"],
    },
    multiple: false,
    maxSize: 10 * 1024 * 1024, // 10MB
  });

  // b64ToBlob function no longer needed - using client-side PDF generation

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-6">
      {/* Form Section - Constrained Width */}
      <div className="mx-auto max-w-2xl space-y-4">
        <h1 className="text-2xl font-bold">Upload CSV</h1>

      <input
        type="text"
        className="w-full rounded border p-2"
        placeholder="Client name"
        value={clientName}
        onChange={e => setClientName(e.target.value)}
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-700">Top channels:</label>
        <input
          type="number"
          min={1}
          max={20}
          value={topChannels}
          onChange={e => setTopChannels(parseInt(e.target.value || "3", 10))}
          className="w-20 rounded border p-2"
          title="Limit the number of channel sections in the report"
        />

        <label className="ml-2 text-sm text-gray-700">Rank by:</label>
        <select
          value={rankBy}
          onChange={e => setRankBy(e.target.value)}
          className="rounded border p-2"
          title="Choose the metric to rank channels by"
        >
          {RANK_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Analyst Notes Section */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-700">
          Analyst Notes (Optional)
        </label>
        <textarea
          placeholder="Add context about campaign changes, known issues, or other relevant information..."
          value={analystNotes}
          onChange={e => setAnalystNotes(e.target.value)}
          className="min-h-[100px] w-full resize-y rounded-lg border p-3 text-sm"
        />
        <p className="text-xs text-gray-500">
          These notes will be included in the report for additional context.
        </p>
      </div>

      {/* NEW: Forecasting Options Section */}
      <div className="space-y-3 rounded-lg border border-blue-200 bg-gradient-to-r from-blue-50 to-purple-50 p-4">
        <div className="flex items-center space-x-2">
          <span className="text-2xl">🔮</span>
          <h3 className="text-sm font-medium text-gray-900">
            Forecasting & Benchmarking (Beta)
          </h3>
        </div>

        <div className="flex items-center space-x-3">
          <label className="flex cursor-pointer items-center space-x-2">
            <input
              type="checkbox"
              checked={enableForecasting}
              onChange={e => setEnableForecasting(e.target.checked)}
              className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm font-medium text-gray-700">
              Enable Forecasting
            </span>
          </label>

          {enableForecasting && (
            <div className="flex items-center space-x-2">
              <label className="text-sm text-gray-600">Industry:</label>
              <select
                value={industry}
                onChange={e => setIndustry(e.target.value)}
                className="rounded border px-2 py-1 text-sm"
              >
                <option value="b2b_saas">B2B SaaS</option>
                <option value="ecommerce">E-commerce</option>
                <option value="healthcare">Healthcare</option>
                <option value="real_estate">Real Estate</option>
                <option value="professional_services">
                  Professional Services
                </option>
              </select>
            </div>
          )}
        </div>

        {enableForecasting && (
          <p className="rounded bg-white bg-opacity-80 p-2 text-xs text-gray-600">
            ⚡ Includes 7/14/30-day trend projections, industry benchmarking,
            danger zone detection, and strategic recommendations
          </p>
        )}
      </div>

      {/* Enhanced File Upload with Drag & Drop */}
      <div
        {...getRootProps()}
        className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
          isDragActive
            ? "border-blue-400 bg-blue-50"
            : file
              ? "border-green-400 bg-green-50"
              : "border-gray-300 hover:border-gray-400"
        }`}
      >
        <input {...getInputProps()} />
        {isDragActive ? (
          <p className="text-blue-600">Drop the CSV file here...</p>
        ) : file ? (
          <div>
            <p className="font-medium text-green-600">✓ {file.name}</p>
            <p className="text-sm text-gray-500">Click or drag to replace</p>
          </div>
        ) : (
          <div>
            <p className="text-gray-600">
              Drag & drop a CSV file here, or click to select
            </p>
            <p className="mt-1 text-sm text-gray-400">Max file size: 10MB</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleUpload}
          className="flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={loading || !file}
        >
          {loading ? (
            <>
              <div className="h-4 w-4 animate-spin rounded-full border-b-2 border-white"></div>
              Processing...
            </>
          ) : (
            "🚀 Generate Report"
          )}
        </button>

        {loading && uploadProgress > 0 && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
            <div
              className="h-2 rounded-full bg-blue-600 transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            ></div>
          </div>
        )}

        {/* PDF download now handled by PDFGenerator component in enhanced display */}
      </div>

      {/* Error Display */}
      {errors.length > 0 && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4">
          <h3 className="mb-2 font-semibold text-red-800">⚠️ Issues Found</h3>
          <ul className="list-inside list-disc space-y-1 text-red-700">
            {errors.map((error, index) => (
              <li key={index} className="text-sm">
                {error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Data Quality is now handled by the enhanced warnings system above */}
      </div>

      {/* Enhanced Report Display with new components - Full Width */}
      {reportData && (
        <div className="space-y-6">
          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3 rounded-lg bg-gray-50 p-4">
            <PDFGenerator report={reportData} className="flex-1 sm:flex-none" />
            <CSVExporter
              report={reportData}
              rawData={rawData}
              className="flex-1 sm:flex-none"
            />
          </div>

          {/* Data Warnings */}
          {reportData.data_warnings && reportData.data_warnings.length > 0 && (
            <DataWarnings warnings={reportData.data_warnings} />
          )}

          {/* Spend Change Analysis */}
          {reportData.spend_change_analysis &&
            reportData.spend_change_analysis.length > 0 && (
              <SpendChangeAnalysis reasons={reportData.spend_change_analysis} />
            )}

          {/* Enhanced Metrics Table */}
          {reportData.high_level && (
            <div className="rounded-lg border border-gray-200 bg-white p-6">
              <h3 className="mb-4 text-lg font-semibold text-gray-900">
                KPI Summary
              </h3>
              {reportData.period_dates && (
                <div className="mb-4 space-y-1 text-sm text-gray-600">
                  <div>📅 Current: {reportData.period_dates.current}</div>
                  <div>📅 Previous: {reportData.period_dates.previous}</div>
                  {reportData.data_freshness && (
                    <div className="italic">🕐 {reportData.data_freshness}</div>
                  )}
                </div>
              )}
              <MetricTable metrics={reportData.high_level} />
            </div>
          )}

          {/* Client-Side Interactive Charts */}
          {rawData && rawData.length > 0 && (
            <div className="rounded-lg border border-gray-200 bg-white p-6">
              <ClientCharts rawData={rawData} />
            </div>
          )}

          {/* NEW: Forecasting Insights */}
          {reportData.forecasting_data && (
            <ForecastingInsights
              forecastingData={reportData.forecasting_data}
              className="mt-6"
            />
          )}
        </div>
      )}

      {/* Report Display */}
      {summary && (
        <div className="mt-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold text-gray-800">📈 Full Report</h2>
          </div>
          <div className="prose prose-sm max-w-none">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => {
                  // Convert children to string to check for placeholder
                  const text = Array.isArray(children)
                    ? children.join("")
                    : String(children);

                  // Charts are now handled separately above, so just show a reference
                  if (
                    text.includes(
                      "Interactive charts are displayed above this section"
                    )
                  ) {
                    return (
                      <div className="not-prose rounded-lg border border-blue-200 bg-blue-50 p-4">
                        <p className="font-medium text-blue-800">
                          📊 Interactive charts are displayed in the section
                          above
                        </p>
                      </div>
                    );
                  }
                  return <p>{children}</p>;
                },
              }}
            >
              {summary}
            </ReactMarkdown>
          </div>
        </div>
      )}

      {/* Debug Information */}
      {debug && process.env.NODE_ENV === "development" && (
        <details className="rounded border border-gray-200 text-sm">
          <summary className="cursor-pointer bg-gray-50 p-2 hover:bg-gray-100">
            🔍 Debug Information
          </summary>
          <pre className="max-h-60 overflow-auto bg-gray-50 p-4 text-xs">
            {JSON.stringify(debug, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
