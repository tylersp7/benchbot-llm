/**
 * DataPriorityPanel - Dashboard panel showing priority actions
 *
 * Displays grouped priority actions with accuracy context summary.
 */

import React from "react";
import type { PriorityAction } from "@/lib/priority-types";
import { groupByTier, sortByPriority } from "@/lib/priority-types";
import type { AccuracyContext } from "@/lib/accuracy-context";
import {
  getAccuracyDescription,
  getAccuracyWarning,
} from "@/lib/accuracy-context";
import { PriorityActionCard } from "./PriorityActionCard";
import { AccuracyGatingBadge } from "./AccuracyGatingBadge";

interface DataPriorityPanelProps {
  actions: PriorityAction[];
  accuracyContext?: AccuracyContext;
  confidenceAdjusted?: boolean;
  title?: string;
  showAccuracySummary?: boolean;
  maxActions?: number;
  compact?: boolean;
}

export function DataPriorityPanel({
  actions,
  accuracyContext,
  confidenceAdjusted = false,
  title = "Priority Actions",
  showAccuracySummary = true,
  maxActions = 5,
  compact = false,
}: DataPriorityPanelProps) {
  const sortedActions = sortByPriority(actions).slice(0, maxActions);
  const grouped = groupByTier(sortedActions);

  const warning = accuracyContext
    ? getAccuracyWarning(accuracyContext)
    : undefined;

  // Count actions by urgency
  const urgentCount =
    grouped.CRITICAL.length + grouped.URGENT.length + grouped.HIGH.length;
  const totalCount = sortedActions.length;

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      {/* Header */}
      <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-gray-900">{title}</h3>
            {totalCount > 0 && (
              <span className="text-xs text-gray-500">
                {urgentCount > 0 && (
                  <span className="font-medium text-red-600">
                    {urgentCount} urgent
                  </span>
                )}
                {urgentCount > 0 && totalCount - urgentCount > 0 && " • "}
                {totalCount - urgentCount > 0 &&
                  `${totalCount - urgentCount} other`}
              </span>
            )}
          </div>

          {accuracyContext && (
            <AccuracyGatingBadge
              confidenceLevel={accuracyContext.confidenceLevel}
              size="md"
              showLabel
            />
          )}
        </div>

        {/* Accuracy warning banner */}
        {warning && (
          <div className="mt-2 flex items-center gap-2 rounded bg-orange-50 px-2 py-1.5 text-xs text-orange-700">
            <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            {warning}
          </div>
        )}

        {/* Confidence adjusted notice */}
        {confidenceAdjusted && (
          <p className="mt-1 text-xs text-gray-500">
            Some priorities were adjusted based on forecast confidence.
          </p>
        )}
      </div>

      {/* Actions list */}
      <div className="p-4">
        {sortedActions.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            <svg
              className="mx-auto mb-3 h-12 w-12 text-gray-300"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={1.5}
                d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="font-medium">All systems operational</p>
            <p className="text-sm">No priority actions needed at this time.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedActions.map(action => (
              <PriorityActionCard
                key={action.id}
                action={action}
                compact={compact}
                showDetails={!compact}
              />
            ))}
          </div>
        )}
      </div>

      {/* Accuracy summary footer */}
      {showAccuracySummary && accuracyContext && (
        <div className="border-t border-gray-100 bg-gray-50 px-4 py-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">
              {getAccuracyDescription(accuracyContext)}
            </span>
            <span className="text-gray-400">
              Based on {accuracyContext.sampleCount} samples (
              {accuracyContext.windowDays}d window)
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact version of the panel for dashboard widgets
 */
export function DataPriorityWidget({
  actions,
  accuracyContext,
}: {
  actions: PriorityAction[];
  accuracyContext?: AccuracyContext;
}) {
  const sortedActions = sortByPriority(actions).slice(0, 3);

  if (sortedActions.length === 0) {
    return (
      <div className="py-4 text-center text-sm text-gray-500">
        No priority actions
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {sortedActions.map(action => (
        <PriorityActionCard
          key={action.id}
          action={action}
          compact
          showDetails={false}
        />
      ))}
      {accuracyContext && accuracyContext.confidenceLevel !== "high" && (
        <p className="mt-2 text-center text-xs text-gray-500">
          {getAccuracyWarning(accuracyContext)}
        </p>
      )}
    </div>
  );
}

export default DataPriorityPanel;
