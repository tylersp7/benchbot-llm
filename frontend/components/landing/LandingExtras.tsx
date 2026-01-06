import React from "react";

interface LandingExtrasProps {
  showDemo: boolean;
  currentSection: string;
}

export default function LandingExtras({
  showDemo,
  currentSection,
}: LandingExtrasProps) {
  if (currentSection !== "landing") {
    return null;
  }

  return (
    <>
      {/* Sample Report Preview - Show on landing page */}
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
              <p className="text-sm opacity-80">Generated on December 15, 2024</p>
            </div>

            <div className="rounded-lg bg-gray-50 p-6">
              {/* Executive Summary */}
              <div className="mb-6 border-l-4 border-green-500 bg-green-50 p-4">
                <h4 className="mb-2 font-semibold text-green-800">
                  Executive Summary
                </h4>
                <p className="text-sm italic text-green-700">
                  This period shows strong overall performance with significant
                  improvements in conversion efficiency. Total spend increased
                  by 18% while maintaining cost efficiency, resulting in a 42%
                  increase in total conversions.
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
                      <td className="p-2 text-right font-semibold">$12,450.00</td>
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

      {/* Social Proof - Show only on landing */}
      <section className="mx-auto max-w-4xl px-6 py-16">
        <div className="mb-12 text-center">
          <h2 className="mb-4 text-3xl font-bold">
            Trusted by Marketing Teams
          </h2>
          <p className="text-gray-600">
            Join teams making smarter decisions with AI-powered forecasting
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="mb-4 text-gray-600">
              &quot;The forecasts helped us reallocate budget before our campaign
              tanked. Game changer.&quot;
            </p>
            <p className="font-semibold">Sarah M.</p>
            <p className="text-sm text-gray-500">Digital Marketing Agency</p>
          </div>
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="mb-4 text-gray-600">
              &quot;Finally, I can show clients what to expect next month with
              real data behind it.&quot;
            </p>
            <p className="font-semibold">Mike R.</p>
            <p className="text-sm text-gray-500">Performance Marketing</p>
          </div>
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="mb-4 text-gray-600">
              &quot;Connecting all our ad platforms in one place with predictive
              insights is exactly what we needed.&quot;
            </p>
            <p className="font-semibold">Jennifer L.</p>
            <p className="text-sm text-gray-500">Paid Media Manager</p>
          </div>
        </div>
      </section>
    </>
  );
}
