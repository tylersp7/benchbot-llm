import React from "react";
import type { ZeroLeadGuidance as ZeroLeadGuidanceType } from "../lib/report-dto";

interface ZeroLeadGuidanceProps {
  guidance: ZeroLeadGuidanceType;
  className?: string;
}

const VARIANT_STYLES = {
  gathering: {
    container: "bg-amber-50 border-amber-400 text-amber-900",
    badge: "bg-amber-200 text-amber-900",
    icon: "🚦",
    labelText: "text-amber-800",
  },
  limited: {
    container: "bg-yellow-50 border-yellow-400 text-yellow-900",
    badge: "bg-yellow-200 text-yellow-900",
    icon: "⏳",
    labelText: "text-yellow-700",
  },
};

export default function ZeroLeadGuidance({
  guidance,
  className,
}: ZeroLeadGuidanceProps) {
  const styles = VARIANT_STYLES[guidance.variant] ?? VARIANT_STYLES.gathering;

  return (
    <section
      className={`rounded-lg border-l-4 p-5 shadow-sm transition-all ${styles.container} ${
        className ?? ""
      }`}
      aria-label="Zero-lead guidance callout"
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="text-2xl" role="img" aria-hidden>
            {styles.icon}
          </span>
          <div>
            <p
              className={`text-xs font-semibold uppercase tracking-wide ${styles.labelText}`}
            >
              Data Readiness Support
            </p>
            <h3 className="mt-1 text-lg font-semibold">{guidance.headline}</h3>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${styles.badge}`}>
          {guidance.variant === "gathering" ? "Gathering data" : "Limited data"}
        </span>
      </header>

      {guidance.bullets.length > 0 && (
        <ul className="mt-4 space-y-1 text-sm leading-5">
          {guidance.bullets.map((bullet, index) => (
            <li key={`zero-lead-bullet-${index}`} className="flex gap-2">
              <span className="mt-1 text-base leading-none text-amber-700">•</span>
              <span>{bullet}</span>
            </li>
          ))}
        </ul>
      )}

      {guidance.actions.length > 0 && (
        <div className="mt-4 rounded-md bg-white/70 p-3 text-sm text-amber-900">
          <p className="font-semibold">Suggested next steps</p>
          <ol className="mt-2 list-decimal space-y-2 pl-5">
            {guidance.actions.map((action, index) => (
              <li key={`zero-lead-action-${index}`} className="leading-5">
                {action}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
