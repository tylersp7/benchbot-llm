import React from "react";
import type { DataReadiness } from "../lib/report-dto";

/**
 * Global Readiness Banner Component (Spec #3: Zero-Lead Handling)
 *
 * REASONING:
 * Provides prominent visual feedback about overall data maturity state
 * to prevent users from making premature business decisions on incomplete data.
 *
 * DESIGN DECISIONS:
 * - Three-tier color system: amber (gathering), light amber (limited), green (ready)
 * - Dismissible on "ready" state to reduce clutter for good data
 * - Persistent on "gathering"/"limited" to maintain awareness
 * - WCAG 2.1 AA compliant with proper roles and semantic colors
 * - Clear, action-oriented copy (not just status labels)
 *
 * INTEGRATION:
 * Used at the top of report displays (index.tsx) to show globalReadiness state.
 */

interface GlobalReadinessBannerProps {
  readiness: DataReadiness;
  onDismiss?: () => void;
}

const READINESS_CONFIG = {
  gathering: {
    bgColor: "bg-amber-100",
    borderColor: "border-amber-400",
    textColor: "text-amber-900",
    icon: "⚠️",
    title: "Gathering Data",
    message:
      "Some metrics are suppressed until enough samples are collected. Derived KPIs (CPL, CVR) will appear once minimum data thresholds are met.",
    dismissable: false,
    ariaLabel: "Data gathering in progress warning",
  },
  limited: {
    bgColor: "bg-amber-50",
    borderColor: "border-amber-300",
    textColor: "text-amber-800",
    icon: "ℹ️",
    title: "Limited Data",
    message:
      "Small sample sizes detected. Interpret derived metrics with caution as they may change significantly as more data accumulates.",
    dismissable: false,
    ariaLabel: "Limited data caution notice",
  },
  ready: {
    bgColor: "bg-green-50",
    borderColor: "border-green-300",
    textColor: "text-green-900",
    icon: "✓",
    title: "Data Ready",
    message:
      "Sufficient data collected for reliable business decisions. All metrics are within recommended confidence thresholds.",
    dismissable: true,
    ariaLabel: "Data ready confirmation",
  },
};

export default function GlobalReadinessBanner({
  readiness,
  onDismiss,
}: GlobalReadinessBannerProps) {
  const [dismissed, setDismissed] = React.useState(false);

  const config = READINESS_CONFIG[readiness];

  // Don't render if dismissed (only allowed for "ready" state)
  if (dismissed && config.dismissable) {
    return null;
  }

  const handleDismiss = () => {
    if (config.dismissable && onDismiss) {
      setDismissed(true);
      onDismiss();
    }
  };

  return (
    <div
      className={`mb-6 rounded-lg border-l-4 p-4 ${config.bgColor} ${config.borderColor}`}
      role="status"
      aria-live="polite"
      aria-label={config.ariaLabel}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span
            className="text-2xl"
            role="img"
            aria-label={`${readiness} status icon`}
          >
            {config.icon}
          </span>
          <div className="flex-1">
            <h3 className={`text-lg font-semibold ${config.textColor}`}>
              {config.title}
            </h3>
            <p className={`mt-1 text-sm ${config.textColor}`}>
              {config.message}
            </p>
          </div>
        </div>
        {config.dismissable && (
          <button
            onClick={handleDismiss}
            className={`flex-shrink-0 rounded p-1 hover:bg-opacity-50 ${config.textColor}`}
            aria-label="Dismiss data ready banner"
            type="button"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
