/**
 * PriorityActionCard - Priority-coded action card component
 *
 * Displays a single priority action with color-coding based on tier,
 * expandable details, and optional accuracy gating badge.
 */

import React, { useState } from "react";
import Link from "next/link";
import type { PriorityAction } from "@/lib/priority-types";
import { getTierDisplay } from "@/lib/priority-types";
import { AccuracyGatingBadge } from "./AccuracyGatingBadge";

interface PriorityActionCardProps {
  action: PriorityAction;
  showDetails?: boolean;
  compact?: boolean;
}

export function PriorityActionCard({
  action,
  showDetails = true,
  compact = false,
}: PriorityActionCardProps) {
  const [expanded, setExpanded] = useState(false);
  const display = getTierDisplay(action.tier);

  // Tier-based styling
  const tierStyles: Record<
    string,
    { border: string; bg: string; text: string }
  > = {
    CRITICAL: {
      border: "border-red-300",
      bg: "bg-red-50",
      text: "text-red-800",
    },
    URGENT: {
      border: "border-orange-300",
      bg: "bg-orange-50",
      text: "text-orange-800",
    },
    HIGH: {
      border: "border-yellow-300",
      bg: "bg-yellow-50",
      text: "text-yellow-800",
    },
    MEDIUM: {
      border: "border-blue-300",
      bg: "bg-blue-50",
      text: "text-blue-800",
    },
    LOW: {
      border: "border-gray-300",
      bg: "bg-gray-50",
      text: "text-gray-700",
    },
    INFORMATIONAL: {
      border: "border-slate-200",
      bg: "bg-slate-50",
      text: "text-slate-600",
    },
  };

  const style = tierStyles[action.tier] || tierStyles.INFORMATIONAL;

  if (compact) {
    return (
      <div
        className={`flex items-center gap-2 rounded-md border px-3 py-2 ${style.border} ${style.bg}`}
      >
        <span
          className={`rounded px-1.5 py-0.5 text-xs font-semibold ${style.text}`}
          style={{ backgroundColor: display.bgColor }}
        >
          {display.label}
        </span>
        <span className="flex-1 text-sm text-gray-700">{action.title}</span>
        {action.accuracyGated && (
          <AccuracyGatingBadge
            confidenceLevel={action.confidenceLevel}
            size="sm"
          />
        )}
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border ${style.border} ${style.bg} overflow-hidden`}
    >
      {/* Header */}
      <div className="flex items-start justify-between px-4 py-3">
        <div className="flex items-start gap-3">
          {/* Priority badge */}
          <span
            className={`rounded px-2 py-1 text-xs font-bold ${style.text}`}
            style={{ backgroundColor: display.bgColor }}
          >
            {display.label}
          </span>

          <div className="flex-1">
            <h3 className="font-medium text-gray-900">{action.title}</h3>
            {action.accuracyGated && action.originalTier && (
              <p className="mt-0.5 text-xs text-gray-500">
                Originally {getTierDisplay(action.originalTier).label} priority
                {action.adjustmentReason && ` • ${action.adjustmentReason}`}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {action.accuracyGated && (
            <AccuracyGatingBadge
              confidenceLevel={action.confidenceLevel}
              size="md"
            />
          )}
          {showDetails && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="p-1 text-gray-400 hover:text-gray-600"
              aria-label={expanded ? "Collapse" : "Expand"}
            >
              <svg
                className={`h-5 w-5 transition-transform ${expanded ? "rotate-180" : ""}`}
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
            </button>
          )}
        </div>
      </div>

      {/* Description (always visible) */}
      <div className="px-4 pb-3">
        <p className="text-sm text-gray-600">{action.description}</p>
      </div>

      {/* Expanded details */}
      {expanded && showDetails && (
        <div className="border-t border-gray-200 bg-white/50 px-4 py-3">
          {/* Signals */}
          {action.signals.length > 0 && (
            <div className="mb-3">
              <h4 className="mb-2 text-xs font-semibold uppercase text-gray-500">
                Contributing Signals
              </h4>
              <div className="flex flex-wrap gap-2">
                {action.signals.map((signal, idx) => (
                  <span
                    key={idx}
                    className={`rounded px-2 py-1 text-xs ${
                      signal.impact === "negative"
                        ? "bg-red-100 text-red-700"
                        : signal.impact === "positive"
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {signal.source.replace(/_/g, " ")}:{" "}
                    {typeof signal.value === "boolean"
                      ? signal.value
                        ? "Yes"
                        : "No"
                      : signal.value}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Action button */}
          {action.actionUrl && (
            <Link
              href={action.actionUrl}
              className="inline-flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-800"
            >
              Take action
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

export default PriorityActionCard;
