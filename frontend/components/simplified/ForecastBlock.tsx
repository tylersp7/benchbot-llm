import React from 'react';
import type { SimplifiedForecastBlock } from '../../types/simplified-dashboard';

interface ForecastBlockProps {
  data: SimplifiedForecastBlock;
}

export const ForecastBlock = ({ data }: ForecastBlockProps) => {
  const getTrendIcon = (trend: 'up' | 'down' | 'neutral') => {
    switch (trend) {
      case 'up':
        return <span className="text-green-600">▲</span>;
      case 'down':
        return <span className="text-red-600">▼</span>;
      default:
        return <span className="text-gray-600">─</span>;
    }
  };

  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Forecast</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mb-4">
        <div>
          <h3 className="text-sm font-medium text-gray-500">Next 7 Days</h3>
          <div className="flex items-center mt-1">
            <p className="text-2xl font-semibold text-gray-900">{data.sevenDay.projection}</p>
            <div className="ml-2 flex items-center">
              {getTrendIcon(data.sevenDay.trend)}
              <span className="ml-1 text-sm text-gray-600">{data.sevenDay.metric}</span>
            </div>
          </div>
        </div>
        <div>
          <h3 className="text-sm font-medium text-gray-500">Next 30 Days</h3>
          <div className="flex items-center mt-1">
            <p className="text-2xl font-semibold text-gray-900">{data.thirtyDay.projection}</p>
            <div className="ml-2 flex items-center">
              {getTrendIcon(data.thirtyDay.trend)}
              <span className="ml-1 text-sm text-gray-600">{data.thirtyDay.metric}</span>
            </div>
          </div>
        </div>
      </div>
      <div>
        <h3 className="text-sm font-medium text-gray-500">Explanation</h3>
        <p className="text-sm text-gray-800 mt-1">{data.explanation}</p>
      </div>
    </div>
  );
};
