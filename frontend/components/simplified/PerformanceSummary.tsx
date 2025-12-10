import React from 'react';
import type { SimplifiedPerformanceSummary } from '../../types/simplified-dashboard';

interface PerformanceSummaryProps {
  data: SimplifiedPerformanceSummary;
}

export const PerformanceSummary = ({ data }: PerformanceSummaryProps) => {
  const getChangeColor = (changeType: 'increase' | 'decrease' | 'neutral') => {
    switch (changeType) {
      case 'increase':
        return 'text-green-600';
      case 'decrease':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Performance Summary</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-4">
        <div>
          <h3 className="text-sm font-medium text-gray-500">Traffic</h3>
          <p className="text-2xl font-semibold text-gray-900">{data.traffic.value}</p>
          <p className={`text-sm ${getChangeColor(data.traffic.changeType)}`}>
            {data.traffic.change} vs last period
          </p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">Cost Efficiency</h3>
          <p className="text-2xl font-semibold text-gray-900">{data.costEfficiency.status}</p>
          <p className="text-sm text-gray-600">{data.costEfficiency.details}</p>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">ROI Forecast</h3>
          <p className="text-2xl font-semibold text-gray-900">{data.roiForecast.value}</p>
          <p className="text-sm text-gray-600">{data.roiForecast.period}</p>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-medium text-gray-500">Focus Today</h3>
        <p className="text-sm text-gray-800 mt-1">{data.focusToday}</p>
      </div>
    </div>
  );
};
