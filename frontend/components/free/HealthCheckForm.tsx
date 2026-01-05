/**
 * HealthCheckForm Component
 *
 * Multi-step form for ad spend health check.
 * Collects: monthly spend, platforms, industry, primary goal, optional metrics.
 */

import React, { useState } from "react";
import type {
  HealthCheckInput,
  Platform,
  Industry,
  PrimaryGoal,
  AdvancedMetrics,
} from "@/types/health-check";

interface HealthCheckFormProps {
  onSubmit: (input: HealthCheckInput) => void;
  isLoading?: boolean;
}

// Form options
const PLATFORMS: { value: Platform; label: string; icon: string }[] = [
  { value: "google", label: "Google Ads", icon: "🔍" },
  { value: "meta", label: "Meta Ads", icon: "📘" },
  { value: "both", label: "Both", icon: "🎯" },
];

const INDUSTRIES: { value: Industry; label: string }[] = [
  { value: "ecommerce", label: "E-commerce / Retail" },
  { value: "local_services", label: "Local Services" },
  { value: "b2b", label: "B2B / Professional Services" },
  { value: "saas", label: "SaaS / Software" },
  { value: "healthcare", label: "Healthcare" },
  { value: "finance", label: "Finance / Insurance" },
  { value: "education", label: "Education" },
  { value: "other", label: "Other" },
];

const GOALS: { value: PrimaryGoal; label: string; description: string }[] = [
  {
    value: "leads",
    label: "Generate Leads",
    description: "Form fills, signups",
  },
  {
    value: "purchases",
    label: "Drive Sales",
    description: "E-commerce purchases",
  },
  { value: "calls", label: "Phone Calls", description: "Call tracking" },
  { value: "installs", label: "App Installs", description: "Mobile downloads" },
  {
    value: "awareness",
    label: "Brand Awareness",
    description: "Reach & impressions",
  },
];

const SPEND_RANGES = [
  { min: 0, max: 1000, label: "Under $1,000/mo" },
  { min: 1000, max: 5000, label: "$1,000 - $5,000/mo" },
  { min: 5000, max: 15000, label: "$5,000 - $15,000/mo" },
  { min: 15000, max: 50000, label: "$15,000 - $50,000/mo" },
  { min: 50000, max: 150000, label: "$50,000 - $150,000/mo" },
  { min: 150000, max: 500000, label: "$150,000+/mo" },
];

