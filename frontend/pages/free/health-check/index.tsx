/**
 * Health Check Form Page
 *
 * Public landing page for the ad spend health check tool.
 * No authentication required - designed for lead capture.
 */

import React, { useState } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { HealthCheckForm } from "@/components/free";
import type { HealthCheckInput, UTMParams } from "@/types/health-check";

export default function HealthCheckPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extract UTM params from URL
  const getUTMParams = (): UTMParams => ({
    utmSource: router.query.utm_source as string | undefined,
    utmMedium: router.query.utm_medium as string | undefined,
    utmCampaign: router.query.utm_campaign as string | undefined,
    utmContent: router.query.utm_content as string | undefined,
    referrer: typeof document !== "undefined" ? document.referrer : undefined,
  });

  const handleSubmit = async (input: HealthCheckInput) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/free/health-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          utm: getUTMParams(),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Failed to analyze");
      }

      // Redirect to results page
      router.push(`/free/health-check/results/${data.result.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setIsLoading(false);
    }
  };

  return (
    <>
      <Head>
        <title>Free Ad Spend Health Check | FunnelLIFT AI</title>
        <meta
          name="description"
          content="Get a free analysis of your ad spend in 60 seconds. See how your campaigns compare to industry benchmarks."
        />
        <meta
          property="og:title"
          content="Free Ad Spend Health Check | FunnelLIFT AI"
        />
        <meta
          property="og:description"
          content="Get a free analysis of your ad spend in 60 seconds. See how your campaigns compare to industry benchmarks."
        />
        <meta property="og:type" content="website" />
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-blue-50 via-white to-white">
        {/* Header */}
        <header className="border-b border-gray-100 px-4 py-4">
          <div className="mx-auto flex max-w-3xl items-center justify-between">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-2xl">🤖</span>
              <span className="text-xl font-bold text-gray-900">
                FunnelLIFT AI
              </span>
            </Link>
            <Link
              href="/sign-in"
              className="text-sm font-medium text-gray-600 hover:text-gray-900"
            >
              Sign in
            </Link>
          </div>
        </header>

        {/* Main Content */}
        <main className="px-4 py-8 md:py-12">
          <div className="mx-auto max-w-2xl">
            {/* Hero */}
            <div className="mb-10 text-center">
              <span className="mb-4 inline-block rounded-full bg-blue-100 px-3 py-1 text-sm font-medium text-blue-700">
                Free Tool
              </span>
              <h1 className="mb-4 text-3xl font-bold text-gray-900 md:text-4xl">
                Ad Spend Health Check
              </h1>
              <p className="mx-auto max-w-lg text-lg text-gray-600">
                Get personalized insights on your ad spend in 60 seconds. No
                login required.
              </p>
            </div>

            {/* Benefits */}
            <div className="mb-10 grid grid-cols-3 gap-4">
              {[
                { icon: "⚡", text: "60 second analysis" },
                { icon: "🎯", text: "Industry benchmarks" },
                { icon: "📊", text: "3 actionable insights" },
              ].map(benefit => (
                <div
                  key={benefit.text}
                  className="rounded-xl border border-gray-100 bg-white px-2 py-3 text-center"
                >
                  <span className="mb-1 block text-2xl">{benefit.icon}</span>
                  <span className="text-sm text-gray-600">{benefit.text}</span>
                </div>
              ))}
            </div>

            {/* Form Card */}
            <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-xl md:p-8">
              {error && (
                <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
                  {error}
                </div>
              )}

              <HealthCheckForm onSubmit={handleSubmit} isLoading={isLoading} />
            </div>

            {/* Trust Signals */}
            <div className="mt-8 text-center">
              <p className="mb-4 text-sm text-gray-500">
                Used by 1,000+ advertisers to optimize their spend
              </p>
              <div className="flex justify-center gap-8 opacity-50">
                {/* Placeholder for trust logos */}
                <div className="h-6 w-20 rounded bg-gray-200" />
                <div className="h-6 w-20 rounded bg-gray-200" />
                <div className="h-6 w-20 rounded bg-gray-200" />
              </div>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="mt-12 border-t border-gray-100 px-4 py-8">
          <div className="mx-auto flex max-w-3xl flex-col items-center justify-between gap-4 text-sm text-gray-500 md:flex-row">
            <p>
              &copy; {new Date().getFullYear()} FunnelLIFT AI. All rights
              reserved.
            </p>
            <div className="flex gap-6">
              <Link href="/privacy" className="hover:text-gray-700">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-gray-700">
                Terms
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
