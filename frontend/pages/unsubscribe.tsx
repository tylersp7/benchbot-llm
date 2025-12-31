import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';

/**
 * Unsubscribe Page
 *
 * Handles email unsubscribe requests from weekly summary emails.
 * Users can unsubscribe from specific email types or all emails.
 */

type UnsubscribeType = 'weekly_summary' | 'performance_alerts' | 'forecast_updates' | 'all';

export default function UnsubscribePage() {
  const router = useRouter();
  const { org, token } = router.query;

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<UnsubscribeType>('weekly_summary');

  useEffect(() => {
    if (!router.isReady) return;

    if (!org) {
      setError('Invalid unsubscribe link');
      setIsLoading(false);
      return;
    }

    // Validate the org exists
    fetch(`/api/email/unsubscribe?org=${org}${token ? `&token=${token}` : ''}`)
      .then(res => res.json())
      .then(data => {
        if (!data.success) {
          setError(data.error || 'Invalid unsubscribe link');
        }
        setIsLoading(false);
      })
      .catch(() => {
        setError('Failed to validate unsubscribe link');
        setIsLoading(false);
      });
  }, [router.isReady, org, token]);

  const handleUnsubscribe = async () => {
    if (!org) return;

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await fetch('/api/email/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
        setError(data.error || 'Failed to unsubscribe');
      }
    } catch {
      setError('Failed to process request');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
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

      <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8">
          {/* Logo/Header */}
          <div className="text-center mb-8">
            <div className="text-3xl mb-2">📊</div>
            <h1 className="text-2xl font-bold text-gray-900">FunnelLIFT</h1>
            <p className="text-gray-600 mt-1">Email Preferences</p>
          </div>

          {success ? (
            // Success State
            <div className="text-center">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">You're Unsubscribed</h2>
              <p className="text-gray-600 mb-6">
                {selectedType === 'all'
                  ? "You've been unsubscribed from all FunnelLIFT emails."
                  : `You've been unsubscribed from ${selectedType.replace(/_/g, ' ')} emails.`}
              </p>
              <p className="text-sm text-gray-500">
                Changed your mind?{' '}
                <a
                  href="/settings/notifications"
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  Manage preferences
                </a>
              </p>
            </div>
          ) : error && !org ? (
            // Error State (invalid link)
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Invalid Link</h2>
              <p className="text-gray-600">{error}</p>
            </div>
          ) : (
            // Unsubscribe Form
            <>
              <h2 className="text-xl font-semibold text-gray-900 mb-2 text-center">
                Unsubscribe from Emails
              </h2>
              <p className="text-gray-600 text-center mb-6">
                Select which emails you'd like to stop receiving:
              </p>

              <div className="space-y-3 mb-6">
                <label className="flex items-center p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="weekly_summary"
                    checked={selectedType === 'weekly_summary'}
                    onChange={() => setSelectedType('weekly_summary')}
                    className="w-4 h-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">Weekly Summary</div>
                    <div className="text-sm text-gray-500">Weekly performance reports</div>
                  </div>
                </label>

                <label className="flex items-center p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="performance_alerts"
                    checked={selectedType === 'performance_alerts'}
                    onChange={() => setSelectedType('performance_alerts')}
                    className="w-4 h-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">Performance Alerts</div>
                    <div className="text-sm text-gray-500">Alerts when metrics change significantly</div>
                  </div>
                </label>

                <label className="flex items-center p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="forecast_updates"
                    checked={selectedType === 'forecast_updates'}
                    onChange={() => setSelectedType('forecast_updates')}
                    className="w-4 h-4 text-blue-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-gray-900">Forecast Updates</div>
                    <div className="text-sm text-gray-500">Updates to your performance forecasts</div>
                  </div>
                </label>

                <label className="flex items-center p-3 border border-red-200 rounded-lg cursor-pointer hover:bg-red-50 transition-colors">
                  <input
                    type="radio"
                    name="unsubscribe_type"
                    value="all"
                    checked={selectedType === 'all'}
                    onChange={() => setSelectedType('all')}
                    className="w-4 h-4 text-red-600"
                  />
                  <div className="ml-3">
                    <div className="font-medium text-red-700">Unsubscribe from All</div>
                    <div className="text-sm text-red-500">Stop receiving all emails from FunnelLIFT</div>
                  </div>
                </label>
              </div>

              {error && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <button
                onClick={handleUnsubscribe}
                disabled={isSubmitting}
                className={`w-full py-3 px-4 rounded-lg font-medium transition-colors ${
                  isSubmitting
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : selectedType === 'all'
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                {isSubmitting ? 'Processing...' : 'Unsubscribe'}
              </button>

              <p className="mt-4 text-center text-sm text-gray-500">
                You can also{' '}
                <a
                  href="/settings/notifications"
                  className="text-blue-600 hover:text-blue-700"
                >
                  manage all preferences
                </a>{' '}
                in your account settings.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}
