import React from 'react';
import type { SimplifiedForecastBlock, ContextSignal } from '../../types/simplified-dashboard';
import { ContextChips } from './ContextChips';

interface ForecastBlockProps {
  data: SimplifiedForecastBlock;
  /** Display color-coded forecast (green=growth, yellow=stable, red=risk) */
  colorCoded?: boolean;
  /** External context signals to display as chips */
  contextSignals?: ContextSignal[];
}

/**
 * Confidence badge component
 * Per spec: Show confidence as simple indicator (low/medium/high)
 */
const ConfidenceBadge = ({ confidence }: { confidence?: number }) => {
  if (confidence === undefined) return null;

  const getLevel = (score: number): { label: string; color: string; bgColor: string } => {
    if (score >= 75) return { label: 'High confidence', color: 'text-green-700', bgColor: 'bg-green-100' };
    if (score >= 50) return { label: 'Medium confidence', color: 'text-yellow-700', bgColor: 'bg-yellow-100' };
    return { label: 'Low confidence', color: 'text-orange-700', bgColor: 'bg-orange-100' };
  };

  const level = getLevel(confidence);

  return (
    <span className={`text-xs font-medium px-2 py-0.5 rounded ${level.bgColor} ${level.color}`}>
      {level.label}
    </span>
  );
};

/**
 * Data readiness warning component
 * Per spec: Show warning when <7 days of data available
 */
