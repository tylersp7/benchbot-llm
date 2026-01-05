import React from "react";

type TrendDirection = "up" | "down" | "neutral";
type Severity = "positive" | "negative" | "neutral";

interface TrendArrowProps {
  value?: number | null;
  direction?: TrendDirection;
  percentage?: number;
  label?: string;
  severity?: Severity;
  size?: "sm" | "md" | "lg";
  inline?: boolean;
  invertColor?: boolean;
  variant?: "badge" | "inline";
}

/**
 * TrendArrow Component
 *
 * Displays a visual trend indicator with up/down arrows and percentage change.
 * Used in Essentials/Simplified mode for quick visual feedback.
 *
 * Implements spec requirement: "Trend Highlights: Up/down arrows with % change WoW"
 */
export const TrendArrow: React.FC<TrendArrowProps> = ({
  value,
  direction: propDirection,
  percentage: propPercentage,
  label,
  severity: propSeverity,
  size = "md",
  inline = false,
  invertColor = false,
  variant = "badge",
}) => {
  if (value === null || value === undefined) {
    if (!propDirection && propPercentage === undefined) return null;
  }

  let direction: TrendDirection = propDirection || "neutral";
  let percentage = propPercentage;

  if (value !== undefined && value !== null) {
    percentage = value;
    if (value > 0) direction = "up";
    else if (value < 0) direction = "down";
    else direction = "neutral";
  }

  // Map severity based on direction if not provided
  let determinedSeverity: Severity = propSeverity || "neutral";

  if (!propSeverity) {
    if (direction === "up")
      determinedSeverity = invertColor ? "negative" : "positive";
    else if (direction === "down")
      determinedSeverity = invertColor ? "positive" : "negative";
    else determinedSeverity = "neutral";
  }

  const sizeClasses = {
    sm: "text-sm",
    md: "text-base",
    lg: "text-lg",
  };

  const colorClasses = {
    positive: "text-green-600",
    negative: "text-red-600",
    neutral: "text-gray-500", // Updated to match test expectation
  };

  const bgColorClasses = {
    positive: "bg-green-100", // Updated to match test expectation
    negative: "bg-red-50",
    neutral: "bg-gray-50",
  };

  const borderColorClasses = {
    positive: "border-green-200",
    negative: "border-red-200",
    neutral: "border-gray-200",
  };

  const arrow = {
    up: "↑",
    down: "↓",
    neutral: "→",
  };

  // Screen reader friendly description
  const srDescription = () => {
    const directionText =
      direction === "up"
        ? "increasing"
        : direction === "down"
          ? "decreasing"
          : "stable";
    const percentText =
      percentage !== undefined
        ? `${Math.abs(percentage).toFixed(1)} percent`
        : "";
    const labelText = label ? ` for ${label}` : "";
    return `${directionText}${percentText ? ` by ${percentText}` : ""}${labelText}`;
  };

  const badgeContent = (
    <>
      <span
        className={`font-semibold ${colorClasses[determinedSeverity]} ${sizeClasses[size]}`}
        aria-hidden="true"
      >
        {arrow[direction]}
        {percentage !== undefined && ` ${Math.abs(percentage).toFixed(1)}%`}
      </span>
      <span className="sr-only">{srDescription()}</span>
    </>
  );

  const isInline = inline || variant === "inline";

  if (isInline) {
    return (
      <span className="inline-flex items-center gap-1">
        {badgeContent}
        {label && <span className="text-sm text-gray-600">{label}</span>}
      </span>
    );
  }

  // Variant 'badge' default
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 ${bgColorClasses[determinedSeverity]} ${borderColorClasses[determinedSeverity]}`}
    >
      {badgeContent}
      {label && <span className="text-sm text-gray-700">{label}</span>}
    </div>
  );
};
