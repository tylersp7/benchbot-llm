import React from "react";
import { track } from "../../lib/analytics";

export interface ContextSignal {
  type: "seasonality" | "economic" | "trend" | "event";
  label: string;
  impact: "positive" | "negative" | "neutral";
  details?: string;
}

interface ContextChipsProps {
  signals: ContextSignal[];
  className?: string;
  maxVisible?: number;
}

/**
 * Context Chips Component
 * Per spec: Display external signals as visual chips
 * Examples: "Search interest rising", "Typical seasonal dip", "Holiday week"
 */
export const ContextChips = ({
  signals,
  className = "",
  maxVisible = 4,
}: ContextChipsProps) => {
  if (!signals || signals.length === 0) return null;

  const visibleSignals = signals.slice(0, maxVisible);
  const hiddenCount = signals.length - maxVisible;

  const getChipStyles = (
    type: ContextSignal["type"],
    impact: ContextSignal["impact"]
  ) => {
    // Base styles by type
    const typeStyles: Record<ContextSignal["type"], string> = {
      seasonality: "border-purple-200",
      economic: "border-blue-200",
      trend: "border-green-200",
      event: "border-orange-200",
    };

    // Background by impact
    const impactStyles: Record<ContextSignal["impact"], string> = {
      positive: "bg-green-50",
      negative: "bg-red-50",
      neutral: "bg-gray-50",
    };

    return `${typeStyles[type]} ${impactStyles[impact]}`;
  };

  const getIcon = (
    type: ContextSignal["type"],
    impact: ContextSignal["impact"]
  ) => {
    // Icon by type
    const icons: Record<ContextSignal["type"], string> = {
      seasonality: "📅",
      economic: "📊",
      trend: impact === "positive" ? "📈" : impact === "negative" ? "📉" : "➡️",
      event: "🎯",
    };
    return icons[type];
  };

  const getImpactColor = (impact: ContextSignal["impact"]) => {
    const colors: Record<ContextSignal["impact"], string> = {
      positive: "text-green-700",
      negative: "text-red-700",
      neutral: "text-gray-700",
    };
    return colors[impact];
  };

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {visibleSignals.map((signal, index) => (
        <div
          key={index}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-all duration-200 hover:shadow-sm ${getChipStyles(signal.type, signal.impact)} `}
          title={signal.details || signal.label}
          onClick={() =>
            track("context_chip_clicked", {
              type: signal.type,
              label: signal.label,
              impact: signal.impact,
            })
          }
        >
          <span className="text-base" aria-hidden="true">
            {getIcon(signal.type, signal.impact)}
          </span>
          <span className={getImpactColor(signal.impact)}>{signal.label}</span>
        </div>
      ))}

      {hiddenCount > 0 && (
        <div
          className="inline-flex items-center rounded-full border border-gray-200 bg-gray-100 px-3 py-1.5 text-sm text-gray-600"
          title={`${hiddenCount} more signals`}
        >
          +{hiddenCount} more
        </div>
      )}
    </div>
  );
};

/**
 * Compact version for inline use
 */
export const ContextChipsCompact = ({
  signals,
  className = "",
}: {
  signals: ContextSignal[];
  className?: string;
}) => {
  if (!signals || signals.length === 0) return null;

  return (
    <div className={`flex items-center gap-1 text-xs ${className}`}>
      <span className="text-gray-500">Context:</span>
      {signals.slice(0, 2).map((signal, index) => (
        <span
          key={index}
          className={`rounded-full bg-gray-100 px-2 py-0.5 ${
            signal.impact === "positive"
              ? "text-green-700"
              : signal.impact === "negative"
                ? "text-red-700"
                : "text-gray-700"
          } `}
        >
          {signal.label}
        </span>
      ))}
      {signals.length > 2 && (
        <span className="text-gray-400">+{signals.length - 2}</span>
      )}
    </div>
  );
};

/**
 * Helper to convert external signals from API to ContextSignal format
 */
export function mapExternalSignalsToChips(
  externalSignals: Array<{
    signalType: string;
    category?: string;
    signalValue: number;
    metadata?: Record<string, unknown>;
  }>
): ContextSignal[] {
  return externalSignals.map(signal => {
    // Determine impact based on signal value
    let impact: ContextSignal["impact"] = "neutral";
    if (signal.signalValue > 1.1) impact = "positive";
    else if (signal.signalValue < 0.9) impact = "negative";

    // Generate user-friendly label based on signal type and metadata
    let label = "";
    let type: ContextSignal["type"] = "trend";
    let details: string | undefined = "";

    switch (signal.signalType) {
      case "seasonality":
        type = "seasonality";
        const event = signal.metadata?.event as string | undefined;
        if (event) {
          label = event;
          details = `Expected ${Math.round((signal.signalValue - 1) * 100)}% impact`;
        } else if (signal.category === "weekend") {
          label = "Weekend traffic pattern";
          details = "Typically lower B2B engagement";
        } else if (signal.category === "month_end") {
          label = "Month-end push";
          details = "Common B2B buying surge";
        } else if (signal.category === "holiday") {
          label = "Holiday period";
        } else if (signal.category === "retail_peak") {
          label = "Retail peak season";
        } else if (signal.category === "summer_slowdown") {
          label = "Summer slowdown";
        } else if (signal.category === "back_to_school") {
          label = "Back to school season";
        } else {
          label = `Seasonal factor: ${signal.category || "general"}`;
        }
        break;

      case "fred":
        type = "economic";
        if (signal.category === "cpi") {
          label = `Inflation at ${signal.signalValue.toFixed(1)}%`;
          details = "Consumer Price Index YoY";
        } else if (signal.category === "consumer_sentiment") {
          const sentiment =
            signal.signalValue >= 70
              ? "strong"
              : signal.signalValue >= 50
                ? "moderate"
                : "weak";
          label = `Consumer sentiment: ${sentiment}`;
          details = `Index: ${signal.signalValue.toFixed(1)}`;
        } else if (signal.category === "unemployment") {
          label = `Unemployment at ${signal.signalValue.toFixed(1)}%`;
        } else {
          label = `Economic indicator: ${signal.category}`;
        }
        break;

      case "google_trends":
        type = "trend";
        if (signal.signalValue > 1.1) {
          label = "Search interest rising";
          impact = "positive";
        } else if (signal.signalValue < 0.9) {
          label = "Search interest declining";
          impact = "negative";
        } else {
          label = "Search interest stable";
        }
        details = signal.category ? `Category: ${signal.category}` : undefined;
        break;

      default:
        label = `${signal.signalType}: ${signal.category || "general"}`;
    }

    return { type, label, impact, details };
  });
}

export default ContextChips;
