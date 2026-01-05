/**
 * InsightCard Component
 *
 * Displays a single insight from the health check analysis.
 * Shows category icon, title, summary, and expandable details.
 */

import React, { useState } from "react";
import type { Insight } from "@/types/health-check";

interface InsightCardProps {
  insight: Insight;
  index: number;
}

export function InsightCard({ insight, index }: InsightCardProps) {
  const [expanded, setExpanded] = useState(false);

  // Category icons
  const categoryIcons: Record<Insight["category"], string> = {
    spend_scale: "💰",
    platform_mix: "🎯",
    efficiency: "📈",
    goal_alignment: "🎪",
  };

  // Category labels
  const categoryLabels: Record<Insight["category"], string> = {
    spend_scale: "Spend Analysis",
    platform_mix: "Platform Mix",
    efficiency: "Efficiency",
    goal_alignment: "Goal Alignment",
  };

  // Sentiment colors
  const sentimentClasses = {
    positive: {
      border: "border-green-200",
      bg: "bg-green-50",
      icon: "bg-green-100 text-green-600",
      badge: "bg-green-100 text-green-700",
    },
    neutral: {
      border: "border-blue-200",
      bg: "bg-blue-50",
      icon: "bg-blue-100 text-blue-600",
      badge: "bg-blue-100 text-blue-700",
    },
    negative: {
      border: "border-amber-200",
      bg: "bg-amber-50",
      icon: "bg-amber-100 text-amber-600",
      badge: "bg-amber-100 text-amber-700",
    },
  };

  const colors = sentimentClasses[insight.sentiment];

  return (
    <div
      className={`rounded-xl border-2 ${colors.border} ${colors.bg} p-5 transition-all duration-200 hover:shadow-md`}
    >
      {/* Header */}
      <div className="flex items-start gap-4">
        {/* Icon */}
        <div
          className={`h-12 w-12 flex-shrink-0 rounded-xl ${colors.icon} flex items-center justify-center text-2xl`}
        >
          {categoryIcons[insight.category]}
        </div>

        {/* Content */}
        <div className="min-w-0 flex-1">
          {/* Category badge */}
          <span
            className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${colors.badge} mb-2`}
          >
            {categoryLabels[insight.category]}
          </span>

          {/* Title */}
          <h3 className="mb-1 text-lg font-semibold text-gray-900">
            {insight.title}
          </h3>

          {/* Summary */}
          <p className="leading-relaxed text-gray-700">{insight.summary}</p>

          {/* Expandable details */}
          {insight.details && (
            <div className="mt-3">
              <button
                onClick={() => setExpanded(!expanded)}
                className="flex items-center gap-1 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                {expanded ? "Show less" : "Learn more"}
                <svg
                  className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`}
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

              {expanded && (
                <p className="mt-2 border-t border-gray-200 pt-3 text-sm leading-relaxed text-gray-600">
                  {insight.details}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Compact insight row for email or summary views
 */
export function InsightRow({ insight }: { insight: Insight }) {
  const sentimentIcons = {
    positive: "✅",
    neutral: "ℹ️",
    negative: "⚠️",
  };

  return (
    <div className="flex items-start gap-3 border-b border-gray-100 py-3 last:border-0">
      <span className="flex-shrink-0 text-lg">
        {sentimentIcons[insight.sentiment]}
      </span>
      <div>
        <p className="font-medium text-gray-900">{insight.title}</p>
        <p className="text-sm text-gray-600">{insight.summary}</p>
      </div>
    </div>
  );
}
