/**
 * Forecast Accuracy Report Page
 *
 * Displays detailed forecast accuracy metrics with visualization,
 * PDF export, and email delivery capabilities.
 */

import React, { useState, useCallback } from "react";
import Head from "next/head";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/router";
import { useOrganization } from "@clerk/nextjs";
import useSWR from "swr";
import type {
  AccuracyMetric,
  AccuracyDetailedResponse,
} from "@/types/accuracy-report";
import { AccuracyReportHeader, MetricBreakdownTable } from "@/components/accuracy";

const AccuracyTrendChart = dynamic(
  () =>
    import("@/components/accuracy").then(module => module.AccuracyTrendChart),
  {
    ssr: false,
    loading: () => <div className="h-64 animate-pulse rounded bg-gray-100" />,
  }
);

/**
 * SWR fetcher
 */
const fetcher = async (url: string): Promise<AccuracyDetailedResponse> => {
  const res = await fetch(url);
  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to fetch accuracy data");
  }
  return res.json();
};

/**
 * Methodology content for the collapsible section
 */
const METHODOLOGY_CONTENT = {
  smape: {
    title: "sMAPE (Symmetric Mean Absolute Percentage Error)",
    description:
      "Measures forecast accuracy as a percentage. Unlike MAPE, sMAPE treats over-predictions and under-predictions symmetrically and handles zero values gracefully. Range: 0-200%, where lower is better.",
    formula:
      "sMAPE = (200 / n) * Σ |actual - forecast| / (|actual| + |forecast|)",
  },
  mape: {
    title: "MAPE (Mean Absolute Percentage Error)",
    description:
      "Traditional percentage error metric. Can be undefined when actual values are zero. Range: 0-100%+, where lower is better.",
    formula: "MAPE = (100 / n) * Σ |actual - forecast| / |actual|",
  },
  coverage: {
    title: "Interval Coverage",
    description:
      "Percentage of actual values that fall within the predicted confidence interval. Target: 80-90%. Too high may indicate over-fitting; too low suggests under-confident predictions.",
    formula:
      "Coverage = (predictions within interval) / (total predictions) * 100",
  },
};

