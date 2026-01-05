/**
 * DisclaimerCallout Component (Spec #4: Messaging & Sales Readiness)
 *
 * REASONING:
 * Renders contextual disclaimers based on report state (data readiness, forecasting, confidence).
 * Uses centralized copy tokens from lib/copy.ts for consistent messaging with PDF.
 *
 * DESIGN DECISIONS:
 * - Style variants (info/caution/muted) match visual hierarchy
 * - Compact callout design for inline placement
 * - Accessible with proper ARIA labels
 * - Only renders when disclaimer.show === true
 */

import React from "react";
import type { DisclaimerBlock } from "../lib/report-dto";

interface DisclaimerCalloutProps {
  disclaimer: DisclaimerBlock;
}

export default function DisclaimerCallout({
  disclaimer,
}: DisclaimerCalloutProps) {
  // Don't render if show flag is false
  if (disclaimer.show === false) {
    return null;
  }

  // Determine styling based on disclaimer style
  const getStyleClasses = (): string => {
    switch (disclaimer.style) {
      case "info":
        return "bg-blue-50 border-blue-200 text-blue-900";
      case "caution":
        return "bg-yellow-50 border-yellow-200 text-yellow-900";
      case "muted":
        return "bg-gray-50 border-gray-200 text-gray-700";
      default:
        return "bg-blue-50 border-blue-200 text-blue-900";
    }
  };

  const getIconColor = (): string => {
    switch (disclaimer.style) {
      case "info":
        return "text-blue-500";
      case "caution":
        return "text-yellow-500";
      case "muted":
        return "text-gray-400";
      default:
        return "text-blue-500";
    }
  };

  const getIcon = (): string => {
    switch (disclaimer.style) {
      case "info":
        return "ⓘ";
      case "caution":
        return "⚠";
      case "muted":
        return "📋";
      default:
        return "ⓘ";
    }
  };

  return (
    <div
      className={`mb-4 rounded border-l-4 p-4 ${getStyleClasses()}`}
      role="alert"
      aria-labelledby={`disclaimer-${disclaimer.id}-title`}
    >
      <div className="flex items-start">
        <span
          className={`mr-3 flex-shrink-0 text-2xl ${getIconColor()}`}
          aria-hidden="true"
        >
          {getIcon()}
        </span>
        <div className="flex-1">
          <h3
            id={`disclaimer-${disclaimer.id}-title`}
            className="mb-1 text-sm font-semibold"
          >
            {disclaimer.title}
          </h3>
          <p className="text-sm leading-relaxed">{disclaimer.body}</p>
        </div>
      </div>
    </div>
  );
}
