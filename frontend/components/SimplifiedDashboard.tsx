"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";

import { PerformanceSummary } from './simplified/PerformanceSummary';
import { ForecastBlock } from './simplified/ForecastBlock';
import { Recommendations } from './simplified/Recommendations';
import { TrendArrow } from './simplified/TrendArrow';
import { SimpleNarrative } from './simplified/SimpleNarrative';
import { GlossaryTooltip } from './simplified/GlossaryTooltip';
import { ProgressiveDisclosure } from './ProgressiveDisclosure';
import { AskAnalyst } from '@/components/ai/AskAnalyst';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from './simplified/WidgetGallery';
import { InAppSurvey } from './simplified/InAppSurvey';
import { TurboRecommendation } from './simplified/TurboRecommendation';
import { WeeklyTipsBanner } from './simplified/WeeklyTipsBanner';
import { PlatformRecommendationCard } from './simplified/PlatformRecommendationCard';
import { GoalProgressCard } from './simplified/GoalProgressCard';
import { SmartAlertsCard } from './simplified/SmartAlertsCard';
import { CohortBenchmarkCard } from './simplified/CohortBenchmarkCard';
import { track } from '../lib/analytics';

import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import type { DashboardConfig } from '../pages/api/dashboard/auto-generate';

type WidgetState = { loading: boolean; error?: string | null };



