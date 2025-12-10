"use client";

import React, { useState, useEffect, useCallback } from "react";

import { PerformanceSummary } from './simplified/PerformanceSummary';
import { ForecastBlock } from './simplified/ForecastBlock';
import { Recommendations } from './simplified/Recommendations';
import { TrendArrow } from './simplified/TrendArrow';
import { SimpleNarrative } from './simplified/SimpleNarrative';
import { PlatformComparisonGrid } from './simplified/PlatformComparisonCard';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from './simplified/WidgetGallery';
import { GlossaryTooltip } from './simplified/GlossaryTooltip';
import { ProgressiveDisclosure } from './ProgressiveDisclosure';
import { AskAnalyst } from '@/components/ai/AskAnalyst';

import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import type { DashboardConfig } from '../pages/api/dashboard/auto-generate';



export const SimplifiedDashboard = () => {
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [simplifiedData, setSimplifiedData] = useState<SimplifiedDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [addedWidgets, setAddedWidgets] = useState<string[]>([
    'ad_performance_overview',
    'simplified_forecast',
    'simplified_recommendations',
  ]);
  const [showWidgetGallery, setShowWidgetGallery] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const configResponse = await fetch("/api/dashboard/config");
      if (!configResponse.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const configResult = await configResponse.json();
      const fetchedConfig: DashboardConfig = configResult.config;
      setDashboardConfig(fetchedConfig);

      if (fetchedConfig?.mode === 'essentials') {
        const simplifiedDataResponse = await fetch('/api/dashboard/simplified-data');
        if (!simplifiedDataResponse.ok) {
          throw new Error('Failed to fetch simplified dashboard data');
        }
        const simplifiedDataResult = await simplifiedDataResponse.json();
        setSimplifiedData(simplifiedDataResult.data);
      }
    } catch (err: any) {
      setError(err.message);
      console.error('Dashboard fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleAddWidget = (widgetId: string) => {
    if (addedWidgets.includes(widgetId)) {
      setAddedWidgets(addedWidgets.filter(w => w !== widgetId));
    } else if (addedWidgets.length < 6) {
      setAddedWidgets([...addedWidgets, widgetId]);
    }
  };

  // Loading state with skeleton
  if (isLoading) {
    return (
      <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          <div className="animate-pulse space-y-6">
            <div className="h-10 bg-gray-200 rounded w-48"></div>
            <div className="h-64 bg-gray-200 rounded"></div>
            <div className="h-40 bg-gray-200 rounded"></div>
            <div className="h-40 bg-gray-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  // Error state with retry button
  if (error) {
    return (
      <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          <div className="bg-red-50 border border-red-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-red-900 mb-2">⚠️ Dashboard Error</h2>
            <p className="text-red-800 mb-4">{error}</p>
            <button
              onClick={fetchDashboardData}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Try Again
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!dashboardConfig || !simplifiedData) {
    return (
      <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-6">
            <h2 className="text-lg font-semibold text-blue-900 mb-2">ℹ️ Setup Required</h2>
            <p className="text-blue-800">
              No dashboard data available. Please complete the onboarding process to get started.
            </p>
          </div>
        </div>
      </div>
    );
  }



  return (

    <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">

      <div className="max-w-4xl mx-auto">

        <div className="mb-8">

          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your Dashboard</h1>

          <p className="text-sm sm:text-base text-gray-600 mt-1">

            Here’s a simple overview of your performance and what to do next.

          </p>

        </div>



        {/* Header with Add Widgets Button */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <button
            onClick={() => setShowWidgetGallery(!showWidgetGallery)}
            className="self-start px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
          >
            + Add More Insights ({addedWidgets.length}/6)
          </button>
        </div>

        <div className="space-y-6">

          {/* Performance Summary - Hero Section */}

          {addedWidgets.includes('ad_performance_overview') && simplifiedData.performanceSummary && (

            <PerformanceSummary data={simplifiedData.performanceSummary} />

          )}



          {/* Forecast Block */}

          {addedWidgets.includes('simplified_forecast') && simplifiedData.forecastBlock && (

            <ForecastBlock data={simplifiedData.forecastBlock} colorCoded={true} />

          )}



          {/* Platform Comparison */}

          {addedWidgets.includes('platform_comparison') && simplifiedData.platforms && (

            <PlatformComparisonGrid

              platforms={simplifiedData.platforms}

              compact={false}

            />

          )}



          {/* Recommendations */}

          {addedWidgets.includes('simplified_recommendations') && simplifiedData.recommendations && (

            <Recommendations

              data={simplifiedData.recommendations}

              layout="cards"

            />

          )}



          {/* Progressive Disclosure for Advanced Metrics */}

          {addedWidgets.includes('advanced_metrics') && (

            <ProgressiveDisclosure

              basicContent={

                <div className="bg-white p-6 rounded-lg shadow">

                  <h2 className="text-lg font-semibold text-gray-800 mb-4">📈 Key Metrics</h2>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">

                    {simplifiedData.keyMetrics?.map((metric, idx) => (

                      <div key={idx} className="bg-gray-50 p-4 rounded-lg">

                        <p className="text-xs sm:text-sm text-gray-600 font-medium">{metric.label}</p>

                        <p className="text-lg sm:text-2xl font-bold text-gray-900 mt-2">{metric.value}</p>

                        {metric.trend && (

                          <div className="mt-2">

                            <TrendArrow

                              direction={metric.trend}

                              percentage={metric.percentageChange}

                              inline

                            />

                          </div>

                        )}

                      </div>

                    ))}

                  </div>

                </div>

              }

              advancedContent={

                <div className="bg-white p-6 rounded-lg shadow">

                  <h2 className="text-lg font-semibold text-gray-800 mb-4">📊 Detailed Analysis</h2>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                    {simplifiedData.detailedMetrics?.map((metric, idx) => (

                      <div key={idx} className="border border-gray-200 p-4 rounded-lg">

                        <div className="flex items-center justify-between mb-2">

                          <p className="font-medium text-gray-900">{metric.label}</p>

                          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">

                            Advanced

                          </span>

                        </div>

                        <p className="text-lg sm:text-2xl font-bold text-gray-900">{metric.value}</p>

                        <p className="text-xs text-gray-600 mt-2">{metric.description}</p>

                      </div>

                    ))}

                  </div>

                </div>

              }

              toggleLabel="See detailed analysis"

              persistKey="essentials.showAdvancedMetrics"

            />

          )}



          {/* AI Assistant */}

          <div className="bg-white p-6 rounded-lg shadow">

            <h2 className="text-lg font-semibold text-gray-800 mb-4">💬 Questions?</h2>

            <p className="text-sm text-gray-600 mb-4">

              Ask me anything about your performance or what the numbers mean.

            </p>

            <AskAnalyst mode="simple" />

          </div>



          {/* Widget Gallery Modal */}

          {showWidgetGallery && (

            <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">

              <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-96 overflow-y-auto">

                <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">

                  <h3 className="text-base sm:text-lg font-semibold text-gray-900">Add More Insights</h3>

                  <button

                    onClick={() => setShowWidgetGallery(false)}

                    className="text-gray-500 hover:text-gray-700 text-2xl leading-none"

                  >

                    ×

                  </button>

                </div>

                <div className="p-4">

                  <WidgetGallery

                    availableWidgets={DEFAULT_ESSENTIALS_WIDGETS}

                    addedWidgets={addedWidgets}

                    onAddWidget={handleAddWidget}

                    maxWidgets={6}

                    variant="inline"

                  />

                </div>

              </div>

            </div>

          )}

        </div>

      </div>

    </div>

  );

};
