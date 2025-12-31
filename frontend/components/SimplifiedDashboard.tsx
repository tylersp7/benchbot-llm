"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import dynamic from 'next/dynamic';
import Link from 'next/link';

import { Recommendations } from './simplified/Recommendations';
import { TrendArrow } from './simplified/TrendArrow';
import { SimpleNarrative } from './simplified/SimpleNarrative';
import { GlossaryTooltip } from './simplified/GlossaryTooltip';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from './simplified/WidgetGallery';
import { InAppSurvey } from './simplified/InAppSurvey';
import { TurboRecommendation } from './simplified/TurboRecommendation';
import { WeeklyTipsBanner } from './simplified/WeeklyTipsBanner';
import { PlatformRecommendationCard } from './simplified/PlatformRecommendationCard';
import { GoalProgressCard } from './simplified/GoalProgressCard';
import { SmartAlertsCard } from './simplified/SmartAlertsCard';
import { CohortBenchmarkCard } from './simplified/CohortBenchmarkCard';
import { GeoInsightsCard } from './simplified/GeoInsightsCard';
import { PredictiveInsightsCard } from './simplified/PredictiveInsightsCard';
import { AttributionCard } from './simplified/AttributionCard';
import { track } from '../lib/analytics';
import { useIsMobile } from '../hooks/useMediaQuery';
import { useBrandSettings } from '../hooks/useBrandSettings';
import { MobileDashboard } from './mobile';
import { WidgetErrorBoundary } from './ErrorBoundary';
import { AudioSummaryPlayer } from '@/components/audio';
import { LiveUpdatesIndicator } from '@/components/live/LiveUpdatesIndicator';
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import type { DashboardConfig } from '@/lib/schemas/dashboard-config';

// Lazy-loaded components for better initial bundle size
const AskAnalyst = dynamic(() => import('@/components/ai/AskAnalyst').then(mod => mod.AskAnalyst), {
  loading: () => <div className="animate-pulse h-10 bg-gray-200 rounded" />,
  ssr: false,
});
const CSVUploadModal = dynamic(() => import('./CSVUploadModal'), {
  loading: () => null,
  ssr: false,
});
const IntegrationsModal = dynamic(() => import('./IntegrationsModal'), {
  loading: () => null,
  ssr: false,
});

type WidgetState = { loading: boolean; error?: string | null };



