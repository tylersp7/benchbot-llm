/**
 * Health Check Results Page
 *
 * Displays the results of a health check analysis.
 * Shareable URL - results are persisted in database.
 */

import React, { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import useSWR from 'swr';
import { HealthCheckResults, HealthCheckResultsSkeleton } from '@/components/free';
import type { HealthCheckResult } from '@/types/health-check';
import { getScoreGrade } from '@/lib/health-check/scoring';

const fetcher = (url: string) => fetch(url).then((res) => res.json());

export default function HealthCheckResultsPage() {
  const router = useRouter();
  const { id } = router.query;

  const { data, error, isLoading } = useSWR<{ ok: boolean; result: HealthCheckResult }>(
    id ? `/api/free/health-check/${id}` : null,
    fetcher
  );

  const result = data?.result;

  // Track page view
  useEffect(() => {
    if (result && typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'health_check_results_viewed', {
        score: result.score,
        confidence: result.confidence,
      });
    }
  }, [result]);

  const handleEmailCapture = async (email: string, subscribeWeekly: boolean) => {
    if (!id) return;

    const response = await fetch('/api/free/health-check/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        healthCheckId: id,
        email,
        subscribeWeekly,
      }),
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || 'Failed to save email');
    }

    // Track email capture
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'health_check_email_submitted', {
        subscribe_weekly: subscribeWeekly,
      });
    }
  };

  const handleConnectClick = () => {
    // Track CTA click
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'health_check_connect_clicked', {
        score: result?.score,
      });
    }

    router.push('/sign-up?from=health-check');
  };

  // Generate dynamic meta tags
  const getMetaDescription = () => {
    if (!result) return 'View your ad spend health check results.';
    const grade = getScoreGrade(result.score);
    return `Your ad spend scored ${result.score}/100 (Grade ${grade}). See insights and recommendations.`;
  };

  return (
    <>
      <Head>
        <title>
          {result
            ? `Score: ${result.score}/100 - Ad Spend Health Check | FunnelLIFT AI`
            : 'Health Check Results | FunnelLIFT AI'}
        </title>
        <meta name="description" content={getMetaDescription()} />
        <meta name="robots" content="noindex" />
      </Head>

      <div className="min-h-screen bg-gradient-to-b from-blue-50 via-white to-white">
        {/* Header */}
        <header className="px-4 py-4 border-b border-gray-100">
          <div className="max-w-3xl mx-auto flex justify-between items-center">
            <Link href="/" className="flex items-center gap-2">
              <span className="text-2xl">🤖</span>
              <span className="font-bold text-xl text-gray-900">FunnelLIFT AI</span>
            </Link>
            <Link
              href="/free/health-check"
              className="text-sm font-medium text-blue-600 hover:text-blue-700"
            >
              Run New Check
            </Link>
          </div>
        </header>

        {/* Main Content */}
        <main className="px-4 py-8 md:py-12">
          <div className="max-w-2xl mx-auto">
            {/* Error State */}
            {error && (
              <div className="text-center py-12">
                <div className="text-6xl mb-4">😕</div>
                <h1 className="text-2xl font-bold text-gray-900 mb-2">
                  Results Not Found
                </h1>
                <p className="text-gray-600 mb-6">
                  This health check may have expired or the link is invalid.
                </p>
                <Link
                  href="/free/health-check"
                  className="inline-block px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700"
                >
                  Run a New Health Check
                </Link>
              </div>
            )}

            {/* Loading State */}
            {isLoading && (
              <div>
                <div className="text-center mb-8">
                  <h1 className="text-2xl font-bold text-gray-900">
                    Loading Your Results...
                  </h1>
                </div>
                <HealthCheckResultsSkeleton />
              </div>
            )}

            {/* Results */}
            {result && !isLoading && !error && (
              <>
                <div className="text-center mb-8">
                  <h1 className="text-2xl font-bold text-gray-900">
                    Your Ad Spend Health Check
                  </h1>
                  <p className="text-gray-500 mt-1">
                    Generated {new Date(result.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <HealthCheckResults
                  result={result}
                  onEmailCapture={handleEmailCapture}
                  onConnectClick={handleConnectClick}
                />
              </>
            )}
          </div>
        </main>

        {/* Footer */}
        <footer className="px-4 py-8 border-t border-gray-100 mt-12">
          <div className="max-w-3xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-sm text-gray-500">
            <p>&copy; {new Date().getFullYear()} FunnelLIFT AI. All rights reserved.</p>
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

// Extend Window interface for gtag
declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}