const ReadinessWarning = ({
  isReady,
  message,
  dataPoints,
  minRequired,
}: {
  isReady: boolean;
  message?: string;
  dataPoints?: number;
  minRequired?: number;
}) => {
  if (isReady) return null;

  const progress = dataPoints && minRequired ? Math.round((dataPoints / minRequired) * 100) : 0;

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-4">
      <div className="flex items-start gap-3">
        <span className="text-amber-500 text-xl">&#9888;</span>
        <div className="flex-1">
          <h4 className="text-sm font-semibold text-amber-900">Gathering Data</h4>
          <p className="text-sm text-amber-800 mt-1">{message}</p>
          {dataPoints !== undefined && minRequired !== undefined && (
            <div className="mt-2">
              <div className="flex justify-between text-xs text-amber-700 mb-1">
                <span>{dataPoints} of {minRequired} days</span>
                <span>{progress}%</span>
              </div>
              <div className="h-2 bg-amber-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-500"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const ForecastBlock = ({ data, colorCoded = true, contextSignals }: ForecastBlockProps) => {
  /**
   * Get color coding based on trend
   * Green: expected growth (up)
   * Yellow: stable (neutral) 
   * Red: risk/decline (down)
   * Per spec: Essentials block with "Simple color-coding"
   */
  const getColorClass = (trend: 'up' | 'down' | 'neutral') => {
    if (!colorCoded) {
      return 'bg-white border-gray-200';
    }
    
    switch (trend) {
      case 'up':
        return 'bg-green-50 border-green-200';
      case 'down':
        return 'bg-red-50 border-red-200';
      default:
        return 'bg-yellow-50 border-yellow-200';
    }
  };

  const getTrendIcon = (trend: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return <span className="text-green-600 text-xl">↑</span>;
      case 'down':
        return <span className="text-red-600 text-xl">↓</span>;
      default:
        return <span className="text-yellow-600 text-xl">→</span>;
    }
  };

  const getTextColor = (trend: 'up' | 'down' | 'neutral') => {
    if (!colorCoded) {
      return 'text-gray-900';
    }
    
    switch (trend) {
      case 'up':
        return 'text-green-900';
      case 'down':
        return 'text-red-900';
      default:
        return 'text-yellow-900';
    }
  };

  const getStatusBadge = (trend: 'up' | 'down' | 'neutral') => {
    const badgeColors = {
      up: 'bg-green-100 text-green-800',
      down: 'bg-red-100 text-red-800',
      neutral: 'bg-yellow-100 text-yellow-800',
    };
    
    const statusText = {
      up: 'Expected growth',
      down: 'Risk/Decline',
      neutral: 'Stable',
    };

    return (
      <span className={`text-xs font-semibold px-2 py-1 rounded-full ${badgeColors[trend]}`}>
        {statusText[trend]}
      </span>
    );
  };

  return (
    <div className="bg-white p-4 sm:p-6 rounded-lg shadow">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800">What&apos;s Coming</h2>
        {data.isReady && <ConfidenceBadge confidence={data.confidence} />}
      </div>
      <p className="text-sm text-gray-600 mb-4">
        {data.isReady
          ? 'AI forecast based on your recent performance'
          : 'Forecasts will be available once we have enough data'}
      </p>

      {/* Data readiness warning */}
      <ReadinessWarning
        isReady={data.isReady}
        message={data.readinessMessage}
        dataPoints={data.dataPointsAvailable}
        minRequired={data.minDataPointsRequired}
      />

      {/* Context signals chips */}
      {contextSignals && contextSignals.length > 0 && (
        <div className="mb-4">
          <h3 className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
            Market Context
          </h3>
          <ContextChips signals={contextSignals} maxVisible={4} />
        </div>
      )}

      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6 ${!data.isReady ? 'opacity-50' : ''}`}>
        {/* 7-Day Forecast */}
        <div className={`border-2 ${getColorClass(data.sevenDay.trend)} rounded-lg p-4`}>
          <div className="flex items-start justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700">Next 7 Days</h3>
            {colorCoded && getStatusBadge(data.sevenDay.trend)}
          </div>
          
          <div className="flex items-baseline gap-2 mb-2">
            <p className={`text-3xl font-bold ${getTextColor(data.sevenDay.trend)}`}>
              {data.sevenDay.projection}
            </p>
            <div className="flex items-center gap-1">
              {getTrendIcon(data.sevenDay.trend)}
              <span className={`text-sm font-medium ${getTextColor(data.sevenDay.trend)}`}>
                {data.sevenDay.metric}
              </span>
            </div>
          </div>
          
          <p className="text-xs text-gray-600">
            {data.sevenDay.trend === 'up' && '📈 Things are looking good'}
            {data.sevenDay.trend === 'down' && '⚠️ Watch this metric'}
            {data.sevenDay.trend === 'neutral' && '➡️ Staying the same'}
          </p>
        </div>

        {/* 30-Day Forecast */}
        <div className={`border-2 ${getColorClass(data.thirtyDay.trend)} rounded-lg p-4`}>
          <div className="flex items-start justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-700">Next 30 Days</h3>
            {colorCoded && getStatusBadge(data.thirtyDay.trend)}
          </div>
          
          <div className="flex items-baseline gap-2 mb-2">
            <p className={`text-3xl font-bold ${getTextColor(data.thirtyDay.trend)}`}>
              {data.thirtyDay.projection}
            </p>
            <div className="flex items-center gap-1">
              {getTrendIcon(data.thirtyDay.trend)}
              <span className={`text-sm font-medium ${getTextColor(data.thirtyDay.trend)}`}>
                {data.thirtyDay.metric}
              </span>
            </div>
          </div>
          
          <p className="text-xs text-gray-600">
            {data.thirtyDay.trend === 'up' && '📈 Positive trajectory'}
            {data.thirtyDay.trend === 'down' && '⚠️ Consider adjustments'}
            {data.thirtyDay.trend === 'neutral' && '➡️ No major change expected'}
          </p>
        </div>
      </div>

      {/* Explanation */}
      {data.isReady && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
          <h3 className="text-sm font-semibold text-blue-900 mb-2">What this means</h3>
          <p className="text-sm text-blue-900 leading-relaxed">
            {data.explanation}
          </p>
          {data.readinessMessage && (
            <p className="text-xs text-blue-700 mt-2 flex items-center gap-1">
              <span>&#10003;</span> {data.readinessMessage}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
