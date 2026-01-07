import React, { useState } from "react";

export interface GlossaryTerm {
  term: string;
  simpleDefinition: string;
  technicalDefinition?: string;
  example?: string;
  relatedTerms?: string[];
}

interface GlossaryTooltipProps {
  /**
   * The text to display that triggers the tooltip
   */
  term: string;

  /**
   * The glossary data for this term
   */
  definition: GlossaryTerm;

  /**
   * Whether to show in simple or technical language
   */
  mode?: "simple" | "technical";

  /**
   * Tooltip position
   */
  position?: "top" | "bottom" | "left" | "right";
}

/**
 * Glossary Tooltip Component
 *
 * Displays plain-language definitions of marketing terms on hover.
 * Implements spec requirement: "Tooltips: plain language definitions"
 * And supports advanced users with technical definitions.
 *
 * Example:
 * <GlossaryTooltip
 *   term="CTR"
 *   definition={glossaryData.ctr}
 *   mode="simple"
 * />
 */
export const GlossaryTooltip: React.FC<GlossaryTooltipProps> = ({
  term,
  definition,
  mode = "simple",
  position = "top",
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const tooltipId = `glossary-tooltip-${definition.term.replace(/\s+/g, "-").toLowerCase()}`;

  const displayText =
    mode === "simple"
      ? definition.simpleDefinition
      : definition.technicalDefinition || definition.simpleDefinition;

  const positionClasses = {
    top: "bottom-full mb-2",
    bottom: "top-full mt-2",
    left: "right-full mr-2",
    right: "left-full ml-2",
  };

  // Handle keyboard events for accessibility
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && isVisible) {
      setIsVisible(false);
    }
  };

  return (
    <div className="relative inline-block">
      {/* Trigger text */}
      <button
        type="button"
        onMouseEnter={() => setIsVisible(true)}
        onMouseLeave={() => setIsVisible(false)}
        onFocus={() => setIsVisible(true)}
        onBlur={() => setIsVisible(false)}
        onClick={e => {
          e.preventDefault();
          setIsVisible(!isVisible);
        }}
        onKeyDown={handleKeyDown}
        className="cursor-help rounded font-medium text-blue-600 hover:text-blue-800 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1"
        aria-describedby={isVisible ? tooltipId : undefined}
        aria-expanded={isVisible}
      >
        {term}
        <span className="ml-1 text-xs" aria-hidden="true">
          ?
        </span>
        <span className="sr-only">, click for definition</span>
      </button>

      {/* Tooltip */}
      {isVisible && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`absolute ${positionClasses[position]} pointer-events-none left-1/2 z-50 max-w-xs -translate-x-1/2 transform rounded-lg bg-gray-900 p-3 text-sm text-white shadow-lg`}
        >
          {/* Term Name */}
          <p className="mb-1 font-bold">{definition.term}</p>

          {/* Definition */}
          <p className="mb-2 leading-relaxed text-gray-100">{displayText}</p>

          {/* Example */}
          {definition.example && (
            <div className="mb-2 rounded bg-gray-800 p-2">
              <p className="text-xs font-semibold text-gray-300">Example:</p>
              <p className="text-xs text-gray-200">{definition.example}</p>
            </div>
          )}

          {/* Related Terms */}
          {definition.relatedTerms && definition.relatedTerms.length > 0 && (
            <p className="text-xs text-gray-400">
              See also: {definition.relatedTerms.join(", ")}
            </p>
          )}

          {/* Arrow indicator */}
          <div
            className={`absolute h-2 w-2 rotate-45 transform bg-gray-900 ${
              position === "top"
                ? "-bottom-1 left-1/2 -translate-x-1/2"
                : position === "bottom"
                  ? "-top-1 left-1/2 -translate-x-1/2"
                  : position === "left"
                    ? "-right-1 top-1/2 -translate-y-1/2"
                    : "-left-1 top-1/2 -translate-y-1/2"
            }`}
          />
        </div>
      )}
    </div>
  );
};

/**
 * Glossary Data for Common Marketing Terms
 * Suitable for Essentials/Simplified user audience
 */
