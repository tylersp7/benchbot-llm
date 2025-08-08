import { useState } from "react";

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL || "").replace(/\/+$/, ""); // set in Vercel + .env.local

function joinUrl(base: string, path: string) {
  const b = (base || "").replace(/\/+$/, "");
  const p = (path || "").replace(/^\/+/, "");
  return `${b}/${p}`;
}


export default function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [clientName, setClientName] = useState("Acme Co");
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [debug, setDebug] = useState<any>(null);


  const handleUpload = async () => {
    if (!file) return;
    setLoading(true);
    setSummary(null);
    setDebug(null);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", clientName || "Test Client"); // MUST match FastAPI
    formData.append("user", "test-user");                        // MUST match FastAPI

    try {
      const url = joinUrl(BACKEND_URL, "/api/generate-report");
      const res = await fetch(url, { method: "POST", body: formData });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch {}
      setDebug({ status: res.status, url, body: text });

      if (!res.ok) {
        console.error("Backend error:", res.status, text);
        setSummary(`Error (${res.status}). See Debug below.`);
        return;
      }

      if (data?.report) {
        setSummary(data.report);
      } else {
        console.warn("Unexpected response shape:", text);
        setSummary("No summary returned (missing `report`). See Debug below.");
      }
    } catch (e) {
      console.error(e);
      setSummary("Network error generating report.");
    } finally {
      setLoading(false);
    }
  };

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

      <input
        type="file"
        accept=".csv"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />

      <button
        onClick={handleUpload}
        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
        disabled={loading || !file}
      >
        {loading ? "Processing..." : "Generate Report"}
      </button>

      {summary && (
        <div className="p-4 bg-gray-100 rounded whitespace-pre-wrap">
          <h2 className="font-semibold mb-2">AI Summary</h2>
          {summary}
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

