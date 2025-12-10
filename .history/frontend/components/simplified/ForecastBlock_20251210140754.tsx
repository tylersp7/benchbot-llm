import React from 'react';
import type { SimplifiedForecastBlock } from '../../types/simplified-dashboard';

interface ForecastBlockProps {
  data: SimplifiedForecastBlock;
  /** Display color-coded forecast (green=growth, yellow=stable, red=risk) */
  colorCoded?: boolean;
}

export const ForecastBlock = ({ data, colorCoded = true }: ForecastBlockProps) => {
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
    <div className="bg-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">📊 What's Coming</h2>
      <p className="text-sm text-gray-600 mb-4">AI forecast based on your recent performance</p>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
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
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">What this means</h3>
        <p className="text-sm text-blue-900 leading-relaxed">
          {data.explanation}
        </p>
      </div>
    </div>
  );
};
