/**
 * Comparison Summary Component
 *
 * Shows before/after totals for the simulation.
 * Displays total conversions, revenue, spend, blended CPA, and blended ROAS.
 *
 * Phase 5 Enhancements:
 * - Risk indicator badge based on budget change magnitude
 * - Model assumptions tooltip with methodology explanation
 * - Baseline comparison ("do nothing" scenario)
 */

import React, { useState } from 'react';
import type { SimulationResult } from '@/types/budget-simulator';

interface ComparisonSummaryProps {
  result: SimulationResult;
}

// Model assumptions for tooltip
const MODEL_ASSUMPTIONS: Record<string, { title: string; assumptions: string[]; bestFor: string }> = {
  linear: {
    title: 'Linear Scaling Model',
    assumptions: [
      'Conversions scale proportionally with spend',
      'No diminishing returns at higher spend levels',
      'All platforms respond equally to budget changes',
    ],
    bestFor: 'Small budget adjustments (±10%)',
  },
  efficiency_curve: {
    title: 'Efficiency Curve Model',
    assumptions: [
      'Diminishing returns apply as spend increases',
      'Platform-specific decay rates based on industry data',
      'Efficiency drops faster for niche platforms',
    ],
    bestFor: 'Moderate reallocations (±30%)',
  },
  forecast_integrated: {
    title: 'ML Forecast Model',
    assumptions: [
      'Uses historical seasonality patterns',
      'Accounts for platform-specific trends',
      'Requires 30+ days of historical data',
    ],
    bestFor: 'Long-term planning and major changes',
  },
};

// Risk level thresholds
const getRiskLevel = (totalChangePercent: number): { level: 'low' | 'moderate' | 'high'; label: string; color: string } => {
  const absChange = Math.abs(totalChangePercent);
  if (absChange <= 15) {
    return { level: 'low', label: 'Low Risk', color: 'bg-green-100 text-green-700' };
  }
  if (absChange <= 30) {
    return { level: 'moderate', label: 'Moderate Risk', color: 'bg-yellow-100 text-yellow-700' };
  }
  return { level: 'high', label: 'High Risk', color: 'bg-red-100 text-red-700' };
};

