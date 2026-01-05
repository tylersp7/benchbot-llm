import { useState } from "react";
import Head from "next/head";
import Papa from "papaparse";

/**
 * Simplified FunnelLIFT AI Landing Page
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
      const reportResponse = await fetch("/api/generate-report", {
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
        throw new Error("Failed to generate report");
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
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>
          FunnelLIFT AI - AI-Powered Ads Forecasting for Smarter Campaigns
        </title>
        <meta
          name="description"
          content="Connect your ad platforms and get AI-powered forecasting and predictive insights for smarter marketing campaigns."
        />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        {/* Header */}
        <header className="mx-auto max-w-7xl px-6 py-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600"></div>
              <span className="text-2xl font-bold text-gray-900">
                FunnelLIFT AI
              </span>
            </div>
            <nav className="flex items-center space-x-6">
              <button
                onClick={() => setShowDemo(!showDemo)}
                className="text-gray-600 hover:text-gray-900"
              >
                See Sample Report
              </button>
              <a
                href={process.env.NEXT_PUBLIC_STRIPE_PAYMENT_LINK || "#"}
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
            AI-Powered Ads Forecasting
            <br />
            <span className="bg-gradient-to-r from-indigo-600 to-purple-600 bg-clip-text text-transparent">
              for Smarter Campaigns
            </span>
          </h1>
          <p className="mb-8 text-xl text-gray-600">
            Connect your ad platforms, get predictive insights and forecasts.
            <br />
            Know what's coming before it happens with AI-driven analytics.
          </p>

          {/* Value Props */}
          <div className="mb-12 grid grid-cols-3 gap-6">
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">📈</div>
              <h3 className="mb-1 font-semibold">Predictive Forecasts</h3>
              <p className="text-sm text-gray-600">
                See trends before they happen
              </p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">🔗</div>
              <h3 className="mb-1 font-semibold">Connect Your Ads</h3>
              <p className="text-sm text-gray-600">
                Google, Meta, LinkedIn & more
              </p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-2 text-3xl">🤖</div>
              <h3 className="mb-1 font-semibold">AI-Driven Insights</h3>
              <p className="text-sm text-gray-600">
                Actionable recommendations
              </p>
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
                  <a href="#" className="text-indigo-600 hover:text-indigo-500">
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
          <section className="mx-auto max-w-4xl px-6 py-12">
            <div className="rounded-2xl bg-white p-8 shadow-xl">
              <h3 className="mb-4 text-xl font-bold">Sample Report Preview</h3>
              <div className="rounded-lg bg-gray-50 p-6">
                <h4 className="mb-3 font-semibold">Key Metrics</h4>
                <div className="mb-6 grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-sm text-gray-600">Total Spend</span>
                    <p className="text-xl font-bold">$12,450</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">
                      Leads Generated
                    </span>
                    <p className="text-xl font-bold">287</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Cost Per Lead</span>
                    <p className="text-xl font-bold">$43.38</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">
                      Conversion Rate
                    </span>
                    <p className="text-xl font-bold">2.4%</p>
                  </div>
                </div>
                <h4 className="mb-3 font-semibold">AI Insights</h4>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li>
                    • CPL increased 22% week-over-week, primarily driven by
                    competitive bidding in your target demographics
                  </li>
                  <li>
                    • Mobile traffic shows 40% better conversion rates but
                    receives only 25% of budget allocation
                  </li>
                  <li>
                    • Top performing ad set "Summer Sale - Lookalike" generated
                    65% of conversions at 30% lower CPA
                  </li>
                </ul>
                <h4 className="mb-2 mt-4 font-semibold">Recommendations</h4>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li>
                    1. Shift 20% of desktop budget to mobile campaigns
                    immediately
                  </li>
                  <li>
                    2. Scale "Summer Sale - Lookalike" audience by 2x this week
                  </li>
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* Social Proof */}
        <section className="mx-auto max-w-4xl px-6 py-16">
          <div className="mb-12 text-center">
            <h2 className="mb-4 text-3xl font-bold">
              Trusted by Marketing Teams
            </h2>
            <p className="text-gray-600">
              Join teams making smarter decisions with AI-powered forecasting
            </p>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "The forecasts helped us reallocate budget before our campaign
                tanked. Game changer."
              </p>
              <p className="font-semibold">Sarah M.</p>
              <p className="text-sm text-gray-500">Digital Marketing Agency</p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "Finally, I can show clients what to expect next month with real
                data behind it."
              </p>
              <p className="font-semibold">Mike R.</p>
              <p className="text-sm text-gray-500">Performance Marketing</p>
            </div>
            <div className="rounded-xl bg-white p-6 shadow-sm">
              <p className="mb-4 text-gray-600">
                "Connecting all our ad platforms in one place with predictive
                insights is exactly what we needed."
              </p>
              <p className="font-semibold">Jennifer L.</p>
              <p className="text-sm text-gray-500">Paid Media Manager</p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-gray-200 px-6 py-12">
          <div className="mx-auto max-w-4xl text-center text-gray-600">
            <p className="mb-4">
              Questions? Email us at{" "}
              <a
                href="mailto:support@benchbotreportingai.com"
                className="text-indigo-600 hover:text-indigo-500"
              >
                support@benchbotreportingai.com
              </a>
            </p>
            <p className="text-sm">
              © 2025 FunnelLIFT AI. AI-powered ads forecasting for smarter
              campaigns.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
