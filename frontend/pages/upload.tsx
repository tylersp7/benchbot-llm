import { useState, useCallback } from "react";
import { useDropzone } from "react-dropzone";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import MetricTable from "../components/MetricTable";
import DataWarnings from "../components/DataWarnings";
import SpendChangeAnalysis from "../components/SpendChangeAnalysis";

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "").replace(/\/+$/, "");

function joinUrl(base: string, path: string) {
  const b = (base || "").replace(/\/+$/, "");
  const p = (path || "").replace(/^\/+/, "");
  return `${b}/${p}`;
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
  const [summary, setSummary] = useState<string | null>(null);   // markdown
  const [pdfB64, setPdfB64] = useState<string | null>(null);     // base64 PDF from bundle
  const [filename, setFilename] = useState<string>("benchbot-report.pdf");
  const [debug, setDebug] = useState<any>(null);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [dataQuality, setDataQuality] = useState<any>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [charts, setCharts] = useState<any>(null);
  const [reportData, setReportData] = useState<any>(null);  // Full report data for enhanced components

  const handleUpload = async () => {
    if (!file) return;
    
    // Reset state
    setLoading(true);
    setSummary(null);
    setPdfB64(null);
    setDebug(null);
    setErrors([]);
    setUploadProgress(0);
    setDataQuality(null);
    setCharts(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", clientName || "Test Client");
    formData.append("user", "test-user");
    if (analystNotes) {
      formData.append("analyst_notes", analystNotes);
    }

    try {
      const qs = new URLSearchParams({ format: "bundle", rank_by: rankBy });
      if (topChannels && topChannels > 0) qs.set("top_channels", String(topChannels));
      const url = joinUrl(BACKEND_URL, `/api/generate-report?${qs.toString()}`);

      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + Math.random() * 30, 90));
      }, 200);
      
      const res = await fetch(url, { method: "POST", body: formData });
      const text = await res.text();
      
      clearInterval(progressInterval);
      setUploadProgress(100);

      let data: any = {};
      try { data = JSON.parse(text); } catch {}

      setDebug({ status: res.status, url, body: text });

      if (!res.ok) {
        // Enhanced error handling
        if (data.detail && data.detail.error_code) {
          const error = data.detail;
          setErrors([error.message, ...(error.suggestions || [])]);
        } else {
          setErrors([`Error (${res.status}). See Debug below for details.`]);
        }
        return;
      }

      // Handle response data
      if (data?.report) {
        setReportData(data.report);  // Store full report data
        if (data.report.markdown) {
          setSummary(data.report.markdown);
        }
      } else if (data?.markdown) {
        setSummary(data.markdown);
      }
      
      if (data?.pdf_b64) setPdfB64(data.pdf_b64);
      if (data?.filename) setFilename(data.filename);
      
      // Extract data quality information
      if (data?.report?.metadata?.data_quality) {
        setDataQuality(data.report.metadata.data_quality);
      }
      
      // Extract chart data
      if (data?.charts) {
        setCharts(data.charts);
      }

    } catch (e) {
      console.error(e);
      setErrors(["Network error generating report. Please check your connection and try again."]);
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  const handleDownloadPdf = () => {
    if (!pdfB64) return;
    const blob = b64ToBlob(pdfB64, "application/pdf");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename || `benchbot-report-${clientName.replace(/\s+/g, "-").toLowerCase()}.pdf`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const onDrop = useCallback((acceptedFiles: File[]) => {
    if (acceptedFiles.length > 0) {
      setFile(acceptedFiles[0]);
      setErrors([]);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'text/csv': ['.csv']
    },
    multiple: false,
    maxSize: 10 * 1024 * 1024 // 10MB
  });

  function b64ToBlob(b64: string, mime = "application/octet-stream") {
    const byteChars = atob(b64);
    const byteNums = new Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i);
    const byteArray = new Uint8Array(byteNums);
    return new Blob([byteArray], { type: mime });
  }

  return (
    <div className="max-w-xl mx-auto p-6 space-y-4">
      <h1 className="text-2xl font-bold">Upload CSV</h1>

      <input
        type="text"
        className="w-full border rounded p-2"
        placeholder="Client name"
        value={clientName}
        onChange={(e) => setClientName(e.target.value)}
      />

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-700">Top channels:</label>
        <input
          type="number"
          min={1}
          max={20}
          value={topChannels}
          onChange={(e) => setTopChannels(parseInt(e.target.value || "3", 10))}
          className="w-20 border rounded p-2"
          title="Limit the number of channel sections in the report"
        />

        <label className="text-sm text-gray-700 ml-2">Rank by:</label>
        <select
          value={rankBy}
          onChange={(e) => setRankBy(e.target.value)}
          className="border rounded p-2"
          title="Choose the metric to rank channels by"
        >
          {RANK_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {/* Analyst Notes Section */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-gray-700">Analyst Notes (Optional)</label>
        <textarea
          placeholder="Add context about campaign changes, known issues, or other relevant information..."
          value={analystNotes}
          onChange={(e) => setAnalystNotes(e.target.value)}
          className="w-full border rounded-lg p-3 min-h-[100px] text-sm resize-y"
        />
        <p className="text-xs text-gray-500">
          These notes will be included in the report for additional context.
        </p>
      </div>

      {/* Enhanced File Upload with Drag & Drop */}
      <div
        {...getRootProps()}
        className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
          isDragActive
            ? 'border-blue-400 bg-blue-50'
            : file
            ? 'border-green-400 bg-green-50'
            : 'border-gray-300 hover:border-gray-400'
        }`}
      >
        <input {...getInputProps()} />
        {isDragActive ? (
          <p className="text-blue-600">Drop the CSV file here...</p>
        ) : file ? (
          <div>
            <p className="text-green-600 font-medium">✓ {file.name}</p>
            <p className="text-sm text-gray-500">Click or drag to replace</p>
          </div>
        ) : (
          <div>
            <p className="text-gray-600">Drag & drop a CSV file here, or click to select</p>
            <p className="text-sm text-gray-400 mt-1">Max file size: 10MB</p>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={handleUpload}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          disabled={loading || !file}
        >
          {loading ? (
            <>
              <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
              Processing...
            </>
          ) : (
            "🚀 Generate Report"
          )}
        </button>
        
        {loading && uploadProgress > 0 && (
          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
            <div 
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            ></div>
          </div>
        )}

        <button
          onClick={handleDownloadPdf}
          className="px-6 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          disabled={!pdfB64}
        >
          📄 Download PDF
        </button>
      </div>

      {/* Error Display */}
      {errors.length > 0 && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
          <h3 className="text-red-800 font-semibold mb-2">⚠️ Issues Found</h3>
          <ul className="list-disc list-inside space-y-1 text-red-700">
            {errors.map((error, index) => (
              <li key={index} className="text-sm">{error}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Data Quality Report */}
      {dataQuality && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
          <h3 className="text-blue-800 font-semibold mb-2">📊 Data Quality Report</h3>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="font-medium">Quality Score:</span>
              <span className={`ml-2 px-2 py-1 rounded text-white text-xs ${
                dataQuality.data_quality_score >= 80 ? 'bg-green-500' : 
                dataQuality.data_quality_score >= 60 ? 'bg-yellow-500' : 'bg-red-500'
              }`}>
                {dataQuality.data_quality_score}%
              </span>
            </div>
            <div>
              <span className="font-medium">Rows Processed:</span>
              <span className="ml-2">{dataQuality.cleaned_rows} / {dataQuality.original_rows}</span>
            </div>
          </div>
          {dataQuality.fixes_applied && dataQuality.fixes_applied.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-blue-700 text-sm font-medium">Fixes Applied</summary>
              <ul className="list-disc list-inside mt-1 text-xs text-blue-600 space-y-1">
                {dataQuality.fixes_applied.map((fix: string, index: number) => (
                  <li key={index}>{fix}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* Enhanced Report Display with new components */}
      {reportData && (
        <div className="space-y-6">
          {/* Data Warnings */}
          {reportData.data_warnings && reportData.data_warnings.length > 0 && (
            <DataWarnings warnings={reportData.data_warnings} />
          )}
          
          {/* Spend Change Analysis */}
          {reportData.spend_change_analysis && reportData.spend_change_analysis.length > 0 && (
            <SpendChangeAnalysis reasons={reportData.spend_change_analysis} />
          )}
          
          {/* Enhanced Metrics Table */}
          {reportData.high_level && (
            <div className="bg-white rounded-lg border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">KPI Summary</h3>
              {reportData.period_dates && (
                <div className="text-sm text-gray-600 mb-4 space-y-1">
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
        </div>
      )}

      {/* Report Display */}
      {summary && (
        <div className="p-6 bg-white border border-gray-200 rounded-lg shadow-sm mt-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-bold text-gray-800">📈 Full Report</h2>
            {pdfB64 && (
              <button
                onClick={handleDownloadPdf}
                className="text-sm px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded transition-colors"
              >
                📄 PDF
              </button>
            )}
          </div>
          <div className="prose prose-sm max-w-none">
            <ReactMarkdown 
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => {
                  // Convert children to string to check for placeholder
                  const text = Array.isArray(children) ? children.join('') : String(children);
                  
                  // Replace chart placeholder with actual charts
                  if (text.includes('Charts will be displayed here when viewing the HTML report')) {
                    console.log('Found chart placeholder, charts available:', !!charts, charts ? Object.keys(charts) : 'none');
                    
                    return charts && (charts.spend_chart || charts.ctr_chart) ? (
                      <div className="space-y-6 not-prose">
                        {charts.spend_chart && (
                          <div className="bg-gray-50 p-4 rounded-lg">
                            <img 
                              src={`data:image/png;base64,${charts.spend_chart}`}
                              alt="Spend by Week Chart"
                              className="w-full max-w-2xl mx-auto"
                            />
                          </div>
                        )}
                        {charts.ctr_chart && (
                          <div className="bg-gray-50 p-4 rounded-lg">
                            <img 
                              src={`data:image/png;base64,${charts.ctr_chart}`}
                              alt="CTR by Week Chart"
                              className="w-full max-w-2xl mx-auto"
                            />
                          </div>
                        )}
                      </div>
                    ) : null;
                  }
                  return <p>{children}</p>;
                }
              }}
            >
              {summary}
            </ReactMarkdown>
          </div>
        </div>
      )}

      {/* Debug Information */}
      {debug && process.env.NODE_ENV === 'development' && (
        <details className="text-sm border border-gray-200 rounded">
          <summary className="cursor-pointer p-2 bg-gray-50 hover:bg-gray-100">🔍 Debug Information</summary>
          <pre className="bg-gray-50 p-4 text-xs overflow-auto max-h-60">
            {JSON.stringify(debug, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}

