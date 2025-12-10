import React from 'react';
import { TrendArrow } from './TrendArrow';
import type { SimplifiedPerformanceSummary } from '../../types/simplified-dashboard';

interface PerformanceSummaryProps {
  data: SimplifiedPerformanceSummary;
  /** Show compact version for mobile */
  compact?: boolean;
}

export const PerformanceSummary = ({ data, compact = false }: PerformanceSummaryProps) => {
  /**
   * Get efficiency badge color based on status
   * Implements spec requirement: "Cost efficiency: simple badge (Good / OK / Needs Attention)"
   */
  const getEfficiencyColor = (status: string) => {
    const lowerStatus = status.toLowerCase();
    if (lowerStatus.includes('good') || lowerStatus.includes('excellent')) {
      return { bg: 'bg-green-50', border: 'border-green-200', text: 'text-green-700', emoji: '✅' };
    }
    if (lowerStatus.includes('ok') || lowerStatus.includes('okay')) {
      return { bg: 'bg-yellow-50', border: 'border-yellow-200', text: 'text-yellow-700', emoji: '⚡' };
    }
    return { bg: 'bg-red-50', border: 'border-red-200', text: 'text-red-700', emoji: '⚠️' };
  };

  const changeColor = (changeType: 'increase' | 'decrease' | 'neutral') => {
    switch (changeType) {
      case 'increase':
        return 'text-green-600 font-semibold';
      case 'decrease':
        return 'text-red-600 font-semibold';
      default:
        return 'text-gray-600';
    }
  };

  const efficiencyColors = getEfficiencyColor(data.costEfficiency.status);

  if (compact) {
    // Mobile-optimized compact view
    return (
      <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 p-4 rounded-lg shadow-sm">
        <h2 className="text-lg font-bold text-gray-900 mb-3">How you're doing</h2>
        
        <div className="space-y-3">
          {/* Traffic */}
          <div className="flex items-center justify-between bg-white p-3 rounded">
            <span className="text-sm font-medium text-gray-600">Traffic</span>
            <div className="text-right">
              <p className="text-lg font-bold text-gray-900">{data.traffic.value}</p>
              <div className={changeColor(data.traffic.changeType)}>
                <TrendArrow
                  direction={data.traffic.changeType === 'increase' ? 'up' : data.traffic.changeType === 'decrease' ? 'down' : 'neutral'}
                  percentage={parseInt(data.traffic.change)}
                  inline
                />
              </div>
            </div>
          </div>

          {/* Cost Efficiency */}
          <div className={`${efficiencyColors.bg} border ${efficiencyColors.border} p-3 rounded`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-600">Cost Efficiency</span>
              <span className="text-xl">{efficiencyColors.emoji}</span>
            </div>
            <p className={`text-sm font-semibold mt-1 ${efficiencyColors.text}`}>
              {data.costEfficiency.status}
            </p>
          </div>

          {/* ROI Forecast */}
          <div className="bg-white p-3 rounded">
            <span className="text-sm font-medium text-gray-600">ROI Forecast</span>
            <p className="text-lg font-bold text-gray-900 mt-1">{data.roiForecast.value}</p>
            <p className="text-xs text-gray-500">{data.roiForecast.period}</p>
          </div>
        </div>

        {/* Focus Today */}
        <div className="bg-blue-100 border border-blue-300 p-3 rounded mt-3">
          <p className="text-xs font-semibold text-blue-900">💡 Focus today:</p>
          <p className="text-sm text-blue-900 mt-1">{data.focusToday}</p>
        </div>
      </div>
    );
  }

  // Desktop version - Hero section
  return (
    <div className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-8 rounded-lg shadow-lg mb-6">
      <h2 className="text-2xl font-bold mb-6">📊 How your ads are doing</h2>
      
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {/* Traffic Card */}
        <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-lg p-6 border border-white border-opacity-20">
          <p className="text-blue-100 text-sm font-medium mb-1">Traffic</p>
          <p className="text-4xl font-bold text-white mb-2">{data.traffic.value}</p>
          <div className="flex items-center gap-2">
            <TrendArrow
              direction={data.traffic.changeType === 'increase' ? 'up' : data.traffic.changeType === 'decrease' ? 'down' : 'neutral'}
              percentage={parseInt(data.traffic.change)}
              inline
            />
            <span className="text-blue-100 text-sm">vs last period</span>
          </div>
        </div>

        {/* Cost Efficiency Card */}
        <div className={`${efficiencyColors.bg} rounded-lg p-6 border-2 ${efficiencyColors.border}`}>
          <p className="text-gray-600 text-sm font-medium mb-1">Cost Efficiency</p>
          <p className={`text-3xl font-bold ${efficiencyColors.text} mb-2`}>
            {efficiencyColors.emoji} {data.costEfficiency.status}
          </p>
          <p className="text-sm text-gray-700">{data.costEfficiency.details}</p>
        </div>

        {/* ROI Forecast Card */}
        <div className="bg-white bg-opacity-10 backdrop-blur-sm rounded-lg p-6 border border-white border-opacity-20">
          <p className="text-blue-100 text-sm font-medium mb-1">ROI Forecast</p>
          <p className="text-4xl font-bold text-white mb-2">{data.roiForecast.value}</p>
          <p className="text-blue-100 text-sm">{data.roiForecast.period}</p>
        </div>
      </div>

      {/* Focus Today Box */}
      <div className="bg-yellow-500 bg-opacity-20 border-2 border-yellow-400 rounded-lg p-4">
        <p className="text-yellow-100 text-sm font-semibold mb-1">💡 What you should focus on today</p>
        <p className="text-white font-medium leading-relaxed">{data.focusToday}</p>
      </div>
    </div>
  );
};
