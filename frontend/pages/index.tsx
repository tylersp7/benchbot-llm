import { useState } from "react";
import Head from "next/head";
import Papa from "papaparse";

/**
 * Simplified BenchBot Landing Page
 *
 * REASONING:
 * Complete redesign focusing on the core value proposition:
 * "From CSV to Client Report in 60 Seconds"
 *
 * DESIGN DECISIONS:
 * - No authentication (API key only)
 * - Direct CSV upload and processing
 * - Email delivery instead of PDF download
 * - Clear pricing: $5 per report
 */

export default function SimplifiedHome() {
  const [apiKey, setApiKey] = useState("");
  const [email, setEmail] = useState("");
  const [clientName, setClientName] = useState("");
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [showDemo, setShowDemo] = useState(false);

  // Parse CSV and generate report
  const handleGenerateReport = async () => {
    setLoading(true);
    setError("");
    setSuccess(false);

    try {
      // Parse CSV file
      const csvData = await new Promise((resolve, reject) => {
        Papa.parse(csvFile!, {
          header: true,
          complete: results => resolve(results.data),
          error: err => reject(err),
        });
      });

      // Generate report via API
      const reportResponse = await fetch("/api/generate-report-json", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify({
          csvData,
          clientName: clientName || "Client",
          email,
        }),
      });

      if (!reportResponse.ok) {
        const errorData = await reportResponse.json();
        throw new Error(
          errorData.error ||
            `Failed to generate report (${reportResponse.status})`
        );
      }

      const { report } = await reportResponse.json();

      // Send email with report
      const emailResponse = await fetch("/api/send-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          to: email,
          report,
          sendCopy: true,
        }),
      });

      if (!emailResponse.ok) {
        throw new Error("Failed to send email");
      }

      setSuccess(true);
      // Reset form
      setTimeout(() => {
        setCsvFile(null);
        setClientName("");
        setEmail("");
      }, 3000);
    } catch (err) {
      setError(err.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>BenchBot - From CSV to Client Report in 60 Seconds</title>
        <meta
          name="description"
          content="Stop spending hours on client reports. Upload your CSV, get professional AI-powered insights instantly."
        />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        {/* Header */}
        <header className="mx-auto max-w-7xl px-6 py-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600"></div>
              <span className="text-2xl font-bold text-gray-900">BenchBot</span>
            </div>
            <nav className="flex items-center space-x-6">
              <button
                onClick={() => {
                  setShowDemo(true);
                  // Scroll to sample report section
                  setTimeout(() => {
                    document.getElementById("sample-report")?.scrollIntoView({
                      behavior: "smooth",
                      block: "start",
                    });
                  }, 100);
                }}
                className="text-gray-600 hover:text-gray-900"
              >
                View Sample Report
              </button>
              <a
                href="https://buy.stripe.com/test_8wM03z4gN0Zd7IcaEE"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700"
              >
                Get API Key ($5/report)
              </a>
            </nav>
          </div>
        </header>

        {/* Hero Section */}
        <section className="mx-auto max-w-4xl px-6 py-16 text-center">
          <h1 className="mb-6 text-5xl font-bold text-gray-900">
            From CSV to Client Report
            <br />
            <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              in 60 Seconds
            </span>
          </h1>
          <p className="mb-8 text-xl text-gray-600">
            Stop spending 3-5 hours per week on client reporting.
            <br />
            Upload your marketing data, get AI-powered insights instantly.
          </p>

          {/* Value Props */}
          <div className="mb-12 grid grid-cols-3 gap-6">
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">⚡</div>
              <h3 className="mb-1 font-semibold">60 Second Reports</h3>
              <p className="text-sm text-gray-600">From upload to delivery</p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">🤖</div>
              <h3 className="mb-1 font-semibold">AI Insights</h3>
              <p className="text-sm text-gray-600">
                Writes like your best analyst
              </p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">💰</div>
              <h3 className="mb-1 font-semibold">$5 Per Report</h3>
              <p className="text-sm text-gray-600">Pass cost to clients</p>
            </div>
          </div>
        </section>

        {/* Report Generator */}
        <section className="mx-auto max-w-2xl px-6 py-12">
          <div className="rounded-2xl bg-white p-8 shadow-xl">
            <h2 className="mb-6 text-center text-2xl font-bold">
              Generate Your Report
            </h2>

            {/* Step 1: API Key */}
            <div className="mb-6">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Step 1: Enter Your API Key
              </label>
              <input
                type="text"
                placeholder="Your API key (get one for $5/report)"
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500"
              />
              {!apiKey && (
                <p className="mt-2 text-sm text-gray-500">
                  Don't have an API key?{" "}
                  <a
                    href="https://buy.stripe.com/test_8wM03z4gN0Zd7IcaEE"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 hover:text-indigo-500"
                  >
                    Get one instantly
                  </a>
                </p>
              )}
            </div>

            {/* Step 2: Client Info */}
            <div className="mb-6">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Step 2: Client Information
              </label>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Client name (e.g., Acme Corp)"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-indigo-500"
                />
                <input
                  type="email"
                  placeholder="Email to send report"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Step 3: CSV Upload */}
            <div className="mb-8">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                Step 3: Upload Marketing Data (CSV)
              </label>
              <div className="relative">
                <input
                  type="file"
                  accept=".csv"
                  onChange={e => setCsvFile(e.target.files?.[0] || null)}
                  className="hidden"
                  id="csv-upload"
                />
                <label
                  htmlFor="csv-upload"
                  className="flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 px-4 py-8 transition-colors hover:border-indigo-500"
                >
                  {csvFile ? (
                    <>
                      <svg
                        className="mb-2 h-8 w-8 text-green-500"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <span className="text-gray-700">{csvFile.name}</span>
                      <span className="mt-1 text-sm text-gray-500">
                        Click to change file
                      </span>
                    </>
                  ) : (
                    <>
                      <svg
                        className="mb-2 h-8 w-8 text-gray-400"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                        />
                      </svg>
                      <span className="text-gray-700">
                        Drop CSV here or click to browse
                      </span>
                      <span className="mt-1 text-sm text-gray-500">
                        Supports Meta, Google, TikTok exports
                      </span>
                    </>
                  )}
                </label>
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Required columns: Spend, Impressions, Clicks, Leads, Conversions
              </p>
            </div>

            {/* Generate Button */}
            <button
              onClick={handleGenerateReport}
              disabled={!apiKey || !csvFile || !email || loading}
              className={`w-full rounded-lg py-4 font-semibold transition-all ${
                !apiKey || !csvFile || !email || loading
                  ? "cursor-not-allowed bg-gray-300 text-gray-500"
                  : "transform bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:scale-[1.02] hover:from-indigo-700 hover:to-purple-700"
              }`}
            >
              {loading ? (
                <span className="flex items-center justify-center">
                  <svg
                    className="mr-3 h-5 w-5 animate-spin"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                      fill="none"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Generating Report...
                </span>
              ) : (
                "Generate & Send Report"
              )}
            </button>

            {/* Success Message */}
            {success && (
              <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4">
                <div className="flex items-center">
                  <svg
                    className="mr-2 h-5 w-5 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span className="text-green-800">
                    Report sent successfully! Check your email.
                  </span>
                </div>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4">
                <div className="flex items-center">
                  <svg
                    className="mr-2 h-5 w-5 text-red-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span className="text-red-800">{error}</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Sample Report Preview */}
        {showDemo && (
          <section id="sample-report" className="mx-auto max-w-4xl px-6 py-12">
            <div className="rounded-2xl bg-white p-8 shadow-xl">
              <h3 className="mb-4 text-xl font-bold">Sample Report Preview</h3>

              {/* Email-style header preview */}
              <div className="mb-6 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white">
                <h4 className="mb-1 text-lg font-semibold">
                  Weekly Performance Report
                </h4>
                <p className="opacity-90">Acme Testing</p>
                <p className="text-sm opacity-80">
                  Generated on December 15, 2024
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-6">
                {/* Executive Summary */}
                <div className="mb-6 border-l-4 border-green-500 bg-green-50 p-4">
                  <h4 className="mb-2 font-semibold text-green-800">
                    Executive Summary
                  </h4>
                  <p className="text-sm italic text-green-700">
                    This period shows strong overall performance with
                    significant improvements in conversion efficiency. Total
                    spend increased by 18% while maintaining cost efficiency,
                    resulting in a 42% increase in total conversions.
                  </p>
                </div>

                {/* Key Metrics Table */}
                <h4 className="mb-3 font-semibold">Key Performance Metrics</h4>
                <div className="mb-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="p-2 text-left font-medium">Metric</th>
                        <th className="p-2 text-right font-medium">Current</th>
                        <th className="p-2 text-right font-medium">Previous</th>
                        <th className="p-2 text-right font-medium">Change</th>
                      </tr>
                    </thead>
                    <tbody className="text-gray-700">
                      <tr className="border-b">
                        <td className="p-2">Spend</td>
                        <td className="p-2 text-right font-semibold">
                          $12,450.00
                        </td>
                        <td className="p-2 text-right">$10,534.00</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +18.2%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">Leads</td>
                        <td className="p-2 text-right font-semibold">287</td>
                        <td className="p-2 text-right">202</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +42.1%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">Conversions</td>
                        <td className="p-2 text-right font-semibold">68</td>
                        <td className="p-2 text-right">48</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +41.7%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">CPL</td>
                        <td className="p-2 text-right font-semibold">$43.38</td>
                        <td className="p-2 text-right">$52.15</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          -16.8%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h4 className="mb-3 font-semibold">Key Insights</h4>
                <ul className="mb-6 space-y-2 text-sm text-gray-700">
                  <li>
                    • Advertising spend increased by 18.2% this week, indicating
                    expanded campaign reach with improved efficiency metrics
                  </li>
                  <li>
                    • Lead generation improved by 42.1% compared to last week,
                    demonstrating highly effective campaign performance
                  </li>
                  <li>
                    • Cost per lead improved by 16.8%, indicating more efficient
                    lead generation and better targeting this week
                  </li>
                </ul>

                <div className="border-l-4 border-yellow-400 bg-yellow-50 p-4">
                  <h4 className="mb-2 font-semibold text-yellow-800">
                    Strategic Recommendations
                  </h4>
                  <ol className="space-y-2 text-sm text-yellow-700">
                    <li>
                      1. Continue monitoring current campaign performance and
                      maintain successful strategies while expanding reach
                    </li>
                    <li>
                      2. Scale successful campaigns gradually while testing new
                      audience segments for additional growth opportunities
                    </li>
                  </ol>
                </div>
              </div>
              <div className="mt-6 flex justify-center space-x-4">
                <a
                  href="/sample-report.html"
                  target="_blank"
                  className="inline-flex transform items-center rounded-lg border border-indigo-600 bg-white px-6 py-3 text-indigo-600 transition-all hover:scale-[1.02] hover:bg-indigo-50"
                  title="View complete sample report in new tab"
                >
                  <svg
                    className="mr-2 h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                  View Full Report
                </a>
                <a
                  href="/api/create-sample-pdf"
                  download="Acme_Testing_Sample_Report.pdf"
                  className="inline-flex transform items-center rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-3 text-white transition-all hover:scale-[1.02] hover:from-indigo-700 hover:to-purple-700"
                  title="Download sample report as PDF"
                >
                  <svg
                    className="mr-2 h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  Download Sample PDF
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Social Proof */}
        <section className="mx-auto max-w-4xl px-6 py-16">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold">
              Trusted by Growing Agencies
            </h2>
            <p className="text-gray-600">
              Join agencies saving 3-5 hours per week on reporting
            </p>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "Cut our reporting time by 80%. Clients love the professional
                insights."
              </p>
              <p className="font-semibold">Sarah M.</p>
              <p className="text-sm text-gray-500">Digital Marketing Agency</p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "Finally, reports that write themselves. Worth every penny."
              </p>
              <p className="font-semibold">Mike R.</p>
              <p className="text-sm text-gray-500">Performance Marketing</p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "The $5 per report pays for itself in time saved."
              </p>
              <p className="font-semibold">Jennifer L.</p>
              <p className="text-sm text-gray-500">Meta Ads Specialist</p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-gray-200 px-6 py-12">
          <div className="mx-auto max-w-4xl text-center text-gray-600">
            <p className="mb-4">
              Questions? Email us at{" "}
              <a
                href="mailto:support@benchbot.ai"
                className="text-indigo-600 hover:text-indigo-500"
              >
                support@benchbot.ai
              </a>
            </p>
            <p className="text-sm">
              © 2024 BenchBot. From CSV to insights in 60 seconds.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
