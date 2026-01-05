/**
 * ScoreGauge Component
 *
 * Visual circular gauge showing the health score 0-100.
 * Uses SVG for the circular progress ring.
 */

import React from "react";
import { getScoreGrade, getScoreColor } from "@/lib/health-check/scoring";

interface ScoreGaugeProps {
  score: number;
  size?: "sm" | "md" | "lg";
  showGrade?: boolean;
}

export function ScoreGauge({
  score,
  size = "md",
  showGrade = true,
}: ScoreGaugeProps) {
  const grade = getScoreGrade(score);
  const colorName = getScoreColor(score);

  // Size configurations
  const sizeConfig = {
    sm: {
      diameter: 100,
      strokeWidth: 8,
      fontSize: "text-2xl",
      gradeSize: "text-sm",
    },
    md: {
      diameter: 160,
      strokeWidth: 12,
      fontSize: "text-4xl",
      gradeSize: "text-base",
    },
    lg: {
      diameter: 220,
      strokeWidth: 16,
      fontSize: "text-5xl",
      gradeSize: "text-lg",
    },
  };

  const config = sizeConfig[size];
  const radius = (config.diameter - config.strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  // Color mapping
  const colorClasses = {
    green: {
      stroke: "stroke-green-500",
      text: "text-green-600",
      bg: "bg-green-100",
      gradeBg: "bg-green-500",
    },
    yellow: {
      stroke: "stroke-yellow-500",
      text: "text-yellow-600",
      bg: "bg-yellow-100",
      gradeBg: "bg-yellow-500",
    },
    red: {
      stroke: "stroke-red-500",
      text: "text-red-600",
      bg: "bg-red-100",
      gradeBg: "bg-red-500",
    },
  };

  const colors = colorClasses[colorName as keyof typeof colorClasses];

  return (
    <div className="relative inline-flex flex-col items-center">
      <svg
        width={config.diameter}
        height={config.diameter}
        className="-rotate-90 transform"
      >
        {/* Background circle */}
        <circle
          cx={config.diameter / 2}
          cy={config.diameter / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={config.strokeWidth}
          className="text-gray-200"
        />
        {/* Progress circle */}
        <circle
          cx={config.diameter / 2}
          cy={config.diameter / 2}
          r={radius}
          fill="none"
          strokeWidth={config.strokeWidth}
          strokeLinecap="round"
          className={`${colors.stroke} transition-all duration-1000 ease-out`}
          style={{
            strokeDasharray: circumference,
            strokeDashoffset,
          }}
        />
      </svg>

      {/* Center content */}
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`font-bold ${config.fontSize} ${colors.text}`}>
          {score}
        </span>
        {showGrade && (
          <span
            className={`mt-1 rounded-full px-2 py-0.5 font-semibold text-white ${config.gradeSize} ${colors.gradeBg}`}
          >
            Grade {grade}
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Mini score badge for compact display
 */
export function ScoreBadge({ score }: { score: number }) {
  const grade = getScoreGrade(score);
  const colorName = getScoreColor(score);

  const colorClasses = {
    green: "bg-green-100 text-green-800 border-green-200",
    yellow: "bg-yellow-100 text-yellow-800 border-yellow-200",
    red: "bg-red-100 text-red-800 border-red-200",
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-sm font-medium ${colorClasses[colorName as keyof typeof colorClasses]}`}
    >
      <span className="font-bold">{score}</span>
      <span className="text-xs opacity-75">/ 100</span>
      <span className="ml-1 font-semibold">{grade}</span>
    </span>
  );
}