export const MARKETING_GLOSSARY: Record<string, GlossaryTerm> = {
  ctr: {
    term: "Click-Through Rate (CTR)",
    simpleDefinition:
      "The percentage of people who see your ad and click it. Higher is better!",
    technicalDefinition:
      "Number of clicks divided by number of impressions, expressed as a percentage.",
    example: "If 100 people see your ad and 5 click it, your CTR is 5%.",
    relatedTerms: ["Impressions", "Clicks", "CPM"],
  },
  cvr: {
    term: "Conversion Rate (CVR)",
    simpleDefinition:
      "The percentage of people who click your ad and take the action you want (like buying or signing up).",
    technicalDefinition:
      "Number of conversions divided by number of clicks, expressed as a percentage.",
    example:
      "If 100 people click your ad and 10 buy something, your CVR is 10%.",
    relatedTerms: ["Conversions", "Clicks", "CPA"],
  },
  cpc: {
    term: "Cost Per Click (CPC)",
    simpleDefinition:
      "How much you pay each time someone clicks your ad. Lower is better!",
    technicalDefinition: "Total ad spend divided by total number of clicks.",
    example: "If you spend $100 and get 50 clicks, your CPC is $2.",
    relatedTerms: ["Cost Per Thousand (CPM)", "Cost Per Action (CPA)"],
  },
  cpa: {
    term: "Cost Per Action (CPA)",
    simpleDefinition:
      "How much you pay per person who takes the action you want (purchase, sign-up, etc).",
    technicalDefinition:
      "Total ad spend divided by total number of conversions.",
    example: "If you spend $200 and get 4 sales, your CPA is $50.",
    relatedTerms: ["Cost Per Click (CPC)", "Conversion Rate (CVR)"],
  },
  roas: {
    term: "Return on Ad Spend (ROAS)",
    simpleDefinition:
      "For every dollar you spend on ads, how many dollars in revenue do you make? Higher is better!",
    technicalDefinition: "Revenue from conversions divided by total ad spend.",
    example:
      "If you spend $100 on ads and make $400 in sales, your ROAS is 4x (or 4:1).",
    relatedTerms: ["ROI", "Conversion Rate"],
  },
  impressions: {
    term: "Impressions",
    simpleDefinition:
      "The number of times your ad is shown. Even if someone doesn't click it, it counts as an impression.",
    technicalDefinition:
      "The total number of times your ad appears on a user's screen.",
    example:
      "If your ad appears in front of 1,000 people, that's 1,000 impressions.",
    relatedTerms: ["Clicks", "CTR", "CPM"],
  },
  clicks: {
    term: "Clicks",
    simpleDefinition:
      "The number of times people click your ad to visit your website.",
    technicalDefinition: "The total number of user interactions with an ad.",
    example:
      "If your ad gets 50 clicks, 50 people visited your website from your ad.",
    relatedTerms: ["Impressions", "CTR", "CPC"],
  },
  conversions: {
    term: "Conversions",
    simpleDefinition:
      "The number of times someone completes the action you want (purchase, sign-up, download, etc).",
    technicalDefinition:
      "A tracked user action that indicates a successful campaign objective.",
    example:
      "If your goal is sales and you get 10 orders, that's 10 conversions.",
    relatedTerms: ["CVR", "CPA", "ROAS"],
  },
  cpm: {
    term: "Cost Per Thousand (CPM)",
    simpleDefinition: "How much you pay per 1,000 times your ad is shown.",
    technicalDefinition:
      "Total ad spend divided by impressions, multiplied by 1,000.",
    example: "If you spend $50 and get 10,000 impressions, your CPM is $5.",
    relatedTerms: ["CPC", "Impressions", "CTR"],
  },
  roi: {
    term: "Return on Investment (ROI)",
    simpleDefinition:
      "A measure of profit compared to what you spent. If ROI is 50%, you made $1.50 for every $1 you spent.",
    technicalDefinition:
      "(Revenue - Spend) / Spend, expressed as a percentage.",
    example: "If you spend $100 and make $150, your ROI is 50%.",
    relatedTerms: ["ROAS", "Profit"],
  },
  budget: {
    term: "Budget",
    simpleDefinition:
      "The total amount of money you set aside to spend on ads during a specific time period.",
    technicalDefinition:
      "The daily or campaign-level spending limit set for an advertising campaign.",
    example:
      "Your monthly budget might be $1,000, so you spend about $33 per day.",
    relatedTerms: ["Spend", "CPA", "CPC"],
  },
};

/**
 * Inline Glossary Wrapper
 * Wraps a term with its definition
 */
interface InlineGlossaryProps {
  term: string;
  glossaryKey: keyof typeof MARKETING_GLOSSARY;
  children?: React.ReactNode;
}

export const InlineGlossary: React.FC<InlineGlossaryProps> = ({
  term,
  glossaryKey,
  children,
}) => {
  const glossaryEntry = MARKETING_GLOSSARY[glossaryKey];

  if (!glossaryEntry) {
    return <span>{children || term}</span>;
  }

  return (
    <GlossaryTooltip
      term={children ? (children as string) : term}
      definition={glossaryEntry}
      mode="simple"
    />
  );
};