export const SimplifiedDashboard = () => {
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [simplifiedData, setSimplifiedData] = useState<SimplifiedDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [llmStrategy, setLlmStrategy] = useState<{
    uiTone?: 'plain' | 'balanced' | 'analyst';
    nextSteps?: string[];
    recommendedDataSources?: string[];
  } | null>(null);
  const STORAGE_KEY = "benchbot.simplified.widgets";
  const ORDER_STORAGE_KEY = "benchbot.simplified.layout";
  const DEFAULT_WIDGETS = [
    'ad_performance_overview',
    'simplified_forecast',
    'simplified_recommendations',
  ];
  const [addedWidgets, setAddedWidgets] = useState<string[]>(DEFAULT_WIDGETS);
  const [layoutOrder, setLayoutOrder] = useState<string[]>(DEFAULT_WIDGETS);
  const [showWidgetGallery, setShowWidgetGallery] = useState(false);
  const [showWidgetDrawer, setShowWidgetDrawer] = useState(false);
  const [widgetStatus, setWidgetStatus] = useState<Record<string, WidgetState>>({});
  const [isSyncing, setIsSyncing] = useState(false);
  const persistTimer = useRef<NodeJS.Timeout | null>(null);

  const widgetData = useMemo(() => {
    return {
      ad_performance_overview: simplifiedData?.performanceSummary,
      simplified_forecast: simplifiedData?.forecastBlock,
      simplified_recommendations: simplifiedData?.recommendations,
      advanced_metrics: simplifiedData?.detailedMetrics
        ? {
            keyMetrics: simplifiedData.keyMetrics,
            detailedMetrics: simplifiedData.detailedMetrics,
          }
        : null,
    };
  }, [simplifiedData]);

  const fetchWidgetData = useCallback(
    async (widgetId: string) => {
      setWidgetStatus(prev => ({ ...prev, [widgetId]: { loading: true, error: null } }));
      try {
        const response = await fetch("/api/dashboard/simplified-data");
        if (!response.ok) throw new Error("Failed to refresh widget");
        const json = await response.json();
        setSimplifiedData(json.data);
        setWidgetStatus(prev => ({ ...prev, [widgetId]: { loading: false, error: null } }));
      } catch (err: any) {
        setWidgetStatus(prev => ({ ...prev, [widgetId]: { loading: false, error: err?.message ?? "Failed to refresh widget" } }));
      }
    },
    []
  );

  // hydrate widget selection from localStorage
  useEffect(() => {
    try {
      const stored = typeof window !== "undefined" ? window.localStorage.getItem(STORAGE_KEY) : null;
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every(w => typeof w === "string")) {
          setAddedWidgets(parsed.slice(0, 6));
          setLayoutOrder(parsed.slice(0, 6));
        }
      }

      const storedOrder = typeof window !== "undefined" ? window.localStorage.getItem(ORDER_STORAGE_KEY) : null;
      if (storedOrder) {
        const parsedOrder = JSON.parse(storedOrder);
        if (Array.isArray(parsedOrder) && parsedOrder.every(w => typeof w === "string")) {
          setLayoutOrder(parsedOrder.slice(0, 6));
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
        window.localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(layoutOrder));
      }
    } catch {
      // ignore storage errors
    }
  }, [addedWidgets, layoutOrder]);

  useEffect(() => {
    // ensure widget state objects exist
    setWidgetStatus(prev => {
      const next: Record<string, WidgetState> = { ...prev };
      addedWidgets.forEach(id => {
        if (!next[id]) next[id] = { loading: isLoading, error: null };
      });
      return next;
    });
  }, [addedWidgets, isLoading]);

  const toggleWidget = (widgetId: string) => {
    setAddedWidgets(prev => {
      if (prev.includes(widgetId)) {
        const next = prev.filter(w => w !== widgetId);
        setLayoutOrder(order => order.filter(id => id !== widgetId));
        return next;
      }
      if (prev.length >= 6) return prev;
      setLayoutOrder(order => [...order.filter(id => id !== widgetId), widgetId]);
      return [...prev, widgetId];
    });
  };

  const moveWidget = (widgetId: string, direction: 'up' | 'down') => {
    setLayoutOrder(prev => {
      const idx = prev.indexOf(widgetId);
      if (idx === -1) return prev;
      const swapWith = direction === 'up' ? idx - 1 : idx + 1;
      if (swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  };

  const availableWidgets = useMemo(
    () => DEFAULT_ESSENTIALS_WIDGETS.filter(w => w.variant === "inline"),
    []
  );

  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setWidgetStatus(prev => {
      const next = { ...prev };
      layoutOrder.forEach(id => {
        next[id] = { loading: true, error: null };
      });
      return next;
    });
    try {
      const configResponse = await fetch("/api/dashboard/config");
      if (!configResponse.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const configResult = await configResponse.json();
      const fetchedConfig: DashboardConfig = configResult.config;
      setDashboardConfig(fetchedConfig);
      const cfg: any = fetchedConfig?.config ?? fetchedConfig;
      if (cfg?.selection && Array.isArray(cfg.selection)) {
        setAddedWidgets(cfg.selection.slice(0, 6));
      }
      if (cfg?.order && Array.isArray(cfg.order)) {
        setLayoutOrder(cfg.order.slice(0, 6));
      }
      // Extract LLM strategy if available
      if (cfg?.llmStrategy) {
        setLlmStrategy({
          uiTone: cfg.llmStrategy.uiTone,
          nextSteps: cfg.llmStrategy.nextSteps,
          recommendedDataSources: cfg.llmStrategy.recommendedDataSources,
        });
      }

      if (fetchedConfig?.mode === 'essentials') {
        const simplifiedDataResponse = await fetch('/api/dashboard/simplified-data');
        if (!simplifiedDataResponse.ok) {
          throw new Error('Failed to fetch simplified dashboard data');
        }
        const simplifiedDataResult = await simplifiedDataResponse.json();
        setSimplifiedData(simplifiedDataResult.data);
      }
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = { loading: false, error: null };
        });
        return next;
      });
    } catch (err: any) {
      setError(err.message);
      console.error('Dashboard fetch error:', err);
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = { loading: false, error: err?.message ?? "Error loading widget" };
        });
        return next;
      });
    } finally {
      setIsLoading(false);
    }
  }, [layoutOrder]);

  useEffect(() => {
    if (!simplifiedData) return;
    setWidgetStatus(prev => {
      const next = { ...prev };
      const assign = (id: string, ok: boolean) => {
        next[id] = { loading: false, error: ok ? null : "Data unavailable" };
      };
      assign('ad_performance_overview', Boolean(simplifiedData.performanceSummary));
      assign('simplified_forecast', Boolean(simplifiedData.forecastBlock));
      assign('simplified_recommendations', Boolean(simplifiedData.recommendations));
      assign('advanced_metrics', Boolean(simplifiedData.keyMetrics && simplifiedData.detailedMetrics));
      return next;
    });
  }, [simplifiedData]);

  const persistConfig = useCallback(async () => {
    setIsSyncing(true);
    const layoutPositions = layoutOrder.map((id, idx) => ({
      id,
      row: Math.floor(idx / 2),
      col: idx % 2,
      width: 400,
      height: 280,
    }));
    try {
      await fetch("/api/dashboard/config/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: {
            mode: "essentials",
            widgets: layoutOrder.map(id => ({ id, name: id })),
            layout: "stack",
            selection: addedWidgets,
            order: layoutOrder,
            positions: layoutPositions,
          },
          theme: "default",
          layout: "stack",
          widgets: layoutPositions.map(pos => ({
            id: pos.id,
            row: pos.row,
            col: pos.col,
            width: pos.width,
            height: pos.height,
          })),
        }),
      });
    } catch (err) {
      console.error("Failed to persist simplified layout", err);
    } finally {
      setIsSyncing(false);
    }
  }, [layoutOrder]);

  useEffect(() => {
    if (!simplifiedData) return;
    if (persistTimer.current) {
      clearTimeout(persistTimer.current);
    }
    persistTimer.current = setTimeout(() => {
      void persistConfig();
    }, 600);
    return () => {
      if (persistTimer.current) clearTimeout(persistTimer.current);
    };
  }, [persistConfig, simplifiedData, addedWidgets, layoutOrder]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // Track simplified dashboard view for analytics
  useEffect(() => {
    if (simplifiedData) {
      track("simplified_dashboard_viewed", {
        hasForecasts: Boolean(simplifiedData.forecastBlock?.isReady),
        recommendationsCount: simplifiedData.recommendations?.length ?? 0,
        widgetCount: addedWidgets.length,
      });
    }
  }, [simplifiedData, addedWidgets.length]);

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

  const WidgetFallback = ({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) => (
    <div className="bg-white rounded-lg shadow p-6">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      <p className="text-sm text-gray-600 mt-2">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 text-sm text-blue-600 hover:text-blue-800 font-medium"
        >
          Retry
        </button>
      )}
    </div>
  );

  const widgetTitles: Record<string, string> = {
    ad_performance_overview: "Performance at a glance",
    simplified_forecast: "Forecast",
    simplified_recommendations: "Recommendations",
    advanced_metrics: "Advanced metrics",
  };

  const renderWidget = (widgetId: string) => {
    const state = widgetStatus[widgetId] ?? { loading: isLoading, error: null };
    const skeleton = (
      <div className="bg-white rounded-lg shadow p-6 animate-pulse h-48">
        <div className="h-4 w-32 bg-gray-200 rounded mb-4"></div>
        <div className="h-6 w-24 bg-gray-200 rounded mb-2"></div>
        <div className="h-6 w-20 bg-gray-200 rounded"></div>
      </div>
    );

    const chrome = (body: React.ReactNode) => (
      <div className="bg-white rounded-lg shadow p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{widgetTitles[widgetId] ?? "Insight"}</h2>
            {state.error && <p className="text-xs text-red-600 mt-1">{state.error}</p>}
          </div>
          <div className="flex items-center gap-3">
            {state.loading && <span className="text-xs text-gray-500">Loading…</span>}
            <button
              onClick={() => fetchWidgetData(widgetId)}
              className="text-xs px-3 py-1 bg-gray-100 text-gray-700 rounded border border-gray-200 hover:bg-gray-200"
              disabled={state.loading}
              aria-label={`Refresh ${widgetTitles[widgetId] ?? 'widget'}`}
            >
              ↻ Refresh
            </button>
          </div>
        </div>
        {body}
      </div>
    );

    if (state.loading || !simplifiedData) return skeleton;
    if (state.error) {
      return (
        <WidgetFallback
          title="Widget unavailable"
          message={state.error}
          onRetry={() => fetchWidgetData(widgetId)}
        />
      );
    }

    if (widgetId === 'ad_performance_overview') {
      return simplifiedData.performanceSummary ? (
        chrome(
          <>
            <div className="flex flex-col gap-2">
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
          </>
        )
      ) : (
        <WidgetFallback
          title="Performance at a glance"
          message="We’re still gathering enough data to summarize your performance. Check back soon."
        />
      );
    }

    if (widgetId === 'simplified_forecast') {
      return simplifiedData.forecastBlock ? (
        chrome(
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {([
              ["7-day outlook", simplifiedData.forecastBlock.sevenDay],
              ["30-day outlook", simplifiedData.forecastBlock.thirtyDay],
            ] as const).map(([label, block], idx) => (
              <div key={idx} className="border border-gray-200 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700">{label}</p>
                  <TrendArrow direction={block.trend} label={block.metric} inline />
                </div>
                <p className="text-2xl font-bold text-gray-900">{block.projection}</p>
                <p className="text-sm text-gray-600">{simplifiedData.forecastBlock.explanation}</p>
              </div>
            ))}
          </div>
        )
      ) : (
        <WidgetFallback
          title="Forecast"
          message="Once we see a bit more history we’ll generate a short-term outlook."
        />
      );
    }

    if (widgetId === 'simplified_recommendations') {
      return simplifiedData.recommendations ? (
        chrome(
          <Recommendations data={simplifiedData.recommendations} layout="cards" />
        )
      ) : (
        <WidgetFallback
          title="Recommendations"
          message="We don’t have tailored actions yet. Connect a data source to unlock recommendations."
        />
      );
    }

    if (widgetId === 'advanced_metrics') {
      return simplifiedData.keyMetrics && simplifiedData.detailedMetrics ? (
        chrome(
          <ProgressiveDisclosure
            basicContent={
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {simplifiedData.keyMetrics?.map((metric, idx) => (
                  <div key={idx} className="bg-gray-50 p-4 rounded-lg">
                    <p className="text-xs sm:text-sm text-gray-600 font-medium">{metric.label}</p>
                    <p className="text-lg sm:text-2xl font-bold text-gray-900 mt-2">{metric.value}</p>
                    {metric.trend && (
                      <div className="mt-2">
                        <TrendArrow direction={metric.trend} percentage={metric.percentageChange} inline />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            }
            advancedContent={
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {simplifiedData.detailedMetrics?.map((metric, idx) => (
                  <div key={idx} className="border border-gray-200 p-4 rounded-lg">
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-gray-900">{metric.label}</p>
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">Advanced</span>
                    </div>
                    <p className="text-lg sm:text-2xl font-bold text-gray-900">{metric.value}</p>
                    <p className="text-xs text-gray-600 mt-2">{metric.description}</p>
                  </div>
                ))}
              </div>
            }
            toggleLabel="See detailed analysis"
            persistKey="essentials.showAdvancedMetrics"
          />
        )
      ) : (
        <WidgetFallback
          title="Advanced metrics"
          message="Advanced metrics will appear after you’ve connected more channels."
        />
      );
    }

    return null;
  };
const showGlobalSkeleton = isLoading && !simplifiedData;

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

            Here's a simple overview of your performance and what to do next.

          </p>

        </div>

        {/* Prominent Ask Analyst Section - Per spec: "Ask the Analyst" surface prominently */}
        <div className="mb-6 bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-xl p-4 sm:p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="text-2xl">🤖</span>
            <div className="flex-grow">
              <h2 className="font-bold text-gray-900 text-base sm:text-lg mb-1">Ask the Analyst</h2>
              <p className="text-sm text-gray-600 mb-3">
                Have a question about your performance? Ask me anything in plain language.
              </p>
              <AskAnalyst mode="simple" />
            </div>
          </div>
        </div>

        {/* Smart Alerts - Enhancement #7: Proactive notifications */}
        <div className="mb-6">
          <SmartAlertsCard maxDisplay={3} />
        </div>

        {/* LLM-Generated Next Steps - Personalized onboarding guidance */}
        {llmStrategy?.nextSteps && llmStrategy.nextSteps.length > 0 && (
          <div className="mb-6 bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-xl p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="text-xl">🎯</span>
              <div className="flex-grow">
                <h2 className="font-bold text-gray-900 text-base mb-2">Your Personalized Next Steps</h2>
                <ul className="space-y-2">
                  {llmStrategy.nextSteps.slice(0, 3).map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-sm text-gray-700">
                      <span className="text-blue-500 font-medium">{idx + 1}.</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Turbo Recommendation - Single most important action */}
        {simplifiedData?.turboRecommendation && (
          <div className="mb-6">
            <TurboRecommendation recommendation={simplifiedData.turboRecommendation} />
          </div>
        )}

        {/* Weekly Tips Banner - 2-3 quick wins */}
        {simplifiedData?.weeklyTips && simplifiedData.weeklyTips.length > 0 && (
          <div className="mb-6">
            <WeeklyTipsBanner tips={simplifiedData.weeklyTips} />
          </div>
        )}

        {/* Platform Recommendations - Per spec: Ranked platform comparison */}
        <div className="mb-6">
          <PlatformRecommendationCard maxDisplay={3} showExplainability={true} />
        </div>

        {/* Goal Progress - Enhancement #6: Track progress toward user-stated goals */}
        <div className="mb-6">
          <GoalProgressCard />
        </div>

        {/* Cohort Benchmarks - Enhancement #8: Anonymized peer comparison */}
        <div className="mb-6">
          <CohortBenchmarkCard displayMode="compact" />
        </div>

        <div className="space-y-6">

          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-red-900">Dashboard data is delayed</p>
                <p className="text-sm text-red-800">{error}</p>
              </div>
              <button
                onClick={fetchDashboardData}
                className="px-3 py-2 bg-red-600 text-white rounded-md text-sm hover:bg-red-700 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={() => setShowWidgetGallery(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium text-sm shadow"
            >
              Customize ({addedWidgets.length}/6)
            </button>
            <span className="ml-3 text-xs text-gray-600 flex items-center gap-1">
              {isSyncing ? "Saving..." : "Synced"}
            </span>
          </div>

          {showGlobalSkeleton && (
            <div className="grid grid-cols-1 gap-4">
              {[1, 2, 3].map(key => (
                <div key={key} className="bg-white rounded-lg shadow p-6 animate-pulse h-32">
                  <div className="h-4 w-32 bg-gray-200 rounded mb-3"></div>
                  <div className="h-4 w-24 bg-gray-200 rounded mb-2"></div>
                  <div className="h-4 w-20 bg-gray-200 rounded"></div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {layoutOrder
              .filter(id => addedWidgets.includes(id))
              .map(widgetId => (
                <div
                  key={widgetId}
                  className={widgetId === 'ad_performance_overview' || widgetId === 'advanced_metrics' ? 'lg:col-span-2' : ''}
                >
                  {renderWidget(widgetId)}
                </div>
              ))}
          </div>



          {/* Widget Gallery Modal */}
          {showWidgetGallery && (
            <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-start justify-end md:justify-end p-0 md:p-4">
              <div className="bg-white rounded-none md:rounded-lg shadow-lg w-full sm:w-11/12 md:w-[420px] h-full md:h-auto md:max-h-[85vh] overflow-y-auto md:my-6">
                <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between shadow-sm">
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

          {/* In-App NPS Survey - triggers after 3 days of use */}
          <InAppSurvey
            surveyId="dashboard-nps-v1"
            title="Quick feedback"
            question="How likely are you to recommend FunnelLIFT AI to a colleague?"
            type="nps"
            minDaysActive={3}
            maxDisplays={1}
            onComplete={(response) => {
              // Survey responses are automatically tracked via analytics
              console.log('Survey response:', response);
            }}
          />

        </div>

      </div>

    </div>

  );

};
