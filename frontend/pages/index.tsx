import { useState } from 'react';
import Head from 'next/head';
import Papa from 'papaparse';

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
  const [apiKey, setApiKey] = useState('');
  const [email, setEmail] = useState('');
  const [clientName, setClientName] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [showDemo, setShowDemo] = useState(false);

  // Parse CSV and generate report
  const handleGenerateReport = async () => {
    setLoading(true);
    setError('');
    setSuccess(false);

    try {
      // Parse CSV file
      const csvData = await new Promise((resolve, reject) => {
        Papa.parse(csvFile!, {
          header: true,
          complete: (results) => resolve(results.data),
          error: (err) => reject(err)
        });
      });

      // Generate report via API
      const reportResponse = await fetch('/api/generate-report-json', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey
        },
        body: JSON.stringify({
          csvData,
          clientName: clientName || 'Client',
          email
        })
      });

      if (!reportResponse.ok) {
        const errorData = await reportResponse.json();
        throw new Error(errorData.error || `Failed to generate report (${reportResponse.status})`);
      }

      const { report } = await reportResponse.json();

      // Send email with report
      const emailResponse = await fetch('/api/send-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          to: email,
          report,
          sendCopy: true
        })
      });

      if (!emailResponse.ok) {
        throw new Error('Failed to send email');
      }

      setSuccess(true);
      // Reset form
      setTimeout(() => {
        setCsvFile(null);
        setClientName('');
        setEmail('');
      }, 3000);

    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>BenchBot - From CSV to Client Report in 60 Seconds</title>
        <meta name="description" content="Stop spending hours on client reports. Upload your CSV, get professional AI-powered insights instantly." />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        {/* Header */}
        <header className="px-6 py-8 max-w-7xl mx-auto">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-lg"></div>
              <span className="text-2xl font-bold text-gray-900">BenchBot</span>
            </div>
            <nav className="flex items-center space-x-6">
              <button
                onClick={() => {
                  setShowDemo(true);
                  // Scroll to sample report section
                  setTimeout(() => {
                    document.getElementById('sample-report')?.scrollIntoView({ 
                      behavior: 'smooth',
                      block: 'start'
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
                className="bg-indigo-600 text-white px-5 py-2 rounded-lg hover:bg-indigo-700"
              >
                Get API Key ($5/report)
              </a>
            </nav>
          </div>
        </header>

        {/* Hero Section */}
        <section className="px-6 py-16 max-w-4xl mx-auto text-center">
          <h1 className="text-5xl font-bold text-gray-900 mb-6">
            From CSV to Client Report<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-purple-600">
              in 60 Seconds
            </span>
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            Stop spending 3-5 hours per week on client reporting.<br />
            Upload your marketing data, get AI-powered insights instantly.
          </p>

          {/* Value Props */}
          <div className="grid grid-cols-3 gap-6 mb-12">
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <div className="text-3xl mb-2">⚡</div>
              <h3 className="font-semibold mb-1">60 Second Reports</h3>
              <p className="text-sm text-gray-600">From upload to delivery</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <div className="text-3xl mb-2">🤖</div>
              <h3 className="font-semibold mb-1">AI Insights</h3>
              <p className="text-sm text-gray-600">Writes like your best analyst</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <div className="text-3xl mb-2">💰</div>
              <h3 className="font-semibold mb-1">$5 Per Report</h3>
              <p className="text-sm text-gray-600">Pass cost to clients</p>
            </div>
          </div>
        </section>

        {/* Report Generator */}
        <section className="px-6 py-12 max-w-2xl mx-auto">
          <div className="bg-white rounded-2xl shadow-xl p-8">
            <h2 className="text-2xl font-bold mb-6 text-center">Generate Your Report</h2>
            
            {/* Step 1: API Key */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Step 1: Enter Your API Key
              </label>
              <input
                type="text"
                placeholder="Your API key (get one for $5/report)"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
              />
              {!apiKey && (
                <p className="mt-2 text-sm text-gray-500">
                  Don't have an API key?{' '}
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
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Step 2: Client Information
              </label>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Client name (e.g., Acme Corp)"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
                <input
                  type="email"
                  placeholder="Email to send report"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            {/* Step 3: CSV Upload */}
            <div className="mb-8">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Step 3: Upload Marketing Data (CSV)
              </label>
              <div className="relative">
                <input
                  type="file"
                  accept=".csv"
                  onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                  className="hidden"
                  id="csv-upload"
                />
                <label
                  htmlFor="csv-upload"
                  className="w-full px-4 py-8 border-2 border-dashed border-gray-300 rounded-lg cursor-pointer hover:border-indigo-500 transition-colors flex flex-col items-center justify-center"
                >
                  {csvFile ? (
                    <>
                      <svg className="w-8 h-8 text-green-500 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span className="text-gray-700">{csvFile.name}</span>
                      <span className="text-sm text-gray-500 mt-1">Click to change file</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-8 h-8 text-gray-400 mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                      </svg>
                      <span className="text-gray-700">Drop CSV here or click to browse</span>
                      <span className="text-sm text-gray-500 mt-1">Supports Meta, Google, TikTok exports</span>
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
              className={`w-full py-4 rounded-lg font-semibold transition-all ${
                !apiKey || !csvFile || !email || loading
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white hover:from-indigo-700 hover:to-purple-700 transform hover:scale-[1.02]'
              }`}
            >
              {loading ? (
                <span className="flex items-center justify-center">
                  <svg className="animate-spin h-5 w-5 mr-3" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Generating Report...
                </span>
              ) : (
                'Generate & Send Report'
              )}
            </button>

            {/* Success Message */}
            {success && (
              <div className="mt-6 p-4 bg-green-50 border border-green-200 rounded-lg">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-green-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-green-800">Report sent successfully! Check your email.</span>
                </div>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="mt-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-red-600 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  <span className="text-red-800">{error}</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Sample Report Preview */}
        {showDemo && (
          <section id="sample-report" className="px-6 py-12 max-w-4xl mx-auto">
            <div className="bg-white rounded-2xl shadow-xl p-8">
              <h3 className="text-xl font-bold mb-4">Sample Report Preview</h3>
              <div className="bg-gray-50 rounded-lg p-6">
                <h4 className="font-semibold mb-3">Key Metrics</h4>
                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <span className="text-sm text-gray-600">Total Spend</span>
                    <p className="text-xl font-bold">$12,450</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Leads Generated</span>
                    <p className="text-xl font-bold">287</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Cost Per Lead</span>
                    <p className="text-xl font-bold">$43.38</p>
                  </div>
                  <div>
                    <span className="text-sm text-gray-600">Conversion Rate</span>
                    <p className="text-xl font-bold">2.4%</p>
                  </div>
                </div>
                <h4 className="font-semibold mb-3">AI Insights</h4>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li>• CPL increased 22% week-over-week, primarily driven by competitive bidding in your target demographics</li>
                  <li>• Mobile traffic shows 40% better conversion rates but receives only 25% of budget allocation</li>
                  <li>• Top performing ad set "Summer Sale - Lookalike" generated 65% of conversions at 30% lower CPA</li>
                </ul>
                <h4 className="font-semibold mt-4 mb-2">Recommendations</h4>
                <ul className="space-y-2 text-sm text-gray-700">
                  <li>1. Shift 20% of desktop budget to mobile campaigns immediately</li>
                  <li>2. Scale "Summer Sale - Lookalike" audience by 2x this week</li>
                </ul>
              </div>
              <div className="mt-6 flex justify-center">
                <a
                  href="/api/sample-pdf"
                  download="BenchBot_Sample_Report.pdf"
                  className="inline-flex items-center px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all transform hover:scale-[1.02]"
                  title="Download sample report as PDF"
                >
                  <svg className="w-5 h-5 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Download Sample Report (PDF)
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Social Proof */}
        <section className="px-6 py-16 max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Trusted by Growing Agencies</h2>
            <p className="text-gray-600">Join agencies saving 3-5 hours per week on reporting</p>
          </div>
          <div className="grid grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <p className="text-gray-600 mb-4">"Cut our reporting time by 80%. Clients love the professional insights."</p>
              <p className="font-semibold">Sarah M.</p>
              <p className="text-sm text-gray-500">Digital Marketing Agency</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <p className="text-gray-600 mb-4">"Finally, reports that write themselves. Worth every penny."</p>
              <p className="font-semibold">Mike R.</p>
              <p className="text-sm text-gray-500">Performance Marketing</p>
            </div>
            <div className="bg-white p-6 rounded-xl shadow-sm">
              <p className="text-gray-600 mb-4">"The $5 per report pays for itself in time saved."</p>
              <p className="font-semibold">Jennifer L.</p>
              <p className="text-sm text-gray-500">Meta Ads Specialist</p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="px-6 py-12 border-t border-gray-200">
          <div className="max-w-4xl mx-auto text-center text-gray-600">
            <p className="mb-4">
              Questions? Email us at{' '}
              <a href="mailto:support@benchbot.ai" className="text-indigo-600 hover:text-indigo-500">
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