import Head from "next/head";
import Link from "next/link";
import { useUser, SignInButton, UserButton } from "@clerk/nextjs";

/**
 * User Guide Page
 *
 * REASONING:
 * Provides a comprehensive user guide for FunnelLIFT AI users with clean,
 * accessible design and navigation.
 *
 * DESIGN DECISIONS:
 * - Markdown-style content rendered as HTML for better styling control
 * - Sticky navigation for easy section jumping
 * - Responsive design for mobile and desktop
 * - Consistent header with homepage
 */

export default function UserGuidePage() {
  const { isSignedIn } = useUser();

  return (
    <>
      <Head>
        <title>User Guide - FunnelLIFT AI</title>
        <meta
          name="description"
          content="Learn how to use FunnelLIFT AI to generate AI-powered marketing reports from your CSV data"
        />
        <link rel="icon" href="/favicon.ico" />
      </Head>

      <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50">
        {/* Header */}
        <header className="border-b border-gray-200 bg-white/80 backdrop-blur-sm">
          <div className="mx-auto max-w-7xl px-6 py-4">
            <div className="flex items-center justify-between">
              <Link href="/" className="flex items-center space-x-2">
                <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600"></div>
                <span className="text-2xl font-bold text-gray-900">
                  FunnelLIFT AI
                </span>
              </Link>
              <nav className="flex items-center space-x-6">
                <Link href="/" className="text-gray-600 hover:text-gray-900">
                  Home
                </Link>
                <Link
                  href="/api-docs"
                  className="text-gray-600 hover:text-gray-900"
                >
                  API Docs
                </Link>
                {isSignedIn ? (
                  <UserButton afterSignOutUrl="/">
                    <UserButton.MenuItems>
                      <UserButton.Link
                        label="Onboarding Settings"
                        labelIcon={<span>🚀</span>}
                        href="/onboarding"
                      />
                    </UserButton.MenuItems>
                  </UserButton>
                ) : (
                  <SignInButton mode="modal">
                    <button className="rounded-lg bg-indigo-600 px-5 py-2 text-white hover:bg-indigo-700">
                      Sign In
                    </button>
                  </SignInButton>
                )}
              </nav>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <div className="mx-auto max-w-4xl px-6 py-12">
          <div className="rounded-2xl bg-white p-8 shadow-lg md:p-12">
            {/* Title */}
            <div className="mb-8 border-b border-gray-200 pb-6">
              <h1 className="mb-2 text-4xl font-bold text-gray-900">
                FunnelLIFT AI User Guide
              </h1>
              <p className="text-lg text-gray-600">
                Learn how to get the most out of FunnelLIFT AI's AI-powered
                marketing analytics
              </p>
            </div>

            {/* Table of Contents */}
            <div className="mb-8 rounded-lg bg-indigo-50 p-6">
              <h2 className="mb-3 text-lg font-semibold text-indigo-900">
                📋 Table of Contents
              </h2>
              <ul className="space-y-2 text-indigo-700">
                <li>
                  <a href="#introduction" className="hover:underline">
                    → Introduction
                  </a>
                </li>
                <li>
                  <a href="#getting-started" className="hover:underline">
                    → Getting Started
                  </a>
                </li>
                <li>
                  <a href="#understanding-report" className="hover:underline">
                    → Understanding Your Report
                  </a>
                </li>
                <li>
                  <a href="#exporting" className="hover:underline">
                    → Exporting Your Report
                  </a>
                </li>
                <li>
                  <a href="#api-docs" className="hover:underline">
                    → API Documentation
                  </a>
                </li>
                <li>
                  <a href="#troubleshooting" className="hover:underline">
                    → Troubleshooting
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:underline">
                    → Frequently Asked Questions
                  </a>
                </li>
              </ul>
            </div>

            {/* Introduction */}
            <section id="introduction" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Introduction
              </h2>
              <p className="mb-4 text-gray-700">
                FunnelLIFT AI is designed to help you quickly and easily analyze
                your marketing data. Simply upload a CSV file with your
                marketing data, and FunnelLIFT AI will generate a comprehensive
                report with key performance indicators (KPIs), AI-powered
                insights, forecasts, and more.
              </p>
            </section>

            {/* Getting Started */}
            <section id="getting-started" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Getting Started
              </h2>
              <div className="space-y-4">
                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    1
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Navigate to the FunnelLIFT AI application
                    </h3>
                    <p className="text-gray-700">
                      {isSignedIn ? (
                        <Link
                          href="/"
                          className="text-indigo-600 hover:underline"
                        >
                          Go to homepage →
                        </Link>
                      ) : (
                        "Sign in to access the application"
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    2
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Upload your CSV file
                    </h3>
                    <p className="mb-2 text-gray-700">
                      Make sure your CSV file has the following columns:
                    </p>
                    <code className="block rounded-lg bg-gray-100 p-3 text-sm">
                      Date, Channel, Spend, Impressions, Clicks, Leads,
                      Conversions
                    </code>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    3
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Enter client name and analyst notes
                    </h3>
                    <p className="text-gray-700">
                      Provide the client name for the report header and
                      optionally add analyst notes for additional context.
                    </p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    4
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Select your industry
                    </h3>
                    <p className="text-gray-700">
                      Choose your industry to enable industry-specific
                      benchmarks (B2B SaaS, E-commerce, Healthcare, Real Estate,
                      or Professional Services).
                    </p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    5
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Enable forecasting
                    </h3>
                    <p className="text-gray-700">
                      Check the "Enable Forecasting" box to get trend
                      projections for 7, 14, and 30 days.
                    </p>
                  </div>
                </div>

                <div className="flex gap-4">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-indigo-600 font-semibold text-white">
                    6
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      Click "Generate Report"
                    </h3>
                    <p className="text-gray-700">
                      Your report will be generated in about 60 seconds!
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Understanding Your Report */}
            <section id="understanding-report" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Understanding Your Report
              </h2>
              <p className="mb-4 text-gray-700">
                Your report is divided into several sections:
              </p>

              <div className="space-y-6">
                <div className="rounded-lg border border-gray-200 p-4">
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    📊 Key Performance Indicators (KPIs)
                  </h3>
                  <p className="text-gray-700">
                    This section shows a summary of your key marketing metrics,
                    including Spend, Impressions, Clicks, Leads, Conversions,
                    CTR, CVR, CPL, CPA, CPC, and CPM. For each metric, you can
                    see the current value, the previous value, and the
                    percentage change.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    🤖 AI Insights
                  </h3>
                  <p className="text-gray-700">
                    This section provides AI-powered insights and
                    recommendations based on your data. The insights are
                    generated by OpenAI's GPT-4o-mini model and include
                    strategic recommendations tailored to your performance.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    🔮 Forecasts
                  </h3>
                  <p className="text-gray-700">
                    If you enabled forecasting, this section will show trend
                    projections for your key metrics. The forecasts are
                    generated using a combination of moving averages and linear
                    regression, with confidence intervals.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    ⚠️ Data Reliability Warnings
                  </h3>
                  <p className="text-gray-700">
                    This section shows any warnings about the reliability of
                    your data. For example, if you have a low number of
                    conversions, you may see a warning that the CVR and CPA
                    metrics are not reliable.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 p-4">
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    📡 External Signals
                  </h3>
                  <p className="text-gray-700">
                    This section shows external signals from sources like
                    SEMrush and Google Trends that may be affecting your
                    marketing performance (e.g., seasonality, competitive
                    landscape changes).
                  </p>
                </div>
              </div>
            </section>

            {/* Exporting Your Report */}
            <section id="exporting" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Exporting Your Report
              </h2>
              <p className="mb-4 text-gray-700">
                You can export your report in the following formats:
              </p>

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-lg border border-gray-200 bg-gradient-to-br from-red-50 to-white p-6">
                  <div className="mb-2 text-3xl">📄</div>
                  <h3 className="mb-2 font-semibold text-gray-900">PDF</h3>
                  <p className="text-sm text-gray-700">
                    A professional-looking PDF report that you can share with
                    your clients.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 bg-gradient-to-br from-green-50 to-white p-6">
                  <div className="mb-2 text-3xl">📊</div>
                  <h3 className="mb-2 font-semibold text-gray-900">CSV</h3>
                  <p className="text-sm text-gray-700">
                    A ZIP file containing several CSV files with the raw data
                    and forecasting diagnostics.
                  </p>
                </div>

                <div className="rounded-lg border border-gray-200 bg-gradient-to-br from-blue-50 to-white p-6">
                  <div className="mb-2 text-3xl">📈</div>
                  <h3 className="mb-2 font-semibold text-gray-900">Excel</h3>
                  <p className="text-sm text-gray-700">
                    A multi-sheet Excel workbook with all the data from your
                    report, perfect for deeper analysis.
                  </p>
                </div>
              </div>

              <p className="mt-4 text-gray-700">
                To export your report, simply click on the corresponding button
                at the top of the report results page.
              </p>
            </section>

            {/* API Documentation */}
            <section id="api-docs" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                API Documentation
              </h2>
              <p className="mb-4 text-gray-700">
                FunnelLIFT AI provides an interactive API documentation page
                where you can explore the available endpoints and their
                parameters.
              </p>
              <Link
                href="/api-docs"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-6 py-3 text-white hover:bg-indigo-700"
              >
                View API Documentation →
              </Link>
            </section>

            {/* Troubleshooting */}
            <section id="troubleshooting" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Troubleshooting
              </h2>

              <div className="space-y-4">
                <div className="rounded-lg border-l-4 border-yellow-500 bg-yellow-50 p-4">
                  <h3 className="mb-2 font-semibold text-yellow-900">
                    Invalid CSV format
                  </h3>
                  <p className="text-yellow-800">
                    If you get an error about an invalid CSV format, make sure
                    your CSV file has the required columns (Date, Channel,
                    Spend, Impressions, Clicks, Leads, Conversions) and that the
                    data is in the correct format.
                  </p>
                </div>

                <div className="rounded-lg border-l-4 border-red-500 bg-red-50 p-4">
                  <h3 className="mb-2 font-semibold text-red-900">
                    Report generation failed
                  </h3>
                  <p className="text-red-800">
                    If the report generation fails, please try again. If the
                    issue persists, please contact support at{" "}
                    <a
                      href="mailto:support@funnellift.ai"
                      className="underline"
                    >
                      support@funnellift.ai
                    </a>
                  </p>
                </div>

                <div className="rounded-lg border-l-4 border-blue-500 bg-blue-50 p-4">
                  <h3 className="mb-2 font-semibold text-blue-900">
                    Authentication issues
                  </h3>
                  <p className="text-blue-800">
                    Make sure you're signed in to FunnelLIFT AI. If you're
                    having trouble signing in, try clearing your browser cache
                    or using an incognito/private window.
                  </p>
                </div>
              </div>
            </section>

            {/* FAQ */}
            <section id="faq" className="mb-10">
              <h2 className="mb-4 text-2xl font-bold text-gray-900">
                Frequently Asked Questions (FAQ)
              </h2>

              <div className="space-y-6">
                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    What is FunnelLIFT AI?
                  </h3>
                  <p className="text-gray-700">
                    FunnelLIFT AI is an AI-powered business intelligence tool
                    that helps you analyze your marketing data and generate
                    reports with insights and forecasts in about 60 seconds.
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    What kind of data can I upload?
                  </h3>
                  <p className="text-gray-700">
                    You can upload CSV files with your marketing data. The CSV
                    file must have the following columns: Date, Channel, Spend,
                    Impressions, Clicks, Leads, and Conversions.
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    How are the AI insights generated?
                  </h3>
                  <p className="text-gray-700">
                    The AI insights are generated by OpenAI's GPT-4o-mini model,
                    which analyzes your metrics and provides strategic
                    recommendations based on performance trends and industry
                    best practices.
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    How are the forecasts generated?
                  </h3>
                  <p className="text-gray-700">
                    The forecasts are generated using a combination of moving
                    averages and linear regression. We provide confidence
                    intervals and adjust projections based on historical
                    volatility and data quality.
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    Is my data secure?
                  </h3>
                  <p className="text-gray-700">
                    Yes! All data is transmitted securely over HTTPS, and we use
                    Clerk authentication to ensure only authorized users can
                    access the application. We do not store your CSV data
                    permanently on our servers.
                  </p>
                </div>

                <div>
                  <h3 className="mb-2 text-lg font-semibold text-gray-900">
                    How long does report generation take?
                  </h3>
                  <p className="text-gray-700">
                    Most reports are generated in 30-60 seconds, depending on
                    the size of your dataset and whether you've enabled
                    forecasting features.
                  </p>
                </div>
              </div>
            </section>

            {/* CTA Section */}
            <div className="mt-12 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 p-8 text-center text-white">
              <h2 className="mb-3 text-2xl font-bold">Ready to Get Started?</h2>
              <p className="mb-6 text-indigo-100">
                Upload your marketing data and get AI-powered insights in 60
                seconds
              </p>
              {isSignedIn ? (
                <Link
                  href="/"
                  className="inline-flex items-center rounded-lg bg-white px-6 py-3 font-semibold text-indigo-600 hover:bg-indigo-50"
                >
                  Go to Dashboard →
                </Link>
              ) : (
                <SignInButton mode="modal">
                  <button className="inline-flex items-center rounded-lg bg-white px-6 py-3 font-semibold text-indigo-600 hover:bg-indigo-50">
                    Sign In to Get Started →
                  </button>
                </SignInButton>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="border-t border-gray-200 bg-white px-6 py-8">
          <div className="mx-auto max-w-4xl text-center text-gray-600">
            <p className="mb-4">
              Questions? Email us at{" "}
              <a
                href="mailto:support@funnellift.ai"
                className="text-indigo-600 hover:text-indigo-500"
              >
                support@funnellift.ai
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
