/**
 * Alert Onboarding Modal
 *
 * REASONING:
 * Prompts users to configure alert settings immediately after creating an organization.
 * Improves awareness of alerting capabilities and ensures critical notifications are set up.
 *
 * DESIGN DECISIONS:
 * - Appears automatically after org creation (one-time)
 * - Skippable (users can configure later via /admin)
 * - Pre-populates sensible defaults
 * - Clean, focused UI to avoid overwhelming new users
 * - Saves completion state to prevent re-showing
 *
 * USAGE:
 * ```tsx
 * <AlertOnboardingModal
 *   isOpen={showAlertOnboarding}
 *   onClose={() => setShowAlertOnboarding(false)}
 *   onComplete={() => handleOnboardingComplete()}
 * />
 * ```
 */

"use client";

import React, { useState } from "react";

interface AlertOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete?: () => void;
}

export default function AlertOnboardingModal({
  isOpen,
  onClose,
  onComplete,
}: AlertOnboardingModalProps) {
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/settings/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          alertEmail: email || undefined,
          alertEnabled: true,
          alertThresholdPercent: 20,
          notifyOnWarning: true,
          notifyOnCritical: true,
        }),
      });

      const data = await response.json();

      if (data.ok) {
        // Mark onboarding as complete
        localStorage.setItem("benchbot_alert_onboarding_complete", "true");
        if (onComplete) onComplete();
        onClose();
      } else {
        setError(data.error || "Failed to save settings");
      }
    } catch {
      setError("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    // Mark as complete even if skipped, to prevent re-showing
    localStorage.setItem("benchbot_alert_onboarding_complete", "true");
    if (onComplete) onComplete();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm">
      <div className="relative mx-4 w-full max-w-lg rounded-lg bg-white p-6 shadow-2xl">
        {/* Header */}
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-3">
            <div className="text-4xl">🔔</div>
            <h2 className="text-2xl font-bold text-gray-900">
              Set Up Forecast Alerts
            </h2>
          </div>
          <p className="text-gray-600">
            Get notified when your forecast accuracy changes. We&apos;ll send
            you alerts when performance degrades by more than 20%.
          </p>
        </div>

        {/* Error Message */}
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {/* Form */}
        <div className="mb-6 space-y-4">
          {/* Email Input */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Email Address (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="alerts@example.com"
              className="block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500"
            />
            <p className="mt-1 text-xs text-gray-600">
              Leave blank to skip email notifications for now
            </p>
          </div>

          {/* Default Settings Info */}
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
            <h3 className="mb-2 text-sm font-semibold text-gray-900">
              Default Settings
            </h3>
            <ul className="space-y-1 text-sm text-gray-700">
              <li>✅ Alerts enabled</li>
              <li>✅ 20% degradation threshold</li>
              <li>✅ Warning and critical alerts</li>
              <li>⚙️ Customize later in Admin Dashboard</li>
            </ul>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            onClick={handleSkip}
            disabled={saving}
            className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            Skip for Now
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Enable Alerts"}
          </button>
        </div>

        {/* Footer Note */}
        <p className="mt-4 text-center text-xs text-gray-500">
          You can configure Slack and webhooks in the Admin Dashboard. Zenduty
          is managed at the platform level.
        </p>
      </div>
    </div>
  );
}
