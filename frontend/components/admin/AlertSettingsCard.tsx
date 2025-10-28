/**
 * Alert Settings Configuration Component
 *
 * REASONING:
 * Provides a UI for admins to configure organization-level alert settings.
 * Enables webhook integrations and customizes alert thresholds.
 *
 * DESIGN DECISIONS:
 * - Form-based UI with clear sections
 * - Real-time validation for URLs and emails
 * - Masked display of sensitive webhook URLs
 * - Save/Reset functionality
 * - Loading and error states
 * - Help text for each configuration option
 *
 * USAGE:
 * ```tsx
 * <AlertSettingsCard />
 * ```
 */

"use client";

import React, { useState, useEffect } from "react";

interface AlertSettings {
  alertEmail?: string;
  alertWebhookUrl?: string;
  alertSlackWebhookUrl?: string;
  alertZendutyWebhookUrl?: string;
  alertThresholdPercent?: number;
  alertEnabled?: boolean;
  notifyOnWarning?: boolean;
  notifyOnCritical?: boolean;
}

export default function AlertSettingsCard() {
  const [settings, setSettings] = useState<AlertSettings>({
    alertEnabled: true,
    notifyOnWarning: true,
    notifyOnCritical: true,
    alertThresholdPercent: 20,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Load current settings
  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/admin/settings/alerts");
      const data = await response.json();

      if (data.ok && data.settings) {
        setSettings(data.settings);
      } else {
        setError(data.error || "Failed to load settings");
      }
    } catch (err) {
      setError("Failed to load settings");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch("/api/admin/settings/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });

      const data = await response.json();

      if (data.ok) {
        setSuccess("Settings saved successfully");
        // Refresh to get masked URLs
        await fetchSettings();
        setTimeout(() => setSuccess(null), 3000);
      } else {
        setError(data.error || "Failed to save settings");
      }
    } catch (err) {
      setError("Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    fetchSettings();
    setError(null);
    setSuccess(null);
  };

  if (loading) {
    return (
      <div className="rounded-lg border border-gray-200 bg-white p-6">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-gray-300 border-t-blue-600"></div>
          <span className="text-sm text-gray-600">Loading settings...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-900">Alert Settings</h2>
        <p className="text-sm text-gray-600">
          Configure how and when you receive forecast accuracy alerts
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {/* Success Message */}
      {success && (
        <div className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3">
          <p className="text-sm text-green-800">{success}</p>
        </div>
      )}

      <div className="space-y-6">
        {/* Master Enable Toggle */}
        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={settings.alertEnabled ?? true}
              onChange={(e) =>
                setSettings({ ...settings, alertEnabled: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="font-medium text-gray-900">
              Enable accuracy alerts
            </span>
          </label>
          <p className="ml-6 text-xs text-gray-600">
            Master switch for all alert notifications
          </p>
        </div>

        {/* Alert Threshold */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Alert Threshold
          </label>
          <input
            type="number"
            min="1"
            max="100"
            value={settings.alertThresholdPercent ?? 20}
            onChange={(e) =>
              setSettings({
                ...settings,
                alertThresholdPercent: parseInt(e.target.value),
              })
            }
            disabled={!settings.alertEnabled}
            className="mt-1 block w-32 rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
          />
          <p className="mt-1 text-xs text-gray-600">
            Alert when MAE increases by more than this percentage
          </p>
        </div>

        {/* Notification Preferences */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Notification Preferences
          </label>
          <div className="mt-2 space-y-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.notifyOnWarning ?? true}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    notifyOnWarning: e.target.checked,
                  })
                }
                disabled={!settings.alertEnabled}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-900">
                Notify on warning alerts (20-40% degradation)
              </span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={settings.notifyOnCritical ?? true}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    notifyOnCritical: e.target.checked,
                  })
                }
                disabled={!settings.alertEnabled}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-900">
                Notify on critical alerts (&gt;40% degradation)
              </span>
            </label>
          </div>
        </div>

        {/* Email Configuration */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Email Address
          </label>
          <input
            type="email"
            value={settings.alertEmail || ""}
            onChange={(e) =>
              setSettings({ ...settings, alertEmail: e.target.value })
            }
            disabled={!settings.alertEnabled}
            placeholder="alerts@example.com"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
          />
          <p className="mt-1 text-xs text-gray-600">
            Email address to receive alert notifications
          </p>
        </div>

        {/* Slack Webhook */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Slack Webhook URL
          </label>
          <input
            type="url"
            value={settings.alertSlackWebhookUrl || ""}
            onChange={(e) =>
              setSettings({ ...settings, alertSlackWebhookUrl: e.target.value })
            }
            disabled={!settings.alertEnabled}
            placeholder="https://hooks.slack.com/services/..."
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
          />
          <p className="mt-1 text-xs text-gray-600">
            Slack incoming webhook for rich alert messages
          </p>
        </div>

        {/* Zenduty Webhook URL */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Zenduty Webhook URL
          </label>
          <input
            type="url"
            value={settings.alertZendutyWebhookUrl || ""}
            onChange={(e) =>
              setSettings({
                ...settings,
                alertZendutyWebhookUrl: e.target.value,
              })
            }
            disabled={!settings.alertEnabled}
            placeholder="https://events.zenduty.com/integration/.../generic/..."
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
          />
          <p className="mt-1 text-xs text-gray-600">
            Zenduty Generic Integration webhook URL for incident creation
          </p>
        </div>

        {/* Generic Webhook */}
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Generic Webhook URL
          </label>
          <input
            type="url"
            value={settings.alertWebhookUrl || ""}
            onChange={(e) =>
              setSettings({ ...settings, alertWebhookUrl: e.target.value })
            }
            disabled={!settings.alertEnabled}
            placeholder="https://example.com/webhook"
            className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-blue-500 disabled:bg-gray-100"
          />
          <p className="mt-1 text-xs text-gray-600">
            Custom webhook URL for alert notifications (JSON payload)
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3 pt-4">
          <button
            onClick={handleSave}
            disabled={saving || !settings.alertEnabled}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>
          <button
            onClick={handleReset}
            disabled={saving}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}