export default function AccuracyReportPage() {
  const router = useRouter();
  const { orgId } = router.query;
  const { organization, isLoaded } = useOrganization();

  // State
  const [selectedMetric, setSelectedMetric] = useState<AccuracyMetric>("leads");
  const [selectedWindow, setSelectedWindow] = useState(90);
  const [isExporting, setIsExporting] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showMethodology, setShowMethodology] = useState(false);
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [emailRecipients, setEmailRecipients] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState(false);

  // Fetch accuracy data
  const { data, error, isLoading } = useSWR<AccuracyDetailedResponse>(
    isLoaded && orgId
      ? `/api/accuracy/detailed?metric=${selectedMetric}&windowDays=${selectedWindow}`
      : null,
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 30000,
    }
  );

  const reportData = data?.data;

  // Handle PDF export
  const handleExportPdf = useCallback(async () => {
    if (!orgId || !reportData) return;

    setIsExporting(true);
    try {
      const response = await fetch("/api/accuracy/export-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          metric: selectedMetric,
          windowDays: selectedWindow,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to generate PDF");
      }

      // Download the PDF
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `accuracy-report-${selectedMetric}-${selectedWindow}d.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error("PDF export error:", err);
      alert("Failed to export PDF. Please try again.");
    } finally {
      setIsExporting(false);
    }
  }, [orgId, reportData, selectedMetric, selectedWindow]);

  // Handle email send
  const handleSendEmail = useCallback(() => {
    setEmailModalOpen(true);
    setEmailError(null);
    setEmailSuccess(false);
  }, []);

  const submitEmail = useCallback(async () => {
    if (!orgId || !emailRecipients.trim()) {
      setEmailError("Please enter at least one email address");
      return;
    }

    const recipients = emailRecipients
      .split(",")
      .map(e => e.trim())
      .filter(e => e);

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = recipients.filter(e => !emailRegex.test(e));
    if (invalidEmails.length > 0) {
      setEmailError(`Invalid email(s): ${invalidEmails.join(", ")}`);
      return;
    }

    setIsSending(true);
    setEmailError(null);

    try {
      const response = await fetch("/api/accuracy/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          recipients,
          metric: selectedMetric,
          windowDays: selectedWindow,
          includePdf: true,
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Failed to send email");
      }

      setEmailSuccess(true);
      setTimeout(() => {
        setEmailModalOpen(false);
        setEmailRecipients("");
      }, 2000);
    } catch (err) {
      setEmailError(
        err instanceof Error ? err.message : "Failed to send email"
      );
    } finally {
      setIsSending(false);
    }
  }, [orgId, emailRecipients, selectedMetric, selectedWindow]);

  // Loading state
  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
      </div>
    );
  }

  // No organization
  if (!organization) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-center">
          <h1 className="text-xl font-semibold text-gray-900">
            No organization selected
          </h1>
          <p className="mt-2 text-gray-500">
            Please select an organization to continue.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Forecast Accuracy | {organization.name}</title>
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <header className="border-b bg-white">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-4">
              <Link
                href="/dashboard"
                className="text-gray-500 hover:text-gray-700"
              >
                &larr; Back to Dashboard
              </Link>
              <span className="text-gray-300">|</span>
              <span className="text-sm text-gray-500">{organization.name}</span>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <div className="space-y-6">
            {/* Report Header with controls */}
            <AccuracyReportHeader
              orgName={organization.name}
              selectedMetric={selectedMetric}
              selectedWindow={selectedWindow}
              summary={reportData?.summary ?? null}
              onMetricChange={setSelectedMetric}
              onWindowChange={setSelectedWindow}
              onExportPdf={handleExportPdf}
              onSendEmail={handleSendEmail}
              isExporting={isExporting}
              isSending={isSending}
            />

            {/* Error State */}
            {error && (
              <div
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700"
                role="alert"
              >
                <strong className="font-bold">Error: </strong>
                <span>{error.message}</span>
              </div>
            )}

            {/* Loading State */}
            {isLoading && (
              <div className="flex items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
                <span className="ml-3 text-gray-500">
                  Loading accuracy data...
                </span>
              </div>
            )}

            {/* Chart and Table */}
            {reportData && !isLoading && (
              <>
                {/* Accuracy Trend Chart */}
                <AccuracyTrendChart
                  dataPoints={reportData.dataPoints}
                  targetSmape={reportData.benchmarks.targetSmape}
                />

                {/* Metrics Table */}
                <MetricBreakdownTable dataPoints={reportData.dataPoints} />

                {/* Methodology Section */}
                <div className="rounded-lg border border-gray-200 bg-white">
                  <button
                    onClick={() => setShowMethodology(!showMethodology)}
                    className="flex w-full items-center justify-between px-6 py-4 text-left transition-colors hover:bg-gray-50"
                  >
                    <span className="text-md font-medium text-gray-900">
                      Methodology
                    </span>
                    <svg
                      className={`h-5 w-5 text-gray-500 transition-transform ${
                        showMethodology ? "rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {showMethodology && (
                    <div className="space-y-6 border-t border-gray-100 px-6 pb-6">
                      {Object.entries(METHODOLOGY_CONTENT).map(
                        ([key, content]) => (
                          <div key={key} className="pt-4">
                            <h4 className="text-sm font-medium text-gray-900">
                              {content.title}
                            </h4>
                            <p className="mt-1 text-sm text-gray-600">
                              {content.description}
                            </p>
                            <code className="mt-2 block rounded bg-gray-50 p-2 font-mono text-xs text-gray-700">
                              {content.formula}
                            </code>
                          </div>
                        )
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Email Modal */}
      {emailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
          <div className="mx-4 w-full max-w-md rounded-lg bg-white shadow-xl">
            <div className="border-b border-gray-200 px-6 py-4">
              <h3 className="text-lg font-medium text-gray-900">
                Send Accuracy Report
              </h3>
            </div>

            <div className="space-y-4 px-6 py-4">
              {emailSuccess ? (
                <div className="py-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                    <svg
                      className="h-6 w-6 text-green-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                  </div>
                  <p className="mt-2 text-sm text-gray-600">
                    Email sent successfully!
                  </p>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="recipients"
                      className="block text-sm font-medium text-gray-700"
                    >
                      Recipients
                    </label>
                    <input
                      type="text"
                      id="recipients"
                      value={emailRecipients}
                      onChange={e => setEmailRecipients(e.target.value)}
                      placeholder="email@example.com, another@example.com"
                      className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                    />
                    <p className="mt-1 text-xs text-gray-500">
                      Separate multiple emails with commas
                    </p>
                  </div>

                  {emailError && (
                    <div className="text-sm text-red-600">{emailError}</div>
                  )}

                  <div className="text-sm text-gray-500">
                    Report: {selectedMetric} accuracy, last {selectedWindow}{" "}
                    days
                    <br />
                    PDF attachment will be included.
                  </div>
                </>
              )}
            </div>

            <div className="flex justify-end gap-3 border-t border-gray-200 px-6 py-4">
              <button
                onClick={() => {
                  setEmailModalOpen(false);
                  setEmailRecipients("");
                  setEmailError(null);
                }}
                className="px-4 py-2 text-sm font-medium text-gray-700 hover:text-gray-900"
              >
                {emailSuccess ? "Close" : "Cancel"}
              </button>
              {!emailSuccess && (
                <button
                  onClick={submitEmail}
                  disabled={isSending}
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {isSending ? "Sending..." : "Send Email"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
