import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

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
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);   // markdown
  const [pdfB64, setPdfB64] = useState<string | null>(null);     // base64 PDF from bundle
  const [filename, setFilename] = useState<string>("benchbot-report.pdf");
  const [debug, setDebug] = useState<any>(null);

  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setSummary(null);
    setPdfB64(null);
    setDebug(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", clientName || "Test Client");
    formData.append("user", "test-user");

    try {
      const qs = new URLSearchParams({ format: "bundle", rank_by: rankBy });
      if (topChannels && topChannels > 0) qs.set("top_channels", String(topChannels));
      const url = joinUrl(BACKEND_URL, `/api/generate-report?${qs.toString()}`);

      const res = await fetch(url, { method: "POST", body: formData });
      const text = await res.text();

      let data: any = {};
      try { data = JSON.parse(text); } catch {}

      setDebug({ status: res.status, url, body: text });

      if (!res.ok) {
        setSummary(`Error (${res.status}). See Debug below.`);
        return;
      }

      if (data?.markdown) setSummary(data.markdown);
      if (data?.pdf_b64) setPdfB64(data.pdf_b64);
      if (data?.filename) setFilename(data.filename);

    } catch (e) {
      console.error(e);
      setSummary("Network error generating report.");
    } finally {
      setLoading(false);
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

      <input
        type="file"
        accept=".csv"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />

      <div className="flex items-center gap-2">
        <button
          onClick={handleUpload}
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          disabled={loading || !file}
        >
          {loading ? "Processing..." : "Generate Report"}
        </button>

        <button
          onClick={handleDownloadPdf}
          className="px-4 py-2 bg-emerald-600 text-white rounded hover:bg-emerald-700 disabled:opacity-50"
          disabled={!pdfB64}
        >
          Download PDF
        </button>
      </div>

      {summary && (
        <div className="p-4 bg-gray-100 rounded">
          <h2 className="font-semibold mb-2">Report</h2>
          <div className="prose prose-sm max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {summary}
            </ReactMarkdown>
          </div>
        </div>
      )}

      {debug && (
        <details className="text-sm">
          <summary className="cursor-pointer">Debug</summary>
          <pre className="bg-gray-50 p-2 rounded overflow-auto">
            {JSON.stringify(debug, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}