export function ComparisonSummary({ result }: ComparisonSummaryProps) {
  const [showAssumptions, setShowAssumptions] = useState(false);

  // Calculate risk level based on total spend change
  const riskLevel = getRiskLevel(result.totalSpend.deltaPercent);

  // Get model assumptions
  const modelInfo = MODEL_ASSUMPTIONS[result.modelUsed] || MODEL_ASSUMPTIONS.efficiency_curve;

  // Helper for delta badge
  const DeltaBadge = ({
    delta,
    deltaPercent,
    invert = false,
  }: {
    delta: number;
    deltaPercent: number;
    invert?: boolean;
  }) => {
    const isPositive = invert ? delta < 0 : delta > 0;
    const isNegative = invert ? delta > 0 : delta < 0;

    if (Math.abs(deltaPercent) < 0.1) {
      return <span className="text-xs text-gray-500">No change</span>;
    }

    return (
      <span
        className={`text-sm font-medium ${
          isPositive ? 'text-green-600' : isNegative ? 'text-red-600' : 'text-gray-600'
        }`}
      >
        {isPositive ? '↑' : '↓'} {Math.abs(deltaPercent).toFixed(1)}%
      </span>
    );
  };

  // Determine overall outcome sentiment
  const overallPositive =
    result.totalConversions.delta > 0 ||
    result.blendedCPA.delta < 0 ||
    result.blendedROAS.delta > 0;

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Simulation Summary</h3>
        <div className="flex items-center gap-2">
          {/* Risk indicator badge */}
          <span className={`text-xs px-2 py-1 rounded-full ${riskLevel.color}`}>
            {riskLevel.label}
          </span>

          {/* Model with assumptions tooltip trigger */}
          <div className="relative">
            <button
              onClick={() => setShowAssumptions(!showAssumptions)}
              className="text-sm text-gray-500 hover:text-gray-700 flex items-center gap-1"
              aria-label="View model assumptions"
            >
              Model: <span className="font-medium">{result.modelUsed}</span>
              <span className="text-xs">ⓘ</span>
            </button>

            {/* Assumptions tooltip */}
            {showAssumptions && (
              <div className="absolute right-0 top-full mt-2 w-72 bg-white border border-gray-200 rounded-lg shadow-lg p-4 z-10">
                <h4 className="font-semibold text-gray-900 mb-2">{modelInfo.title}</h4>
                <p className="text-xs text-gray-500 mb-2">Assumptions:</p>
                <ul className="text-sm text-gray-700 space-y-1 mb-3">
                  {modelInfo.assumptions.map((assumption, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-gray-400">•</span>
                      {assumption}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-blue-600">
                  <strong>Best for:</strong> {modelInfo.bestFor}
                </p>
                <button
                  onClick={() => setShowAssumptions(false)}
                  className="mt-2 text-xs text-gray-500 hover:text-gray-700"
                >
                  Close
                </button>
              </div>
            )}
          </div>

          {/* Confidence badge */}
          <span
            className={`text-xs px-2 py-1 rounded-full ${
              result.confidence >= 0.6
                ? 'bg-green-100 text-green-700'
                : result.confidence >= 0.4
                  ? 'bg-yellow-100 text-yellow-700'
                  : 'bg-red-100 text-red-700'
            }`}
          >
            {(result.confidence * 100).toFixed(0)}% confidence
          </span>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {/* Total Conversions */}
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Conversions</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              {result.totalConversions.projected.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-gray-500">
              was {result.totalConversions.current.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
            <DeltaBadge
              delta={result.totalConversions.delta}
              deltaPercent={result.totalConversions.deltaPercent}
            />
          </div>
        </div>

        {/* Total Revenue */}
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Revenue</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              ${result.totalRevenue.projected.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-gray-500">
              was ${result.totalRevenue.current.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
            <DeltaBadge
              delta={result.totalRevenue.delta}
              deltaPercent={result.totalRevenue.deltaPercent}
            />
          </div>
        </div>

        {/* Total Spend */}
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Spend</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              ${result.totalSpend.projected.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-gray-500">
              was ${result.totalSpend.current.toLocaleString(undefined, {
                maximumFractionDigits: 0,
              })}
            </span>
            <DeltaBadge
              delta={result.totalSpend.delta}
              deltaPercent={result.totalSpend.deltaPercent}
              invert
            />
          </div>
        </div>

        {/* Blended CPA */}
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Blended CPA</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              ${result.blendedCPA.projected.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-gray-500">
              was ${result.blendedCPA.current.toLocaleString(undefined, {
                maximumFractionDigits: 2,
              })}
            </span>
            <DeltaBadge
              delta={result.blendedCPA.delta}
              deltaPercent={result.blendedCPA.deltaPercent}
              invert
            />
          </div>
        </div>

        {/* Blended ROAS */}
        <div className="bg-gray-50 rounded-lg p-4">
          <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Blended ROAS</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-gray-900">
              {result.blendedROAS.projected.toFixed(2)}x
            </span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs text-gray-500">was {result.blendedROAS.current.toFixed(2)}x</span>
            <DeltaBadge
              delta={result.blendedROAS.delta}
              deltaPercent={result.blendedROAS.deltaPercent}
            />
          </div>
        </div>
      </div>

      {/* Baseline Comparison ("Do Nothing" scenario) */}
      <div className="mt-4 p-4 bg-gray-50 border border-gray-200 rounded-lg">
        <h4 className="text-sm font-semibold text-gray-700 mb-2">
          📊 vs. "Do Nothing" Baseline
        </h4>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <p className="text-gray-500">Conversions</p>
            <p className="font-medium">
              {result.totalConversions.delta > 0 ? '+' : ''}
              {result.totalConversions.delta.toFixed(0)}{' '}
              <span className="text-xs text-gray-400">
                ({result.totalConversions.deltaPercent > 0 ? '+' : ''}
                {result.totalConversions.deltaPercent.toFixed(1)}%)
              </span>
            </p>
          </div>
          <div>
            <p className="text-gray-500">Revenue</p>
            <p className="font-medium">
              {result.totalRevenue.delta > 0 ? '+' : ''}${result.totalRevenue.delta.toFixed(0)}{' '}
              <span className="text-xs text-gray-400">
                ({result.totalRevenue.deltaPercent > 0 ? '+' : ''}
                {result.totalRevenue.deltaPercent.toFixed(1)}%)
              </span>
            </p>
          </div>
          <div>
            <p className="text-gray-500">CPA Change</p>
            <p className={`font-medium ${result.blendedCPA.delta < 0 ? 'text-green-600' : result.blendedCPA.delta > 0 ? 'text-red-600' : ''}`}>
              {result.blendedCPA.delta > 0 ? '+' : ''}${result.blendedCPA.delta.toFixed(2)}{' '}
              <span className="text-xs text-gray-400">
                ({result.blendedCPA.deltaPercent > 0 ? '+' : ''}
                {result.blendedCPA.deltaPercent.toFixed(1)}%)
              </span>
            </p>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Compared to maintaining current allocation with no changes.
        </p>
      </div>

      {/* Overall recommendation */}
      <div
        className={`mt-4 p-3 rounded-lg ${
          overallPositive
            ? 'bg-green-50 border border-green-200'
            : 'bg-yellow-50 border border-yellow-200'
        }`}
      >
        <p className={`text-sm ${overallPositive ? 'text-green-800' : 'text-yellow-800'}`}>
          {overallPositive ? '✓ ' : '⚠️ '}
          {overallPositive
            ? 'This reallocation is projected to improve overall performance.'
            : 'This reallocation may not significantly improve performance. Consider adjusting the allocation.'}
        </p>
      </div>

      {/* High risk warning */}
      {riskLevel.level === 'high' && (
        <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-700">
            ⚠️ <strong>High Risk:</strong> Budget changes exceeding 30% may have unpredictable outcomes.
            Consider phasing the changes over multiple weeks to monitor actual performance.
          </p>
        </div>
      )}
    </div>
  );
}

export default ComparisonSummary;
