/**
 * Zero-Lead Guidance Component
 *
 * REASONING:
 * Provides actionable guidance when lead volume is insufficient for reliable KPI calculations.
 * Helps users understand what actions to take when leads=0 or volume is too low.
 *
 * ENHANCEMENTS (Session 17):
 * - Priority-based action ordering (critical → tactical → strategic)
 * - Enhanced visual hierarchy with emoji indicators
 * - Improved accessibility with ARIA labels and semantic HTML
 * - Better color contrast for readability
 * - Responsive design for mobile/desktop
 *
 * USAGE:
 * ```tsx
 * {report.zeroLeadGuidance && (
 *   <ZeroLeadGuidance guidance={report.zeroLeadGuidance} />
 * )}
 * ```
 */

import React from "react";
import type { ZeroLeadGuidance as ZeroLeadGuidanceType } from "../lib/report-dto";

interface ZeroLeadGuidanceProps {
  guidance: ZeroLeadGuidanceType;
  className?: string;
}

const VARIANT_STYLES = {
  gathering: {
    container:
      "bg-gradient-to-br from-amber-50 to-amber-100 border-amber-500 text-amber-950",
    badge: "bg-amber-300 text-amber-950 ring-1 ring-amber-400",
    icon: "🚦",
    labelText: "text-amber-900",
    actionBox: "bg-white/80 border border-amber-200 shadow-sm",
  },
  limited: {
    container:
      "bg-gradient-to-br from-yellow-50 to-yellow-100 border-yellow-500 text-yellow-950",
    badge: "bg-yellow-300 text-yellow-950 ring-1 ring-yellow-400",
    icon: "⏳",
    labelText: "text-yellow-900",
    actionBox: "bg-white/80 border border-yellow-200 shadow-sm",
  },
};

export default function ZeroLeadGuidance({
  guidance,
  className,
}: ZeroLeadGuidanceProps) {
  const styles = VARIANT_STYLES[guidance.variant] ?? VARIANT_STYLES.gathering;

  return (
    <section
      className={`rounded-lg border-l-4 p-5 shadow-md transition-all duration-200 hover:shadow-lg md:p-6 ${styles.container} ${
        className ?? ""
      }`}
      aria-label="Zero-lead guidance callout"
      role="region"
      aria-live="polite"
    >
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-1 items-start gap-3">
          <span
            className="flex-shrink-0 text-2xl md:text-3xl"
            role="img"
            aria-label={
              guidance.variant === "gathering"
                ? "Traffic light icon"
                : "Hourglass icon"
            }
          >
            {styles.icon}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`text-xs font-bold uppercase tracking-wider ${styles.labelText}`}
              id="zero-lead-label"
            >
              Data Readiness Support
            </p>
            <h3
              className="mt-1 text-lg font-bold leading-tight md:text-xl"
              id="zero-lead-headline"
            >
              {guidance.headline}
            </h3>
          </div>
        </div>
        <span
          className={`self-start whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold ${styles.badge}`}
          role="status"
          aria-label={`Status: ${guidance.variant === "gathering" ? "Gathering data" : "Limited data"}`}
        >
          {guidance.variant === "gathering" ? "Gathering data" : "Limited data"}
        </span>
      </header>

      {guidance.bullets.length > 0 && (
        <div className="mt-5">
          <h4 className="sr-only">Current situation</h4>
          <ul
            className="space-y-2 text-sm leading-relaxed md:text-base"
            aria-labelledby="zero-lead-headline"
          >
            {guidance.bullets.map((bullet, index) => (
              <li
                key={`zero-lead-bullet-${index}`}
                className="flex items-start gap-2.5"
              >
                <span
                  className="mt-1 flex-shrink-0 text-base leading-none text-amber-700"
                  aria-hidden="true"
                >
                  •
                </span>
                <span className="flex-1">{bullet}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {guidance.actions.length > 0 && (
        <div
          className={`mt-5 rounded-lg p-4 text-sm md:text-base ${styles.actionBox}`}
          role="complementary"
          aria-labelledby="zero-lead-actions-heading"
        >
          <h4
            id="zero-lead-actions-heading"
            className="flex items-center gap-2 text-base font-bold"
          >
            <span aria-hidden="true">📋</span>
            <span>Recommended Actions</span>
          </h4>
          <ol className="mt-3 space-y-2.5 pl-0">
            {guidance.actions.map((action, index) => {
              // ENHANCEMENT: Parse priority indicators from action text
              const isCritical = action.includes("🔴 CRITICAL");

              return (
                <li
                  key={`zero-lead-action-${index}`}
                  className={`flex items-start gap-3 leading-relaxed ${
                    isCritical ? "font-semibold" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 flex-shrink-0 font-bold ${
                      isCritical ? "text-red-600" : "text-gray-600"
                    }`}
                    aria-hidden="true"
                  >
                    {index + 1}.
                  </span>
                  <span className="flex-1">{action}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
