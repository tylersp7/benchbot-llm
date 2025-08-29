/**
 * ForecastingInsights Component - Displays forecasting data and strategic recommendations
 * 
 * REASONING:
 * Provides comprehensive visualization of forecasting results including trend projections,
 * industry benchmarks, and strategic insights. Transforms forecasting data into actionable
 * business intelligence for marketing decision makers.
 * 
 * DESIGN DECISIONS:
 * - Tabbed interface for organized information display
 * - Color-coded performance indicators for quick assessment
 * - Interactive charts for trend visualization
 * - Strategic recommendations with time-based action plans
 */

import React, { useState } from 'react';
import { ForecastingResult, TrendProjection, IndustryBenchmark, ForecastInsight } from '../lib/forecasting';

interface ForecastingInsightsProps {
  forecastingData: ForecastingResult;
  className?: string;
}

export const ForecastingInsights: React.FC<ForecastingInsightsProps> = ({ 
  forecastingData, 
  className = '' 
}) => {
  const [activeTab, setActiveTab] = useState<'trends' | 'benchmarks' | 'insights' | 'opportunities'>('trends');

  const getConfidenceColor = (confidence: number): string => {
    if (confidence >= 0.8) return 'text-green-600 bg-green-50 border-green-200';
    if (confidence >= 0.6) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  const getConfidenceLabel = (confidence: number): string => {
    if (confidence >= 0.8) return 'High';
    if (confidence >= 0.6) return 'Medium';
    return 'Low';
  };

  const getTrendIcon = (direction: string): string => {
    switch (direction) {
      case 'increasing': return '📈';
      case 'decreasing': return '📉';
      default: return '➡️';
    }
  };

  const getPerformanceColor = (assessment: string): string => {
    switch (assessment) {
      case 'excellent': return 'text-green-600 bg-green-50 border-green-200';
      case 'good': return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'average': return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default: return 'text-red-600 bg-red-50 border-red-200';
    }
  };

  const getInsightIcon = (type: string): string => {
    switch (type) {
      case 'opportunity': return '🚀';
      case 'warning': return '⚠️';
      default: return '📊';
    }
  };

  const renderTrendProjections = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">Trend Projections</h3>
        <div className={`px-3 py-1 rounded-full text-sm font-medium border ${
          forecastingData.overall_trend === 'positive' 
            ? 'text-green-600 bg-green-50 border-green-200'
            : forecastingData.overall_trend === 'negative'
            ? 'text-red-600 bg-red-50 border-red-200'
            : 'text-gray-600 bg-gray-50 border-gray-200'
        }`}>
          Overall Trend: {forecastingData.overall_trend}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {forecastingData.trend_projections.map((projection, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-medium text-gray-900">{projection.metric_name}</h4>
              <span className="text-2xl">{getTrendIcon(projection.trend_direction)}</span>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Period:</span>
                <span className="font-medium">{projection.period.replace('_', '-')}</span>
              </div>
              
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Growth Rate:</span>
                <span className={`font-medium ${
                  projection.growth_rate > 0 ? 'text-green-600' : 
                  projection.growth_rate < 0 ? 'text-red-600' : 'text-gray-600'
                }`}>
                  {projection.growth_rate > 0 ? '+' : ''}{projection.growth_rate.toFixed(1)}%
                </span>
              </div>
              
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Confidence:</span>
                <span className={`px-2 py-1 rounded text-xs font-medium border ${getConfidenceColor(projection.confidence)}`}>
                  {getConfidenceLabel(projection.confidence)}
                </span>
              </div>
              
              <div className="text-sm text-gray-500">
                <span>Method: {projection.method.replace('_', ' ')}</span>
              </div>

              {projection.projected_values.length > 0 && (
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <div className="text-xs text-gray-500 mb-1">Projected Values:</div>
                  <div className="flex space-x-2">
                    {projection.projected_values.slice(0, 3).map((value, i) => (
                      <span key={i} className="text-sm font-medium text-gray-700">
                        {typeof value === 'number' ? value.toFixed(2) : value}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderBenchmarks = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Industry Benchmarks</h3>
      
      <div className="space-y-4">
        {forecastingData.industry_benchmarks.map((benchmark, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-medium text-gray-900">{benchmark.metric_name}</h4>
              <span className={`px-3 py-1 rounded-full text-sm font-medium border ${getPerformanceColor(benchmark.performance_assessment)}`}>
                {benchmark.performance_assessment.replace('_', ' ')}
              </span>
            </div>
            
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Your Value:</span>
                  <span className="font-medium">{benchmark.current_value.toFixed(3)}</span>
                </div>
                
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Percentile:</span>
                  <span className="font-medium">{benchmark.percentile.toFixed(0)}th</span>
                </div>
                
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Industry:</span>
                  <span className="font-medium capitalize">{benchmark.industry.replace('_', ' ')}</span>
                </div>
              </div>
              
              <div className="space-y-1">
                <div className="text-xs text-gray-500 mb-2">Industry Benchmarks:</div>
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">25th %:</span>
                    <span>{benchmark.benchmark_data.p25.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">50th %:</span>
                    <span>{benchmark.benchmark_data.p50.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">75th %:</span>
                    <span>{benchmark.benchmark_data.p75.toFixed(3)}</span>
                  </div>
                  <div className="flex justify-between text-xs">
                    <span className="text-gray-500">90th %:</span>
                    <span>{benchmark.benchmark_data.p90.toFixed(3)}</span>
                  </div>
                </div>
              </div>
            </div>
            
            {benchmark.recommendations.length > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <h5 className="text-sm font-medium text-gray-900 mb-2">Recommendations:</h5>
                <ul className="space-y-1">
                  {benchmark.recommendations.map((rec, i) => (
                    <li key={i} className="text-sm text-gray-600 flex items-start">
                      <span className="text-blue-500 mr-2">•</span>
                      {rec}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderInsights = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Strategic Insights</h3>
      
      <div className="space-y-4">
        {forecastingData.forecast_insights.map((insight, index) => (
          <div key={index} className="bg-white border border-gray-200 rounded-lg p-4">
            <div className="flex items-start space-x-3">
              <span className="text-2xl mt-1">{getInsightIcon(insight.type)}</span>
              <div className="flex-1">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-medium text-gray-900">{insight.title}</h4>
                  <div className="flex items-center space-x-2">
                    <span className={`px-2 py-1 rounded text-xs font-medium border ${getConfidenceColor(insight.confidence)}`}>
                      {getConfidenceLabel(insight.confidence)}
                    </span>
                    <span className="px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                      {insight.time_horizon.replace('_', ' ')}
                    </span>
                  </div>
                </div>
                
                <p className="text-sm text-gray-600 mb-3">{insight.description}</p>
                
                {insight.metrics_involved.length > 0 && (
                  <div className="mb-3">
                    <span className="text-xs text-gray-500">Metrics: </span>
                    <span className="text-xs text-gray-700">{insight.metrics_involved.join(', ')}</span>
                  </div>
                )}
                
                {insight.recommended_actions.length > 0 && (
                  <div>
                    <h5 className="text-sm font-medium text-gray-900 mb-2">Recommended Actions:</h5>
                    <ul className="space-y-1">
                      {insight.recommended_actions.map((action, i) => (
                        <li key={i} className="text-sm text-gray-600 flex items-start">
                          <span className="text-blue-500 mr-2">•</span>
                          {action}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderOpportunities = () => (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold text-gray-900 mb-4">Growth Opportunities & Risk Alerts</h3>
      
      {forecastingData.growth_opportunities.length > 0 && (
        <div className="mb-6">
          <h4 className="text-md font-medium text-green-700 mb-3 flex items-center">
            <span className="mr-2">🚀</span>
            Growth Opportunities
          </h4>
          <div className="space-y-2">
            {forecastingData.growth_opportunities.map((opportunity, index) => (
              <div key={index} className="bg-green-50 border border-green-200 rounded-lg p-3">
                <p className="text-sm text-green-800">{opportunity}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {forecastingData.danger_zones.length > 0 && (
        <div>
          <h4 className="text-md font-medium text-red-700 mb-3 flex items-center">
            <span className="mr-2">⚠️</span>
            Risk Alerts
          </h4>
          <div className="space-y-2">
            {forecastingData.danger_zones.map((danger, index) => (
              <div key={index} className="bg-red-50 border border-red-200 rounded-lg p-3">
                <p className="text-sm text-red-800">{danger}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {forecastingData.growth_opportunities.length === 0 && forecastingData.danger_zones.length === 0 && (
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center">
          <div className="text-gray-500 mb-2">📊</div>
          <p className="text-sm text-gray-600">No significant opportunities or risks detected at this time.</p>
        </div>
      )}
    </div>
  );

  return (
    <div className={`bg-gray-50 rounded-lg p-6 ${className}`}>
      <div className="mb-6">
        <h2 className="text-xl font-bold text-gray-900 mb-2 flex items-center">
          <span className="mr-2">🔮</span>
          Forecasting Insights
        </h2>
        <p className="text-gray-600 text-sm">
          Strategic analysis and predictions based on your marketing data trends and industry benchmarks.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('trends')}
            className={`py-2 px-1 border-b-2 font-medium text-sm whitespace-nowrap flex items-center ${
              activeTab === 'trends'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Trend Projections
            {forecastingData.trend_projections.length > 0 && (
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2 rounded-full text-xs">
                {forecastingData.trend_projections.length}
              </span>
            )}
          </button>
          
          <button
            onClick={() => setActiveTab('benchmarks')}
            className={`py-2 px-1 border-b-2 font-medium text-sm whitespace-nowrap flex items-center ${
              activeTab === 'benchmarks'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Benchmarks
            {forecastingData.industry_benchmarks.length > 0 && (
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2 rounded-full text-xs">
                {forecastingData.industry_benchmarks.length}
              </span>
            )}
          </button>
          
          <button
            onClick={() => setActiveTab('insights')}
            className={`py-2 px-1 border-b-2 font-medium text-sm whitespace-nowrap flex items-center ${
              activeTab === 'insights'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Strategic Insights
            {forecastingData.forecast_insights.length > 0 && (
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2 rounded-full text-xs">
                {forecastingData.forecast_insights.length}
              </span>
            )}
          </button>
          
          <button
            onClick={() => setActiveTab('opportunities')}
            className={`py-2 px-1 border-b-2 font-medium text-sm whitespace-nowrap flex items-center ${
              activeTab === 'opportunities'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Opportunities
            {(forecastingData.growth_opportunities.length + forecastingData.danger_zones.length) > 0 && (
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2 rounded-full text-xs">
                {forecastingData.growth_opportunities.length + forecastingData.danger_zones.length}
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      <div className="min-h-96">
        {activeTab === 'trends' && renderTrendProjections()}
        {activeTab === 'benchmarks' && renderBenchmarks()}
        {activeTab === 'insights' && renderInsights()}
        {activeTab === 'opportunities' && renderOpportunities()}
      </div>
    </div>
  );
};