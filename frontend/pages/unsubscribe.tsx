import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";

/**
 * Unsubscribe Page
 *
 * Handles email unsubscribe requests from weekly summary emails.
 * Users can unsubscribe from specific email types or all emails.
 */

type UnsubscribeType =
  | "weekly_summary"
  | "performance_alerts"
  | "forecast_updates"
  | "all";

export default function UnsubscribePage() {
  const router = useRouter();
  const { org, token } = router.query;

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedType, setSelectedType] =
    useState<UnsubscribeType>("weekly_summary");

  useEffect(() => {
    if (!router.isReady) return;

    if (!org) {
      setError("Invalid unsubscribe link");
      setIsLoading(false);
      return;
    }

    // Validate the org exists
    fetch(`/api/email/unsubscribe?org=${org}${token ? `&token=${token}` : ""}`)
      .then(res => res.json())
      .then(data => {
        if (!data.success) {
          setError(data.error || "Invalid unsubscribe link");
        }
        setIsLoading(false);
      })
      .catch(() => {
        setError("Failed to validate unsubscribe link");
        setIsLoading(false);
      });
  }, [router.isReady, org, token]);

  const handleUnsubscribe = async () => {
    if (!org) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/email/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org,
          token,
          type: selectedType,
        }),
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(true);
      } else {
        setError(data.error || "Failed to unsubscribe");
      }
    } catch {
      setError("Failed to process request");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50">
        <div className="text-gray-600">Loading...</div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>Unsubscribe - FunnelLIFT</title>
        <meta name="robots" content="noindex, nofollow" />
      </Head>

      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md rounded-lg bg-white p-8 shadow-lg">
          {/* Logo/Header */}
          <div className="mb-8 text-center">
            <div className="mb-2 text-3xl">📊</div>
            <h1 className="text-2xl font-bold text-gray-900">FunnelLIFT</h1>
            <p className="mt-1 text-gray-600">Email Preferences</p>
          </div>

          {success ? (
            // Success State
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <svg
                  className="h-8 w-8 text-green-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>
              <h2 className="mb-2 text-xl font-semibold text-gray-900">
                You're Unsubscribed
              </h2>
              <p className="mb-6 text-gray-600">
                {selectedType === "all"
                  ? "You've been unsubscribed from all FunnelLIFT emails."
                  : `You've been unsubscribed from ${selectedType.replace(/_/g, " ")} emails.`}
              </p>
              <p className="text-sm text-gray-500">
                Changed your mind?{" "}
                <a
                  href="/settings/notifications"
                  className="font-medium text-blue-600 hover:text-blue-700"
                >
                  Manage preferences
                </a>
              </p>
            </div>
          ) : error && !org ? (
            // Error State (invalid link)
            <div className="text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
                <svg
                  className="h-8 w-8 text-red-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </div>
              <h2 className="mb-2 text-xl font-semibold text-gray-900">
                Invalid Link
              </h2>
              <p className="text-gray-600">{error}</p>
            </div>
          ) : (
            // Unsubscribe Form
            <>
              <h2 className="mb-2 text-center text-xl font-semibold text-gray-900">
                Unsubscribe from Emails
              </h2>
              <p className="mb-6 text-center text-gray-600">
                Select which emails you'd like to stop receiving:
              </p>

              <div className="mb-6 space-y-3">
                <label className="flex cursor-pointer items-center rounded-lg border p-3 transition-colors hover:bg-gray-50">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="weekly_summary"
                    checked={selectedType === "weekly_summary"}
                    onChange={() => setSelectedType("weekly_summary")}
                    className="h-4 w-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">
                      Weekly Summary
                    </div>
                    <div className="text-sm text-gray-500">
                      Weekly performance reports
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-center rounded-lg border p-3 transition-colors hover:bg-gray-50">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="performance_alerts"
                    checked={selectedType === "performance_alerts"}
                    onChange={() => setSelectedType("performance_alerts")}
                    className="h-4 w-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">
                      Performance Alerts
                    </div>
                    <div className="text-sm text-gray-500">
                      Alerts when metrics change significantly
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-center rounded-lg border p-3 transition-colors hover:bg-gray-50">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="forecast_updates"
                    checked={selectedType === "forecast_updates"}
                    onChange={() => setSelectedType("forecast_updates")}
                    className="h-4 w-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">
                      Forecast Updates
                    </div>
                    <div className="text-sm text-gray-500">
                      Updates to your performance forecasts
                    </div>
                  </div>
                </label>

                <label className="flex cursor-pointer items-center rounded-lg border border-red-200 p-3 transition-colors hover:bg-red-50">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="all"
                    checked={selectedType === "all"}
                    onChange={() => setSelectedType("all")}
                    className="h-4 w-4 text-red-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-red-700">
                      Unsubscribe from All
                    </div>
                    <div className="text-sm text-red-500">
                      Stop receiving all emails from FunnelLIFT
                    </div>
                  </div>
                </label>
              </div>

              {error && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <button
                onClick={handleUnsubscribe}
                disabled={isSubmitting}
                className={`w-full rounded-lg px-4 py-3 font-medium transition-colors ${
                  isSubmitting
                    ? "cursor-not-allowed bg-gray-300 text-gray-500"
                    : selectedType === "all"
                      ? "bg-red-600 text-white hover:bg-red-700"
                      : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {isSubmitting ? "Processing..." : "Unsubscribe"}
              </button>

              <p className="mt-4 text-center text-sm text-gray-500">
                You can also{" "}
                <a
                  href="/settings/notifications"
                  className="text-blue-600 hover:text-blue-700"
                >
                  manage all preferences
                </a>{" "}
                in your account settings.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
