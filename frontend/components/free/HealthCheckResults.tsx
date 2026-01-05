/**
 * HealthCheckResults Component
 *
 * Displays the complete health check results including:
 * - Score gauge with grade
 * - 3 insight cards
 * - Next steps
 * - CTAs for email capture and signup
 */

import React, { useState } from "react";
import type { HealthCheckResult, Confidence } from "@/types/health-check";
import { ScoreGauge } from "./ScoreGauge";
import { InsightCard } from "./InsightCard";

interface HealthCheckResultsProps {
  result: HealthCheckResult;
  onEmailCapture?: (email: string, subscribeWeekly: boolean) => Promise<void>;
  onConnectClick?: () => void;
}

export function HealthCheckResults({
  result,
  onEmailCapture,
  onConnectClick,
}: HealthCheckResultsProps) {
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [email, setEmail] = useState("");
  const [subscribeWeekly, setSubscribeWeekly] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !onEmailCapture) return;

    setIsSubmitting(true);
    try {
      await onEmailCapture(email, subscribeWeekly);
      setEmailSent(true);
      setShowEmailModal(false);
    } catch (error) {
      console.error("Failed to capture email:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const confidenceLabel: Record<Confidence, { label: string; color: string }> =
    {
      low: { label: "Basic Analysis", color: "bg-gray-100 text-gray-600" },
      medium: {
        label: "Standard Analysis",
        color: "bg-blue-100 text-blue-600",
      },
      high: {
        label: "Detailed Analysis",
        color: "bg-green-100 text-green-600",
      },
    };

  const conf = confidenceLabel[result.confidence];

  return (
    <div className="space-y-8">
      {/* Score Section */}
      <div className="rounded-2xl bg-gradient-to-b from-gray-50 to-white py-8 text-center">
        <div className="mb-4">
          <span
            className={`inline-block rounded-full px-3 py-1 text-sm font-medium ${conf.color}`}
          >
            {conf.label}
          </span>
        </div>

        <ScoreGauge score={result.score} size="lg" showGrade={true} />

        <p className="mx-auto mt-4 max-w-md text-lg text-gray-600">
          {result.score >= 80
            ? "Your ad spend is well-optimized. Let's find fine-tuning opportunities."
            : result.score >= 60
              ? "There's room for improvement. Here's where to focus."
              : "We found significant opportunities to improve your ad performance."}
        </p>
      </div>

      {/* Insights Section */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Key Insights</h2>
        <div className="space-y-4">
          {result.insights.map((insight, index) => (
            <InsightCard
              key={insight.category}
              insight={insight}
              index={index}
            />
          ))}
        </div>
      </div>

      {/* Next Steps Section */}
      <div className="rounded-2xl bg-blue-50 p-6">
        <h2 className="mb-4 text-xl font-bold text-gray-900">
          Recommended Next Steps
        </h2>
        <div className="space-y-3">
          {result.nextSteps.map((step, index) => (
            <div key={index} className="flex items-start gap-3">
              <span
                className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                  step.priority === "high"
                    ? "bg-red-100 text-red-600"
                    : step.priority === "medium"
                      ? "bg-yellow-100 text-yellow-600"
                      : "bg-gray-100 text-gray-600"
                }`}
              >
                {index + 1}
              </span>
              <p className="text-gray-700">{step.action}</p>
            </div>
          ))}
        </div>
      </div>

      {/* CTA Section */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Email Results */}
        {!emailSent ? (
          <button
            onClick={() => setShowEmailModal(true)}
            className="rounded-xl border-2 border-gray-200 bg-white p-6 text-left transition-all hover:border-blue-300"
          >
            <div className="mb-2 flex items-center gap-3">
              <span className="text-2xl">📧</span>
              <h3 className="font-semibold text-gray-900">Email My Results</h3>
            </div>
            <p className="text-sm text-gray-500">
              Get a copy of this report plus weekly performance tips.
            </p>
          </button>
        ) : (
          <div className="rounded-xl border-2 border-green-200 bg-green-50 p-6 text-left">
            <div className="mb-2 flex items-center gap-3">
              <span className="text-2xl">✅</span>
              <h3 className="font-semibold text-green-800">Results Sent!</h3>
            </div>
            <p className="text-sm text-green-700">
              Check your inbox for your health check results.
            </p>
          </div>
        )}

        {/* Connect CTA */}
        <button
          onClick={onConnectClick}
          className="rounded-xl border-2 border-blue-500 bg-blue-600 p-6 text-left text-white transition-all hover:bg-blue-700"
        >
          <div className="mb-2 flex items-center gap-3">
            <span className="text-2xl">🔗</span>
            <h3 className="font-semibold">Connect Your Ads</h3>
          </div>
          <p className="text-sm text-blue-100">
            Get real-time monitoring and personalized recommendations.
          </p>
        </button>
      </div>

      {/* Share */}
      <div className="text-center text-sm text-gray-500">
        <p>
          Share this result:{" "}
          <button
            onClick={() => {
              navigator.clipboard.writeText(window.location.href);
            }}
            className="text-blue-600 hover:underline"
          >
            Copy link
          </button>
        </p>
      </div>

      {/* Email Modal */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">
                Get Your Results
              </h3>
              <button
                onClick={() => setShowEmailModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg
                  className="h-6 w-6"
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
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">
                  Email address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-lg border border-gray-200 p-3 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={subscribeWeekly}
                  onChange={e => setSubscribeWeekly(e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <span className="text-sm text-gray-600">
                  Send me weekly ad performance tips and industry benchmarks
                </span>
              </label>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {isSubmitting ? "Sending..." : "Send My Results"}
              </button>

              <p className="text-center text-xs text-gray-400">
                We respect your privacy. Unsubscribe anytime.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Skeleton loader for results
 */
export function HealthCheckResultsSkeleton() {
  return (
    <div className="animate-pulse space-y-8">
      <div className="rounded-2xl bg-gray-50 py-8 text-center">
        <div className="mx-auto h-40 w-40 rounded-full bg-gray-200" />
        <div className="mx-auto mt-4 h-4 w-48 rounded bg-gray-200" />
      </div>

      <div className="space-y-4">
        <div className="h-6 w-32 rounded bg-gray-200" />
        {[1, 2, 3].map(i => (
          <div key={i} className="h-32 rounded-xl bg-gray-100" />
        ))}
      </div>
    </div>
  );
}
