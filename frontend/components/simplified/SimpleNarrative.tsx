import React from "react";

interface SimpleNarrativeProps {
  /**
   * The plain-language text to display
   * Example: "Your Google Ads are doing well 🌟"
   */
  text: string;

  /**
   * Optional emoji or icon to accompany the narrative
   */
  icon?: string;

  /**
   * Classification of the narrative for styling
   */
  tone?: "positive" | "warning" | "neutral" | "alert";

  /**
   * Optional subtext or supporting detail
   */
  detail?: string;

  /**
   * Whether to show as a callout box or inline text
   */
  variant?: "box" | "inline" | "card";
}

/**
 * SimpleNarrative Component
 *
 * Displays AI-generated, plain-language summaries of performance and trends.
 * Implements spec requirement: "Plain-Language Narratives: Auto-generated summaries for performance and next steps"
 *
 * Example narratives:
 * - "Your Google Ads are doing well 🌟"
 * - "Click-through rate dropped slightly ↓"
 * - "Facebook ads are costing a bit more per click this week. Consider reviewing your audience or pausing low-converting ones."
 */
export const SimpleNarrative: React.FC<SimpleNarrativeProps> = ({
  text,
  icon,
  tone = "neutral",
  detail,
  variant = "box",
}) => {
  const toneStyles = {
    positive: {
      bg: "bg-green-50",
      border: "border-green-200",
      text: "text-green-900",
      icon: "text-green-600",
    },
    warning: {
      bg: "bg-yellow-50",
      border: "border-yellow-200",
      text: "text-yellow-900",
      icon: "text-yellow-600",
    },
    neutral: {
      bg: "bg-blue-50",
      border: "border-blue-200",
      text: "text-blue-900",
      icon: "text-blue-600",
    },
    alert: {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-900",
      icon: "text-red-600",
    },
  };

  const styles = toneStyles[tone];

  if (variant === "inline") {
    return (
      <p className={`${styles.text} text-sm`}>
        {icon && (
          <span className={`${styles.icon} mr-2`} aria-hidden="true">
            {icon}
          </span>
        )}
        {text}
        {detail && (
          <span className="mt-1 block text-xs opacity-75">{detail}</span>
        )}
      </p>
    );
  }

  if (variant === "card") {
    return (
      <div className={`${styles.bg} border ${styles.border} rounded-lg p-4`}>
        <div className="flex items-start gap-3">
          {icon && (
            <span
              className={`${styles.icon} flex-shrink-0 text-xl`}
              aria-hidden="true"
            >
              {icon}
            </span>
          )}
          <div>
            <p className={`${styles.text} text-sm font-medium leading-relaxed`}>
              {text}
            </p>
            {detail && (
              <p className={`${styles.text} mt-2 text-xs opacity-75`}>
                {detail}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Default box variant
  return (
    <div className={`${styles.bg} border-l-4 ${styles.border} py-3 pl-4`}>
      <div className="flex items-start gap-2">
        {icon && (
          <span
            className={`${styles.icon} flex-shrink-0 text-lg`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
        <div>
          <p className={`${styles.text} text-sm leading-relaxed`}>{text}</p>
          {detail && (
            <p className={`${styles.text} mt-1 text-xs opacity-75`}>{detail}</p>
          )}
        </div>
      </div>
    </div>
  );
};
