/**
 * Goal Progress Card
 *
 * Displays progress toward user-stated goals with visual indicators,
 * trend arrows, and milestone tracking.
 *
 * @see docs/ENHANCEMENT_ROADMAP.md - Enhancement #6
 */

import React, { memo } from "react";
import useSWR from "swr";
import { formatGoalValue, type GoalProgress } from "@/lib/server/goal-progress";

interface GoalProgressData {
  goals: GoalProgress[];
  summary: {
    totalGoals: number;
    achieved: number;
    onTrack: number;
    atRisk: number;
    offTrack: number;
    overallStatus: "excellent" | "good" | "needs_attention" | "critical";
    summary: string;
  };
  periodLabel: string;
}

const fetcher = (url: string) => fetch(url).then(r => r.json());

/**
 * Status badge colors and icons
 */
const STATUS_CONFIG = {
  achieved: {
    color: "bg-green-100 text-green-800 border-green-200",
    icon: "✓",
    label: "Achieved",
  },
  on_track: {
    color: "bg-blue-100 text-blue-800 border-blue-200",
    icon: "↗",
    label: "On Track",
  },
  at_risk: {
    color: "bg-yellow-100 text-yellow-800 border-yellow-200",
    icon: "⚠",
    label: "At Risk",
  },
  off_track: {
    color: "bg-red-100 text-red-800 border-red-200",
    icon: "↓",
    label: "Off Track",
  },
  no_target: {
    color: "bg-gray-100 text-gray-600 border-gray-200",
    icon: "—",
    label: "No Target",
  },
};

/**
 * Overall status colors
 */
const OVERALL_STATUS_CONFIG = {
  excellent: { color: "text-green-600", bg: "bg-green-50", icon: "🎯" },
  good: { color: "text-blue-600", bg: "bg-blue-50", icon: "👍" },
  needs_attention: { color: "text-yellow-600", bg: "bg-yellow-50", icon: "⚡" },
  critical: { color: "text-red-600", bg: "bg-red-50", icon: "🚨" },
};

/**
 * Progress bar component - memoized to prevent unnecessary re-renders
 */
const ProgressBar = memo(function ProgressBar({
  percent,
  status,
}: {
  percent: number | null;
  status: GoalProgress["status"];
}) {
  if (percent === null) return null;

  const cappedPercent = Math.min(percent, 100);
  const barColor =
    status === "achieved"
      ? "bg-green-500"
      : status === "on_track"
        ? "bg-blue-500"
        : status === "at_risk"
          ? "bg-yellow-500"
          : "bg-red-500";

  return (
    <div className="mt-2 h-2 w-full rounded-full bg-gray-200">
      <div
        className={`${barColor} h-2 rounded-full transition-all duration-500`}
        style={{ width: `${cappedPercent}%` }}
      />
    </div>
  );
});

/**
 * Single goal progress item - memoized to prevent unnecessary re-renders
 */
const GoalProgressItem = memo(function GoalProgressItem({
  goal,
}: {
  goal: GoalProgress;
}) {
  const statusConfig = STATUS_CONFIG[goal.status];
  const trendIcon =
    goal.trend === "improving" ? "↑" : goal.trend === "declining" ? "↓" : "→";
  const trendColor =
    goal.trend === "improving"
      ? "text-green-600"
      : goal.trend === "declining"
        ? "text-red-600"
        : "text-gray-500";

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-2 flex items-start justify-between">
        <div>
          <h4 className="font-medium text-gray-900">{goal.goalLabel}</h4>
          <p className="mt-0.5 text-sm text-gray-500">{goal.statusMessage}</p>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-medium ${statusConfig.color}`}
        >
          {statusConfig.icon} {statusConfig.label}
        </span>
      </div>

      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-2xl font-bold text-gray-900">
          {formatGoalValue(goal.currentValue, goal.format, goal.unit)}
        </span>
        <span className={`text-sm font-medium ${trendColor}`}>
          {trendIcon} {Math.abs(goal.changePercent)}%
        </span>
        {goal.targetValue !== null && (
          <span className="text-sm text-gray-500">
            / {formatGoalValue(goal.targetValue, goal.format, goal.unit)} target
          </span>
        )}
      </div>

      {goal.progressPercent !== null && (
        <>
          <ProgressBar percent={goal.progressPercent} status={goal.status} />
          <div className="mt-1 flex justify-between text-xs text-gray-500">
            <span>{Math.round(goal.progressPercent)}% of target</span>
            {goal.milestones.filter(m => m.achieved).length > 0 && (
              <span>
                {goal.milestones.filter(m => m.achieved).length}/
                {goal.milestones.length} milestones
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
});

/**
 * Main Goal Progress Card component
 */
export const GoalProgressCard: React.FC<{ className?: string }> = ({
  className = "",
}) => {
  const { data, error, isLoading } = useSWR<{
    ok: boolean;
    data: GoalProgressData;
  }>(
    "/api/dashboard/goal-progress",
    fetcher,
    { refreshInterval: 60000 } // Refresh every minute
  );

  if (isLoading) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="animate-pulse">
          <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
          <div className="space-y-4">
            <div className="h-24 rounded bg-gray-100"></div>
            <div className="h-24 rounded bg-gray-100"></div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data?.ok || !data?.data) {
    return (
      <div
        className={`rounded-xl border border-gray-200 bg-white p-6 ${className}`}
      >
        <div className="text-center text-gray-500">
          <p>Unable to load goal progress</p>
        </div>
      </div>
    );
  }

  const { goals, summary, periodLabel } = data.data;
  const overallConfig = OVERALL_STATUS_CONFIG[summary.overallStatus];

  return (
    <div
      className={`rounded-xl border border-gray-200 bg-white shadow-sm ${className}`}
    >
      {/* Header */}
      <div className={`border-b border-gray-100 px-6 py-4 ${overallConfig.bg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-2xl">{overallConfig.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900">Goal Progress</h3>
              <p className="text-sm text-gray-500">{periodLabel}</p>
            </div>
          </div>
          <div className="text-right">
            <div className={`text-sm font-medium ${overallConfig.color}`}>
              {summary.achieved + summary.onTrack} of {summary.totalGoals} on
              track
            </div>
            <div className="mt-0.5 text-xs text-gray-500">
              {summary.summary}
            </div>
          </div>
        </div>
      </div>

      {/* Goal List */}
      <div className="space-y-3 p-4">
        {goals.map(goal => (
          <GoalProgressItem key={goal.goal} goal={goal} />
        ))}
      </div>

      {/* Footer with quick stats */}
      <div className="rounded-b-xl border-t border-gray-100 bg-gray-50 px-6 py-3">
        <div className="flex justify-around text-center text-xs">
          <div>
            <span className="block text-lg font-bold text-green-600">
              {summary.achieved}
            </span>
            <span className="text-gray-500">Achieved</span>
          </div>
          <div>
            <span className="block text-lg font-bold text-blue-600">
              {summary.onTrack}
            </span>
            <span className="text-gray-500">On Track</span>
          </div>
          <div>
            <span className="block text-lg font-bold text-yellow-600">
              {summary.atRisk}
            </span>
            <span className="text-gray-500">At Risk</span>
          </div>
          <div>
            <span className="block text-lg font-bold text-red-600">
              {summary.offTrack}
            </span>
            <span className="text-gray-500">Off Track</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GoalProgressCard;