export function HealthCheckForm({
  onSubmit,
  isLoading = false,
}: HealthCheckFormProps) {
  // Form state
  const [monthlyAdSpend, setMonthlyAdSpend] = useState<number | null>(null);
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [industry, setIndustry] = useState<Industry | null>(null);
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedMetrics, setAdvancedMetrics] = useState<AdvancedMetrics>({});

  // Validation
  const isValid =
    monthlyAdSpend !== null && platforms.length > 0 && industry && primaryGoal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid) return;

    const input: HealthCheckInput = {
      monthlyAdSpend: monthlyAdSpend!,
      platforms,
      industry: industry!,
      primaryGoal: primaryGoal!,
    };

    // Only include advanced metrics if any are filled
    const hasAdvanced = Object.values(advancedMetrics).some(
      v => v !== undefined && v > 0
    );
    if (hasAdvanced) {
      input.advancedMetrics = advancedMetrics;
    }

    onSubmit(input);
  };

  const handleSpendSelect = (min: number, max: number) => {
    // Use midpoint for scoring
    setMonthlyAdSpend(Math.round((min + max) / 2));
  };

  const handlePlatformToggle = (platform: Platform) => {
    if (platform === "both") {
      setPlatforms(["both"]);
    } else {
      const newPlatforms = platforms.filter(p => p !== "both");
      if (newPlatforms.includes(platform)) {
        setPlatforms(newPlatforms.filter(p => p !== platform));
      } else {
        setPlatforms([...newPlatforms, platform]);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {/* Monthly Ad Spend */}
      <div className="space-y-3">
        <label className="block text-lg font-semibold text-gray-900">
          Monthly Ad Spend
          <span className="ml-1 text-red-500">*</span>
        </label>
        <p className="text-sm text-gray-500">
          Approximate total across all platforms
        </p>
        <div className="grid grid-cols-2 gap-3">
          {SPEND_RANGES.map(range => {
            const midpoint = Math.round((range.min + range.max) / 2);
            const isSelected = monthlyAdSpend === midpoint;
            return (
              <button
                key={range.label}
                type="button"
                onClick={() => handleSpendSelect(range.min, range.max)}
                className={`rounded-xl border-2 p-4 text-left transition-all ${
                  isSelected
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-700 hover:border-gray-300"
                }`}
              >
                <span className="font-medium">{range.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Platforms */}
      <div className="space-y-3">
        <label className="block text-lg font-semibold text-gray-900">
          Advertising Platforms
          <span className="ml-1 text-red-500">*</span>
        </label>
        <p className="text-sm text-gray-500">
          Which platforms are you currently using?
        </p>
        <div className="grid grid-cols-3 gap-3">
          {PLATFORMS.map(platform => {
            const isSelected =
              platforms.includes(platform.value) ||
              (platform.value === "both" && platforms.includes("both"));
            return (
              <button
                key={platform.value}
                type="button"
                onClick={() => handlePlatformToggle(platform.value)}
                className={`rounded-xl border-2 p-4 text-center transition-all ${
                  isSelected
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-700 hover:border-gray-300"
                }`}
              >
                <span className="mb-1 block text-2xl">{platform.icon}</span>
                <span className="text-sm font-medium">{platform.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Industry */}
      <div className="space-y-3">
        <label className="block text-lg font-semibold text-gray-900">
          Industry
          <span className="ml-1 text-red-500">*</span>
        </label>
        <select
          value={industry || ""}
          onChange={e => setIndustry(e.target.value as Industry)}
          className="w-full rounded-xl border-2 border-gray-200 p-4 text-gray-700 focus:border-blue-500 focus:ring-0"
        >
          <option value="">Select your industry...</option>
          {INDUSTRIES.map(ind => (
            <option key={ind.value} value={ind.value}>
              {ind.label}
            </option>
          ))}
        </select>
      </div>

      {/* Primary Goal */}
      <div className="space-y-3">
        <label className="block text-lg font-semibold text-gray-900">
          Primary Goal
          <span className="ml-1 text-red-500">*</span>
        </label>
        <p className="text-sm text-gray-500">
          What's the main objective of your campaigns?
        </p>
        <div className="space-y-2">
          {GOALS.map(goal => {
            const isSelected = primaryGoal === goal.value;
            return (
              <button
                key={goal.value}
                type="button"
                onClick={() => setPrimaryGoal(goal.value)}
                className={`flex w-full items-center justify-between rounded-xl border-2 p-4 text-left transition-all ${
                  isSelected
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <div>
                  <span
                    className={`font-medium ${isSelected ? "text-blue-700" : "text-gray-700"}`}
                  >
                    {goal.label}
                  </span>
                  <span className="ml-2 text-sm text-gray-500">
                    {goal.description}
                  </span>
                </div>
                {isSelected && (
                  <svg
                    className="h-5 w-5 text-blue-500"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Advanced Metrics Toggle */}
      <div className="border-t border-gray-200 pt-6">
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <svg
            className={`h-4 w-4 transition-transform ${showAdvanced ? "rotate-180" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
          {showAdvanced
            ? "Hide advanced metrics"
            : "Add metrics for more accurate results"}
        </button>

        {showAdvanced && (
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Average CPA ($)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g., 50"
                value={advancedMetrics.cpa || ""}
                onChange={e =>
                  setAdvancedMetrics({
                    ...advancedMetrics,
                    cpa: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  })
                }
                className="w-full rounded-lg border border-gray-200 p-3 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                ROAS (e.g., 3.5)
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="e.g., 3.5"
                value={advancedMetrics.roas || ""}
                onChange={e =>
                  setAdvancedMetrics({
                    ...advancedMetrics,
                    roas: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  })
                }
                className="w-full rounded-lg border border-gray-200 p-3 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                CTR (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g., 2.5"
                value={advancedMetrics.ctr || ""}
                onChange={e =>
                  setAdvancedMetrics({
                    ...advancedMetrics,
                    ctr: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  })
                }
                className="w-full rounded-lg border border-gray-200 p-3 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Conversion Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g., 3.0"
                value={advancedMetrics.cvr || ""}
                onChange={e =>
                  setAdvancedMetrics({
                    ...advancedMetrics,
                    cvr: e.target.value
                      ? parseFloat(e.target.value)
                      : undefined,
                  })
                }
                className="w-full rounded-lg border border-gray-200 p-3 focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>
        )}
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={!isValid || isLoading}
        className={`w-full rounded-xl px-6 py-4 text-lg font-semibold transition-all ${
          isValid && !isLoading
            ? "bg-blue-600 text-white shadow-lg hover:bg-blue-700 hover:shadow-xl"
            : "cursor-not-allowed bg-gray-200 text-gray-400"
        }`}
      >
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="h-5 w-5 animate-spin" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            Analyzing...
          </span>
        ) : (
          "Get My Health Score"
        )}
      </button>
    </form>
  );
}