export const SimplifiedDashboard = () => {
  // Mobile detection
  const isMobile = useIsMobile();
  // Brand settings for logo display
  const { settings: brandSettings } = useBrandSettings();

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
  const [_showWidgetDrawer, _setShowWidgetDrawer] = useState(false);
  const [showCSVUploadModal, setShowCSVUploadModal] = useState(false);
  const [showIntegrationsModal, setShowIntegrationsModal] = useState(false);
  const [widgetStatus, setWidgetStatus] = useState<Record<string, WidgetState>>({});
  const [isSyncing, setIsSyncing] = useState(false);
  const persistTimer = useRef<NodeJS.Timeout | null>(null);

  const _widgetData = useMemo(() => {
    return {
      ad_performance_overview: simplifiedData?.performanceSummary,
      simplified_forecast: simplifiedData?.forecastBlock,
      simplified_recommendations: simplifiedData?.recommendations,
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
      } catch (err) {
        setWidgetStatus(prev => ({ ...prev, [widgetId]: { loading: false, error: err instanceof Error ? err.message : "Failed to refresh widget" } }));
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

  const _moveWidget = (widgetId: string, direction: 'up' | 'down') => {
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
    () => DEFAULT_ESSENTIALS_WIDGETS,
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
      const cfg = fetchedConfig as DashboardConfig & { selection?: string[]; order?: string[]; llmStrategy?: { provider?: string; model?: string; systemPrompt?: string; uiTone?: 'plain' | 'balanced' | 'analyst'; nextSteps?: string[]; recommendedDataSources?: string[] } };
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
      console.error('Dashboard fetch error:', err);
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = { loading: false, error: err instanceof Error ? err.message : "Error loading widget" };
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
      return (
        <WidgetFallback
          title="Advanced metrics"
          message="Advanced metrics will appear after you've connected more channels."
        />
      );
    }

    // Enhancement #4: Geo + Economic Insights
    if (widgetId === 'geo-insights') {
      return chrome(<GeoInsightsCard maxInsights={3} />);
    }

    // Enhancement #5: Predictive Insights
    if (widgetId === 'predictive-insights') {
      return chrome(<PredictiveInsightsCard maxDisplay={3} />);
    }

    return null;
  };
const showGlobalSkeleton = isLoading && !simplifiedData;

  // Mobile Layout - Render dedicated mobile experience
  if (isMobile) {
    return (
      <>
        <MobileDashboard
          data={simplifiedData}
          isLoading={isLoading}
          onOpenIntegrations={() => setShowIntegrationsModal(true)}
          onOpenCSVUpload={() => setShowCSVUploadModal(true)}
          onOpenWidgetGallery={() => setShowWidgetGallery(true)}
          onRefresh={fetchDashboardData}
          onExport={() => window.location.href = '/batch'}
        />
        {/* Modals still need to render on mobile */}
        <CSVUploadModal
          isOpen={showCSVUploadModal}
          onClose={() => setShowCSVUploadModal(false)}
          onSuccess={(uploadId, rowsStaged) => {
            console.log(`CSV upload complete: ${rowsStaged} rows imported (ID: ${uploadId})`);
            fetchDashboardData();
          }}
        />
        <IntegrationsModal
          isOpen={showIntegrationsModal}
          onClose={() => setShowIntegrationsModal(false)}
        />
      </>
    );
  }

  if (!dashboardConfig || !simplifiedData) {
    return (
      <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="mb-8 flex items-center gap-4">
            {/* Organization Logo */}
            {brandSettings.logo_url && (
              <img
                src={brandSettings.logo_url}
                alt="Organization logo"
                className="h-10 w-auto max-w-[80px] object-contain"
              />
            )}
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your Dashboard</h1>
              <p className="text-sm sm:text-base text-gray-600 mt-1">
                Get started by connecting your data
              </p>
            </div>
          </div>

          {/* Empty State Card */}
          <div className="bg-white border border-gray-200 rounded-xl p-8 shadow-sm">
            <div className="text-center mb-8">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-blue-100 flex items-center justify-center">
                <svg className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">No Data Yet</h2>
              <p className="text-gray-600 max-w-md mx-auto">
                Connect your ad platforms or upload a CSV file to see your marketing performance insights.
              </p>
            </div>

            {/* Two Options */}
            <div className="grid sm:grid-cols-2 gap-4 max-w-lg mx-auto">
              {/* Connect Data Sources */}
              <button
                onClick={() => setShowIntegrationsModal(true)}
                className="flex flex-col items-center gap-3 p-6 rounded-lg border-2 border-blue-200 bg-blue-50 hover:bg-blue-100 hover:border-blue-300 transition-colors group"
              >
                <div className="w-12 h-12 rounded-full bg-blue-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                  </svg>
                </div>
                <div className="text-center">
                  <h3 className="font-semibold text-gray-900">Connect Platforms</h3>
                  <p className="text-xs text-gray-600 mt-1">Google Ads, Meta, LinkedIn</p>
                </div>
              </button>

              {/* Upload CSV */}
              <button
                onClick={() => setShowCSVUploadModal(true)}
                className="flex flex-col items-center gap-3 p-6 rounded-lg border-2 border-gray-200 bg-gray-50 hover:bg-gray-100 hover:border-gray-300 transition-colors group"
              >
                <div className="w-12 h-12 rounded-full bg-gray-600 text-white flex items-center justify-center group-hover:scale-110 transition-transform">
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                  </svg>
                </div>
                <div className="text-center">
                  <h3 className="font-semibold text-gray-900">Upload CSV</h3>
                  <p className="text-xs text-gray-600 mt-1">Import your own data file</p>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Modals for empty state */}
        <CSVUploadModal
          isOpen={showCSVUploadModal}
          onClose={() => setShowCSVUploadModal(false)}
          onSuccess={() => {
            setShowCSVUploadModal(false);
            fetchDashboardData();
          }}
        />
        <IntegrationsModal
          isOpen={showIntegrationsModal}
          onClose={() => setShowIntegrationsModal(false)}
        />
      </div>
    );
  }



  return (

    <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">

      <div className="max-w-4xl mx-auto">

        <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Organization Logo */}
            {brandSettings.logo_url && (
              <img
                src={brandSettings.logo_url}
                alt="Organization logo"
                className="h-10 w-auto max-w-[80px] object-contain"
              />
            )}
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Your Dashboard</h1>
              <p className="text-sm sm:text-base text-gray-600 mt-1">
                Here's a simple overview of your performance and what to do next.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowIntegrationsModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
              </svg>
              Connect Data
            </button>
            <button
              onClick={() => setShowCSVUploadModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              Upload CSV
            </button>
            <Link
              href="/batch"
              className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors shadow-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              Export Report
            </Link>
            {/* Audio Summary - listen to performance overview */}
            <AudioSummaryPlayer compact />
            {/* Live Updates Indicator */}
            <LiveUpdatesIndicator
              enabled={true}
              showMetrics={true}
              showAlerts={true}
            />
            {/* Forecast Accuracy Indicator */}
            <div className="hidden sm:flex items-center gap-1 px-2 py-1 bg-gray-50 rounded-lg border border-gray-200" title="Forecast accuracy trend">
              <span className="text-xs text-gray-500">Accuracy:</span>
              <AccuracySparkline metric="leads" window={8} showBadge={true} showMetrics={false} />
            </div>
          </div>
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
          <WidgetErrorBoundary widgetName="Smart Alerts">
            <SmartAlertsCard maxDisplay={3} />
          </WidgetErrorBoundary>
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
          <WidgetErrorBoundary widgetName="Platform Recommendations">
            <PlatformRecommendationCard maxDisplay={3} showExplainability={true} />
          </WidgetErrorBoundary>
        </div>

        {/* Goal Progress - Enhancement #6: Track progress toward user-stated goals */}
        <div className="mb-6">
          <WidgetErrorBoundary widgetName="Goal Progress">
            <GoalProgressCard />
          </WidgetErrorBoundary>
        </div>

        {/* Cohort Benchmarks - Enhancement #8: Anonymized peer comparison */}
        <div className="mb-6">
          <WidgetErrorBoundary widgetName="Cohort Benchmarks">
            <CohortBenchmarkCard displayMode="compact" />
          </WidgetErrorBoundary>
        </div>

        {/* Geo + Economic Insights - Enhancement #4: Regional performance with BLS/Census/FRED data */}
        <div className="mb-6">
          <WidgetErrorBoundary widgetName="Geo Insights">
            <GeoInsightsCard maxInsights={3} />
          </WidgetErrorBoundary>
        </div>

        {/* Predictive Insights - Enhancement #5: Forward-looking with Trends + FRED + Seasonal */}
        <div className="mb-6">
          <WidgetErrorBoundary widgetName="Predictive Insights">
            <PredictiveInsightsCard maxDisplay={3} />
          </WidgetErrorBoundary>
        </div>

        {/* Cross-Platform Attribution - D1: How platforms contribute to conversions */}
        <div className="mb-6">
          <WidgetErrorBoundary widgetName="Platform Attribution">
            <AttributionCard compact={false} />
          </WidgetErrorBoundary>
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

      {/* CSV Upload Modal */}
      <CSVUploadModal
        isOpen={showCSVUploadModal}
        onClose={() => setShowCSVUploadModal(false)}
        onSuccess={(uploadId, rowsStaged) => {
          console.log(`CSV upload complete: ${rowsStaged} rows imported (ID: ${uploadId})`);
          // Refresh dashboard data to show the new metrics
          fetchDashboardData();
        }}
      />

      {/* Integrations Modal */}
      <IntegrationsModal
        isOpen={showIntegrationsModal}
        onClose={() => setShowIntegrationsModal(false)}
      />
    </div>

  );

};
