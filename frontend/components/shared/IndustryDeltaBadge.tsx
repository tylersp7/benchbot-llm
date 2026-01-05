import React from "react";

interface IndustryDeltaBadgeProps {
  /** Delta string like "+18%" or "-5%" */
  delta: string;
  /** Size variant */
  size?: "sm" | "md" | "lg";
  /** Optional tooltip text */
  tooltip?: string;
  /** Show arrow indicator */
  showArrow?: boolean;
}

/**
 * IndustryDeltaBadge Component
 *
 * Displays performance vs industry benchmark as a colored badge.
 * - Positive delta (for revenue/ROAS metrics): Green with up arrow
 * - Negative delta (for revenue/ROAS metrics): Red with down arrow
 * - Neutral (within 5%): Gray
 *
 * For cost metrics (CPA, CPC), the color logic is inverted since lower is better.
 */
export const IndustryDeltaBadge = ({
  delta,
  size = "md",
  tooltip,
  showArrow = true,
}: IndustryDeltaBadgeProps) => {
  // Parse the delta value
  const numericValue = parseFloat(delta.replace(/[^-\d.]/g, ""));
  const isPositive =
    delta.startsWith("+") || (!delta.startsWith("-") && numericValue > 0);
  const isNegative = delta.startsWith("-") || numericValue < 0;
  const isNeutral = delta === "N/A" || Math.abs(numericValue) <= 5;
  // Note: isNegative is used implicitly in the else branch

  // Determine colors and arrow
  let bgColor: string;
  let textColor: string;
  let arrow: string | null = null;

  if (delta === "N/A") {
    bgColor = "bg-gray-100";
    textColor = "text-gray-600";
  } else if (isNeutral) {
    bgColor = "bg-gray-100";
    textColor = "text-gray-700";
    arrow = "→";
  } else if (isPositive) {
    bgColor = "bg-green-100";
    textColor = "text-green-700";
    arrow = "↑";
  } else {
    bgColor = "bg-red-100";
    textColor = "text-red-700";
    arrow = "↓";
  }

  // Size classes
  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5",
    md: "text-sm px-2 py-1",
    lg: "text-base px-3 py-1.5",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium ${bgColor} ${textColor} ${sizeClasses[size]}`}
      title={tooltip}
    >
      {showArrow && arrow && <span aria-hidden="true">{arrow}</span>}
      <span>{delta}</span>
    </span>
  );
};

/**
 * IndustryDeltaBadge for cost metrics where lower is better
 *
 * Inverts the color logic: negative delta (lower cost) shows green,
 * positive delta (higher cost) shows red.
 */
export const CostDeltaBadge = ({
  delta,
  size = "md",
  tooltip,
  showArrow = true,
}: IndustryDeltaBadgeProps) => {
  const numericValue = parseFloat(delta.replace(/[^-\d.]/g, ""));
  const isNegative = delta.startsWith("-") || numericValue < 0;
  const isPositive =
    delta.startsWith("+") || (!delta.startsWith("-") && numericValue > 0);
  const isNeutral = delta === "N/A" || Math.abs(numericValue) <= 5;
  // Note: isPositive is used implicitly in the else branch

  let bgColor: string;
  let textColor: string;
  let arrow: string | null = null;

  if (delta === "N/A") {
    bgColor = "bg-gray-100";
    textColor = "text-gray-600";
  } else if (isNeutral) {
    bgColor = "bg-gray-100";
    textColor = "text-gray-700";
    arrow = "→";
  } else if (isNegative) {
    // Lower cost = good
    bgColor = "bg-green-100";
    textColor = "text-green-700";
    arrow = "↓";
  } else {
    // Higher cost = bad
    bgColor = "bg-red-100";
    textColor = "text-red-700";
    arrow = "↑";
  }

  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5",
    md: "text-sm px-2 py-1",
    lg: "text-base px-3 py-1.5",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-medium ${bgColor} ${textColor} ${sizeClasses[size]}`}
      title={tooltip}
    >
      {showArrow && arrow && <span aria-hidden="true">{arrow}</span>}
      <span>{delta}</span>
    </span>
  );
};

export default IndustryDeltaBadge;
