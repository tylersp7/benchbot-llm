/**
 * Comparison Summary Component
 *
 * Shows before/after totals for the simulation.
 * Displays total conversions, revenue, spend, blended CPA, and blended ROAS.
 */

import React from 'react';
import type { SimulationResult } from '@/types/budget-simulator';

interface ComparisonSummaryProps {
  result: SimulationResult;
}

export function ComparisonSummary({ result }: ComparisonSummaryProps) {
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
          <span className="text-sm text-gray-500">
            Model: <span className="font-medium">{result.modelUsed}</span>
          </span>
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
    </div>
  );
}

export default ComparisonSummary;
