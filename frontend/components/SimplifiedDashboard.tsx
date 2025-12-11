"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";

import { PerformanceSummary } from './simplified/PerformanceSummary';
import { ForecastBlock } from './simplified/ForecastBlock';
import { Recommendations } from './simplified/Recommendations';
import { TrendArrow } from './simplified/TrendArrow';
import { SimpleNarrative } from './simplified/SimpleNarrative';
import { GlossaryTooltip } from './simplified/GlossaryTooltip';
import { ProgressiveDisclosure } from './ProgressiveDisclosure';
import { AskAnalyst } from '@/components/ai/AskAnalyst';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from './simplified/WidgetGallery';

import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import type { DashboardConfig } from '../pages/api/dashboard/auto-generate';



export const SimplifiedDashboard = () => {
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [simplifiedData, setSimplifiedData] = useState<SimplifiedDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const STORAGE_KEY = "benchbot.simplified.widgets";
  const DEFAULT_WIDGETS = [
    'ad_performance_overview',
    'simplified_forecast',
    'simplified_recommendations',
  ];
  const [addedWidgets, setAddedWidgets] = useState<string[]>(DEFAULT_WIDGETS);
  const [showWidgetGallery, setShowWidgetGallery] = useState(false);

  // hydrate widget selection from localStorage
  useEffect(() => {
    try {
      const stored = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every(w => typeof w === "string")) {
          setAddedWidgets(parsed.slice(0, 6));
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // persist widget selection
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(addedWidgets));
      }
    } catch {
      // ignore storage errors
    }
  }, [addedWidgets]);

  const toggleWidget = (widgetId: string) => {
    setAddedWidgets(prev => {
      if (prev.includes(widgetId)) {
        return prev.filter(w => w !== widgetId);
      }
      if (prev.length >= 6) return prev;
      return [...prev, widgetId];
    });
  };

  const availableWidgets = useMemo(
    () => DEFAULT_ESSENTIALS_WIDGETS.filter(w => w.variant === "inline"),
    []
  );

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

  const glossary = {
    traffic: {
      term: "Traffic",
      simpleDefinition: "How many people are visiting or seeing your ads/content.",
      technicalDefinition: "Total reach/impressions depending on channel; here derived from impressions and clicks.",
    },
    roi: {
      term: "ROI",
      simpleDefinition: "Return on what you spend.",
      technicalDefinition: "Forecasted return relative to spend over the period.",
    },
    costEfficiency: {
      term: "Cost efficiency",
      simpleDefinition: "How efficiently your budget is turning into results.",
      technicalDefinition: "Blended view of spend per outcome across channels.",
    },
  } as const;

  const WidgetFallback = ({ title, message }: { title: string; message: string }) => (
    <div className="bg-white rounded-lg shadow p-6">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      <p className="text-sm text-gray-600 mt-2">{message}</p>
    </div>
  );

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



        <div className="space-y-6">

          <div className="flex justify-end">
            <button
              onClick={() => setShowWidgetGallery(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm"
            >
              Customize ({addedWidgets.length}/6)
            </button>
          </div>

          {/* Performance Summary - Hero Section */}

          {addedWidgets.includes('ad_performance_overview') && (
            simplifiedData.performanceSummary ? (
            <div className="bg-white rounded-lg shadow p-6 space-y-4">
              <div className="flex flex-col gap-2">
                <h2 className="text-lg font-semibold text-gray-900">Performance at a glance</h2>
                <SimpleNarrative
                  icon="🧭"
                  tone="neutral"
                  text={simplifiedData.performanceSummary.focusToday}
                  detail="Plain-language guidance based on your last 30 days."
                  variant="card"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-gray-700 flex items-center gap-2">
                      Traffic
                      <GlossaryTooltip term="Traffic" definition={glossary.traffic} />
                    </div>
                    <TrendArrow
                      value={parseFloat(simplifiedData.performanceSummary.traffic.change)}
                      direction={
                        simplifiedData.performanceSummary.traffic.changeType === 'increase'
                          ? 'up'
                          : simplifiedData.performanceSummary.traffic.changeType === 'decrease'
                            ? 'down'
                            : 'neutral'
                      }
                    />
                  </div>
                  <p className="text-2xl font-bold text-gray-900 mt-2">
                    {simplifiedData.performanceSummary.traffic.value}
                  </p>
                  <p className="text-xs text-gray-600 mt-1">
                    Change: {simplifiedData.performanceSummary.traffic.change}
                  </p>
                </div>

                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-gray-700 flex items-center gap-2">
                      ROI forecast
                      <GlossaryTooltip term="ROI" definition={glossary.roi} />
                    </div>
                    <TrendArrow direction="neutral" />
                  </div>
                  <p className="text-2xl font-bold text-gray-900 mt-2">
                    {simplifiedData.performanceSummary.roiForecast.value}
                  </p>
                  <p className="text-xs text-gray-600 mt-1">
                    Period: {simplifiedData.performanceSummary.roiForecast.period}
                  </p>
                </div>

                <div className="border border-gray-200 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium text-gray-700 flex items-center gap-2">
                      Cost efficiency
                      <GlossaryTooltip term="Cost efficiency" definition={glossary.costEfficiency} />
                    </div>
                  </div>
                  <p className="text-lg font-semibold text-gray-900 mt-2">
                    {simplifiedData.performanceSummary.costEfficiency.status}
                  </p>
                  <p className="text-sm text-gray-600 mt-1">
                    {simplifiedData.performanceSummary.costEfficiency.details}
                  </p>
                </div>
              </div>
            </div>
            ) : (
              <WidgetFallback
                title="Performance at a glance"
                message="We’re still gathering enough data to summarize your performance. Check back soon."
              />
            )
          )}



          {/* Forecast Block */}

          {addedWidgets.includes('simplified_forecast') && (
            simplifiedData.forecastBlock ? (
            <div className="bg-white rounded-lg shadow p-6 space-y-4">
              <h2 className="text-lg font-semibold text-gray-900">Forecast</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[["7-day outlook", simplifiedData.forecastBlock.sevenDay], ["30-day outlook", simplifiedData.forecastBlock.thirtyDay]].map(
                  ([label, block], idx) => (
                    <div key={idx} className="border border-gray-200 rounded-lg p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-medium text-gray-700">{label}</p>
                        <TrendArrow
                          direction={block.trend}
                          label={block.metric}
                          percentage={undefined}
                          inline
                        />
                      </div>
                      <p className="text-2xl font-bold text-gray-900">{block.projection}</p>
                      <p className="text-sm text-gray-600">{simplifiedData.forecastBlock.explanation}</p>
                    </div>
                  )
                )}
              </div>
            </div>
            ) : (
              <WidgetFallback
                title="Forecast"
                message="Once we see a bit more history we’ll generate a short-term outlook."
              />
            )
          )}



          {/* Platform Comparison */}

          {/* Recommendations */}

          {addedWidgets.includes('simplified_recommendations') && (
            simplifiedData.recommendations ? (
              <Recommendations
                data={simplifiedData.recommendations}
                layout="cards"
              />
            ) : (
              <WidgetFallback
                title="Recommendations"
                message="We don’t have tailored actions yet. Connect a data source to unlock recommendations."
              />
            )
          )}



          {/* Progressive Disclosure for Advanced Metrics */}

          {addedWidgets.includes('advanced_metrics') && (
            simplifiedData.keyMetrics && simplifiedData.detailedMetrics ? (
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
            ) : (
              <WidgetFallback
                title="Advanced metrics"
                message="Advanced metrics will appear after you’ve connected more channels."
              />
            )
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
              <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[80vh] overflow-y-auto">
                <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
                  <h3 className="text-base sm:text-lg font-semibold text-gray-900">Add or remove insights</h3>
                  <button
                    onClick={() => setShowWidgetGallery(false)}
                    className="text-gray-500 hover:text-gray-700 text-2xl leading-none"
                  >
                    ×
                  </button>
                </div>
                <div className="p-4">
                  <WidgetGallery
                    availableWidgets={availableWidgets}
                    addedWidgets={addedWidgets}
                    onAddWidget={toggleWidget}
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
