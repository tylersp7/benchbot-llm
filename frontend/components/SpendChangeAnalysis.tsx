import React from 'react';

interface SpendChangeReason {
  reason: string;
  likelihood: string;
  details?: string;
}

interface SpendChangeAnalysisProps {
  reasons: SpendChangeReason[];
}

export default function SpendChangeAnalysis({ reasons }: SpendChangeAnalysisProps) {
  if (!reasons || reasons.length === 0) return null;

  const getLikelihoodIcon = (likelihood: string): string => {
    switch (likelihood) {
      case 'confirmed':
        return '✅';
      case 'likely':
        return '🔵';
      case 'possible':
        return '⚪';
      default:
        return '❓';
    }
  };

  const getLikelihoodColor = (likelihood: string): string => {
    switch (likelihood) {
      case 'confirmed':
        return 'text-green-700 bg-green-50';
      case 'likely':
        return 'text-blue-700 bg-blue-50';
      case 'possible':
        return 'text-gray-700 bg-gray-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
        <span>💡</span>
        Why Spend Changed
      </h3>
      
      <div className="space-y-3">
        {reasons.map((reason, index) => (
          <div key={index} className="flex items-start gap-3">
            <span className="text-xl flex-shrink-0" aria-label={reason.likelihood}>
              {getLikelihoodIcon(reason.likelihood)}
            </span>
            
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-gray-900">
                  {reason.reason}
                </span>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${getLikelihoodColor(reason.likelihood)}`}>
                  {reason.likelihood}
                </span>
              </div>
              
              {reason.details && (
                <p className="text-sm text-gray-600 mt-1 italic">
                  {reason.details}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
      
      <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
        <h4 className="text-sm font-semibold text-gray-700 mb-2">Quick Actions:</h4>
        <ul className="text-sm text-gray-600 space-y-1">
          <li>• Check Google Ads and Facebook Ads Manager for paused campaigns</li>
          <li>• Verify billing status and payment methods</li>
          <li>• Review ad disapprovals and policy violations</li>
          <li>• Check budget utilization and pacing settings</li>
        </ul>
      </div>
    </div>
  );
}