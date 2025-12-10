import React from 'react';
import type { SimplifiedRecommendation } from '../../types/simplified-dashboard';

interface RecommendationsProps {
  data: SimplifiedRecommendation[];
}

export const Recommendations = ({ data }: RecommendationsProps) => {
  return (
    <div className="bg-white p-6 rounded-lg shadow">
      <h2 className="text-xl font-semibold text-gray-800 mb-4">Recommendations</h2>
      <div className="space-y-4">
        {data.map((rec) => (
          <div key={rec.id} className="border-l-4 border-blue-500 pl-4">
            <h3 className="font-semibold text-gray-900">{rec.title}</h3>
            <p className="text-sm text-gray-600">
              <span className="font-medium">Estimated Impact:</span> {rec.estimatedImpact}
            </p>
            <p className="text-sm text-gray-600">
              <span className="font-medium">Reason:</span> {rec.reason}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
