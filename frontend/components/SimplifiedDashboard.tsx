"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";

import { TrendArrow } from "./simplified/TrendArrow";
import { DEFAULT_ESSENTIALS_WIDGETS } from "./simplified/widget-gallery-config";
import { track } from "../lib/analytics";
import { useIsMobile } from "../hooks/useMediaQuery";
import { useBrandSettings } from "../hooks/useBrandSettings";
import { useBatchToolsAccess } from "../hooks/useBatchToolsAccess";
import { MobileDashboard } from "./mobile";
import { WidgetErrorBoundary } from "./ErrorBoundary";
import { AudioSummaryPlayer } from "@/components/audio";
import { LiveUpdatesIndicator } from "@/components/live/LiveUpdatesIndicator";
import AccuracySparkline from "@/components/analytics/AccuracySparkline";

import type { SimplifiedDashboardData } from "../types/simplified-dashboard";
import type { DashboardConfig } from "@/lib/schemas/dashboard-config";

// Lazy-loaded components for better initial bundle size
const AskAnalyst = dynamic(
  () => import("@/components/ai/AskAnalyst").then(mod => mod.AskAnalyst),
  {
    loading: () => <div className="h-10 animate-pulse rounded bg-gray-200" />,
    ssr: false,
  }
);
const Recommendations = dynamic(
  () =>
    import("./simplified/Recommendations").then(mod => mod.Recommendations),
  {
    loading: () => <div className="h-32 animate-pulse rounded bg-gray-200" />,
  }
);
const SimpleNarrative = dynamic(
  () => import("./simplified/SimpleNarrative").then(mod => mod.SimpleNarrative),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const GlossaryTooltip = dynamic(
  () =>
    import("./simplified/GlossaryTooltip").then(mod => mod.GlossaryTooltip),
  {
    loading: () => <span className="inline-block h-4 w-4 rounded bg-gray-200" />,
  }
);
const WidgetGallery = dynamic(
  () => import("./simplified/WidgetGallery").then(mod => mod.WidgetGallery),
  {
    loading: () => <div className="h-40 animate-pulse rounded bg-gray-200" />,
  }
);
const InAppSurvey = dynamic(
  () => import("./simplified/InAppSurvey").then(mod => mod.InAppSurvey),
  {
    loading: () => <div className="h-24 animate-pulse rounded bg-gray-200" />,
  }
);
const TurboRecommendation = dynamic(
  () =>
    import("./simplified/TurboRecommendation").then(
      mod => mod.TurboRecommendation
    ),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const WeeklyTipsBanner = dynamic(
  () =>
    import("./simplified/WeeklyTipsBanner").then(
      mod => mod.WeeklyTipsBanner
    ),
  {
    loading: () => <div className="h-16 animate-pulse rounded bg-gray-200" />,
  }
);
const PlatformRecommendationCard = dynamic(
  () =>
    import("./simplified/PlatformRecommendationCard").then(
      mod => mod.PlatformRecommendationCard
    ),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const GoalProgressCard = dynamic(
  () => import("./simplified/GoalProgressCard").then(mod => mod.GoalProgressCard),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const SmartAlertsCard = dynamic(
  () => import("./simplified/SmartAlertsCard").then(mod => mod.SmartAlertsCard),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const CohortBenchmarkCard = dynamic(
  () =>
    import("./simplified/CohortBenchmarkCard").then(
      mod => mod.CohortBenchmarkCard
    ),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const GeoInsightsCard = dynamic(
  () => import("./simplified/GeoInsightsCard").then(mod => mod.GeoInsightsCard),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const PredictiveInsightsCard = dynamic(
  () =>
    import("./simplified/PredictiveInsightsCard").then(
      mod => mod.PredictiveInsightsCard
    ),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const AttributionCard = dynamic(
  () => import("./simplified/AttributionCard").then(mod => mod.AttributionCard),
  {
    loading: () => <div className="h-20 animate-pulse rounded bg-gray-200" />,
  }
);
const CSVUploadModal = dynamic(() => import("./CSVUploadModal"), {
  loading: () => null,
  ssr: false,
});
const IntegrationsModal = dynamic(() => import("./IntegrationsModal"), {
  loading: () => null,
  ssr: false,
});

type WidgetState = { loading: boolean; error?: string | null };

export const SimplifiedDashboard = () => {
  // Mobile detection
  const isMobile = useIsMobile();
  // Brand settings for logo display
  const { settings: brandSettings } = useBrandSettings();
  const { eligible: canUseBatchTools } = useBatchToolsAccess();

  const [dashboardConfig, setDashboardConfig] =
    useState<DashboardConfig | null>(null);
  const [simplifiedData, setSimplifiedData] =
    useState<SimplifiedDashboardData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [llmStrategy, setLlmStrategy] = useState<{
    uiTone?: "plain" | "balanced" | "analyst";
    nextSteps?: string[];
    recommendedDataSources?: string[];
  } | null>(null);
  const STORAGE_KEY = "benchbot.simplified.widgets";
  const ORDER_STORAGE_KEY = "benchbot.simplified.layout";
  const DEFAULT_WIDGETS = [
    "ad_performance_overview",
    "simplified_forecast",
    "simplified_recommendations",
  ];
  const [addedWidgets, setAddedWidgets] = useState<string[]>(DEFAULT_WIDGETS);
  const [layoutOrder, setLayoutOrder] = useState<string[]>(DEFAULT_WIDGETS);
  const [showWidgetGallery, setShowWidgetGallery] = useState(false);
  const [_showWidgetDrawer, _setShowWidgetDrawer] = useState(false);
  const [showCSVUploadModal, setShowCSVUploadModal] = useState(false);
  const [showIntegrationsModal, setShowIntegrationsModal] = useState(false);
  const [widgetStatus, setWidgetStatus] = useState<Record<string, WidgetState>>(
    {}
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const persistTimer = useRef<NodeJS.Timeout | null>(null);

  const _widgetData = useMemo(() => {
    return {
      ad_performance_overview: simplifiedData?.performanceSummary,
      simplified_forecast: simplifiedData?.forecastBlock,
      simplified_recommendations: simplifiedData?.recommendations,
    };
  }, [simplifiedData]);

  const fetchWidgetData = useCallback(async (widgetId: string) => {
    setWidgetStatus(prev => ({
      ...prev,
      [widgetId]: { loading: true, error: null },
    }));
    try {
      const response = await fetch("/api/dashboard/simplified-data");
      if (!response.ok) throw new Error("Failed to refresh widget");
      const json = await response.json();
      setSimplifiedData(json.data);
      setWidgetStatus(prev => ({
        ...prev,
        [widgetId]: { loading: false, error: null },
      }));
    } catch (err) {
      setWidgetStatus(prev => ({
        ...prev,
        [widgetId]: {
          loading: false,
          error:
            err instanceof Error ? err.message : "Failed to refresh widget",
        },
      }));
    }
  }, []);

  // hydrate widget selection from localStorage
  useEffect(() => {
    try {
      const stored =
        typeof window !== "undefined"
          ? window.localStorage.getItem(STORAGE_KEY)
          : null;
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every(w => typeof w === "string")) {
          setAddedWidgets(parsed.slice(0, 6));
          setLayoutOrder(parsed.slice(0, 6));
        }
      }

      const storedOrder =
        typeof window !== "undefined"
          ? window.localStorage.getItem(ORDER_STORAGE_KEY)
          : null;
      if (storedOrder) {
        const parsedOrder = JSON.parse(storedOrder);
        if (
          Array.isArray(parsedOrder) &&
          parsedOrder.every(w => typeof w === "string")
        ) {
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
        window.localStorage.setItem(
          ORDER_STORAGE_KEY,
          JSON.stringify(layoutOrder)
        );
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
      setLayoutOrder(order => [
        ...order.filter(id => id !== widgetId),
        widgetId,
      ]);
      return [...prev, widgetId];
    });
  };

  const _moveWidget = (widgetId: string, direction: "up" | "down") => {
    setLayoutOrder(prev => {
      const idx = prev.indexOf(widgetId);
      if (idx === -1) return prev;
      const swapWith = direction === "up" ? idx - 1 : idx + 1;
      if (swapWith < 0 || swapWith >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[swapWith]] = [next[swapWith], next[idx]];
      return next;
    });
  };

  const availableWidgets = useMemo(() => DEFAULT_ESSENTIALS_WIDGETS, []);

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
      // Fetch config and simplified data in parallel for faster loading
      const [configResponse, simplifiedDataResponse] = await Promise.all([
        fetch("/api/dashboard/config"),
        fetch("/api/dashboard/simplified-data"),
      ]);

      // Process config response
      if (!configResponse.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const configResult = await configResponse.json();
      const fetchedConfig: DashboardConfig | null =
        configResult?.config ?? null;
      setDashboardConfig(fetchedConfig);
      const cfg = (fetchedConfig ?? {}) as DashboardConfig & {
        selection?: string[];
        order?: string[];
        llmStrategy?: {
          provider?: string;
          model?: string;
          systemPrompt?: string;
          uiTone?: "plain" | "balanced" | "analyst";
          nextSteps?: string[];
          recommendedDataSources?: string[];
        };
      };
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

      // Process simplified data response
      if (!simplifiedDataResponse.ok) {
        throw new Error("Failed to fetch simplified dashboard data");
      }
      const simplifiedDataResult = await simplifiedDataResponse.json();
      setSimplifiedData(simplifiedDataResult.data);
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = { loading: false, error: null };
        });
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Dashboard fetch error:", err);
      setWidgetStatus(prev => {
        const next = { ...prev };
        layoutOrder.forEach(id => {
          next[id] = {
            loading: false,
            error: err instanceof Error ? err.message : "Error loading widget",
          };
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
      assign(
        "ad_performance_overview",
        Boolean(simplifiedData.performanceSummary)
      );
      assign("simplified_forecast", Boolean(simplifiedData.forecastBlock));
      assign(
        "simplified_recommendations",
        Boolean(simplifiedData.recommendations)
      );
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
      simpleDefinition:
        "How many people are visiting or seeing your ads/content.",
      technicalDefinition:
        "Total reach/impressions depending on channel; here derived from impressions and clicks.",
    },
    roi: {
      term: "ROI",
      simpleDefinition: "Return on what you spend.",
      technicalDefinition:
        "Forecasted return relative to spend over the period.",
    },
    costEfficiency: {
      term: "Cost efficiency",
      simpleDefinition: "How efficiently your budget is turning into results.",
      technicalDefinition: "Blended view of spend per outcome across channels.",
    },
  } as const;

  const WidgetFallback = ({
    title,
    message,
    onRetry,
  }: {
    title: string;
    message: string;
    onRetry?: () => void;
  }) => (
    <div className="rounded-lg bg-white p-6 shadow">
      <p className="text-sm font-semibold text-gray-900">{title}</p>
      <p className="mt-2 text-sm text-gray-600">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 text-sm font-medium text-blue-600 hover:text-blue-800"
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
      <div className="h-48 animate-pulse rounded-lg bg-white p-6 shadow">
        <div className="mb-4 h-4 w-32 rounded bg-gray-200"></div>
        <div className="mb-2 h-6 w-24 rounded bg-gray-200"></div>
        <div className="h-6 w-20 rounded bg-gray-200"></div>
      </div>
    );

    const chrome = (body: React.ReactNode) => (
      <div className="space-y-4 rounded-lg bg-white p-6 shadow">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {widgetTitles[widgetId] ?? "Insight"}
            </h2>
            {state.error && (
              <p className="mt-1 text-xs text-red-600">{state.error}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {state.loading && (
              <span className="text-xs text-gray-500">Loading…</span>
            )}
            <button
              onClick={() => fetchWidgetData(widgetId)}
              className="rounded border border-gray-200 bg-gray-100 px-3 py-1 text-xs text-gray-700 hover:bg-gray-200"
              disabled={state.loading}
              aria-label={`Refresh ${widgetTitles[widgetId] ?? "widget"}`}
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

    if (widgetId === "ad_performance_overview") {
      const trafficChangeRaw = Number.parseFloat(
        String(simplifiedData.performanceSummary.traffic.change ?? "").replace(
          /[^0-9.-]/g,
          ""
        )
      );
      const trafficChange = Number.isFinite(trafficChangeRaw)
        ? trafficChangeRaw
        : undefined;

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
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    Traffic
                    <GlossaryTooltip
                      term="Traffic"
                      definition={glossary.traffic}
                    />
                  </div>
                  <TrendArrow
                    percentage={trafficChange}
                    direction={
                      simplifiedData.performanceSummary.traffic.changeType ===
                      "increase"
                        ? "up"
                        : simplifiedData.performanceSummary.traffic
                              .changeType === "decrease"
                          ? "down"
                          : "neutral"
                    }
                  />
                </div>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {simplifiedData.performanceSummary.traffic.value}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  Change: {simplifiedData.performanceSummary.traffic.change}
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    ROI forecast
                    <GlossaryTooltip term="ROI" definition={glossary.roi} />
                  </div>
                  <TrendArrow direction="neutral" />
                </div>
                <p className="mt-2 text-2xl font-bold text-gray-900">
                  {simplifiedData.performanceSummary.roiForecast.value}
                </p>
                <p className="mt-1 text-xs text-gray-600">
                  Period: {simplifiedData.performanceSummary.roiForecast.period}
                </p>
              </div>

              <div className="rounded-lg border border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    Cost efficiency
                    <GlossaryTooltip
                      term="Cost efficiency"
                      definition={glossary.costEfficiency}
                    />
                  </div>
                </div>
                <p className="mt-2 text-lg font-semibold text-gray-900">
                  {simplifiedData.performanceSummary.costEfficiency.status}
                </p>
                <p className="mt-1 text-sm text-gray-600">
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

    if (widgetId === "simplified_forecast") {
      return simplifiedData.forecastBlock ? (
        chrome(
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(
              [
                ["7-day outlook", simplifiedData.forecastBlock.sevenDay],
                ["30-day outlook", simplifiedData.forecastBlock.thirtyDay],
              ] as const
            ).map(([label, block], idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-lg border border-gray-200 p-4"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-gray-700">{label}</p>
                  <TrendArrow
                    direction={block.trend}
                    label={block.metric}
                    inline
                  />
                </div>
                <p className="text-2xl font-bold text-gray-900">
                  {block.projection}
                </p>
                <p className="text-sm text-gray-600">
                  {simplifiedData.forecastBlock.explanation}
                </p>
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

    if (widgetId === "simplified_recommendations") {
      return simplifiedData.recommendations ? (
        chrome(
          <Recommendations
            data={simplifiedData.recommendations}
            layout="cards"
            showTitle={false}
          />
        )
      ) : (
        <WidgetFallback
          title="Recommendations"
          message="We don’t have tailored actions yet. Connect a data source to unlock recommendations."
        />
      );
    }

    if (widgetId === "advanced_metrics") {
      return (
        <WidgetFallback
          title="Advanced metrics"
          message="Advanced metrics will appear after you've connected more channels."
        />
      );
    }

    // Enhancement #4: Geo + Economic Insights
    if (widgetId === "geo-insights") {
      return chrome(<GeoInsightsCard maxInsights={3} />);
    }

    // Enhancement #5: Predictive Insights
    if (widgetId === "predictive-insights") {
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
          onExport={
            canUseBatchTools ? () => (window.location.href = "/batch") : undefined
          }
        />
        {/* Modals still need to render on mobile */}
        <CSVUploadModal
          isOpen={showCSVUploadModal}
          onClose={() => setShowCSVUploadModal(false)}
          onSuccess={(uploadId, rowsStaged) => {
            console.log(
              `CSV upload complete: ${rowsStaged} rows imported (ID: ${uploadId})`
            );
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

  // Show loading state while initial data is being fetched
  if (isLoading && !dashboardConfig && !simplifiedData) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-4xl">
          {/* Header */}
          <div className="mb-8 flex items-center gap-4">
            {brandSettings.logo_url && (
              <img
                src={brandSettings.logo_url}
                alt="Organization logo"
                className="h-10 w-auto max-w-[80px] object-contain"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                Your Dashboard
              </h1>
              <p className="mt-1 text-sm text-gray-600 sm:text-base">
                Loading your marketing insights...
              </p>
            </div>
          </div>

          {/* Loading State Card */}
          <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
            <div className="flex flex-col items-center justify-center py-12">
              <div className="mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-600 border-t-transparent"></div>
              <h2 className="mb-2 text-xl font-semibold text-gray-900">
                Loading Dashboard
              </h2>
              <p className="text-gray-600">
                Fetching your latest performance data...
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Show empty state only when not loading and truly no data
  if (!dashboardConfig || !simplifiedData) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-4xl">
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
              <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                Your Dashboard
              </h1>
              <p className="mt-1 text-sm text-gray-600 sm:text-base">
                Get started by connecting your data
              </p>
            </div>
          </div>

          {/* Empty State Card */}
          <div className="rounded-xl border border-gray-200 bg-white p-8 shadow-sm">
            <div className="mb-8 text-center">
              <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blue-100">
                <svg
                  className="h-8 w-8 text-blue-600"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
                </svg>
              </div>
              <h2 className="mb-2 text-xl font-semibold text-gray-900">
                No Data Yet
              </h2>
              <p className="mx-auto max-w-md text-gray-600">
                Connect your ad platforms or upload a CSV file to see your
                marketing performance insights.
              </p>
            </div>

            {/* Two Options */}
            <div className="mx-auto grid max-w-lg gap-4 sm:grid-cols-2">
              {/* Connect Data Sources */}
              <button
                onClick={() => setShowIntegrationsModal(true)}
                className="group flex flex-col items-center gap-3 rounded-lg border-2 border-blue-200 bg-blue-50 p-6 transition-colors hover:border-blue-300 hover:bg-blue-100"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white transition-transform group-hover:scale-110">
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                    />
                  </svg>
                </div>
                <div className="text-center">
                  <h3 className="font-semibold text-gray-900">
                    Connect Platforms
                  </h3>
                  <p className="mt-1 text-xs text-gray-600">
                    Google Ads, Meta, LinkedIn
                  </p>
                </div>
              </button>

              {/* Upload CSV */}
              <button
                onClick={() => setShowCSVUploadModal(true)}
                className="group flex flex-col items-center gap-3 rounded-lg border-2 border-gray-200 bg-gray-50 p-6 transition-colors hover:border-gray-300 hover:bg-gray-100"
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-600 text-white transition-transform group-hover:scale-110">
                  <svg
                    className="h-6 w-6"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                    />
                  </svg>
                </div>
                <div className="text-center">
                  <h3 className="font-semibold text-gray-900">Upload CSV</h3>
                  <p className="mt-1 text-xs text-gray-600">
                    Import your own data file
                  </p>
                </div>
              </button>
            </div>

            <div className="mt-6 flex justify-center">
              <button
                onClick={fetchDashboardData}
                className="rounded-md border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isLoading}
              >
                {isLoading ? "Refreshing..." : "Sync & Regenerate Dashboard"}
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
    <div className="min-h-screen bg-gray-50 p-4 sm:p-6 md:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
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
              <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                Your Dashboard
              </h1>
              <p className="mt-1 text-sm text-gray-600 sm:text-base">
                Here's a simple overview of your performance and what to do
                next.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowIntegrationsModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"
                />
              </svg>
              Connect Data
            </button>
            <button
              onClick={() => setShowCSVUploadModal(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-400 hover:bg-gray-50"
            >
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                />
              </svg>
              Upload CSV
            </button>
            {canUseBatchTools && (
              <Link
                href="/batch"
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm transition-colors hover:border-gray-400 hover:bg-gray-50"
                title="Batch Mode (Pro tier)"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                  />
                </svg>
                Export Report
              </Link>
            )}
            {/* Audio Summary - listen to performance overview */}
            <AudioSummaryPlayer compact />
            {/* Live Updates Indicator */}
            <LiveUpdatesIndicator
              enabled={true}
              showMetrics={true}
              showAlerts={true}
            />
            {/* Forecast Accuracy Indicator */}
            <div
              className="hidden items-center gap-1 rounded-lg border border-gray-200 bg-gray-50 px-2 py-1 sm:flex"
              title="Forecast accuracy trend"
            >
              <span className="text-xs text-gray-500">Accuracy:</span>
              <AccuracySparkline
                metric="leads"
                window={8}
                showBadge={true}
                showMetrics={false}
              />
            </div>
          </div>
        </div>

        {/* Prominent Ask Analyst Section - Per spec: "Ask the Analyst" surface prominently */}
        <div className="mb-6 rounded-xl border border-purple-200 bg-gradient-to-r from-purple-50 to-indigo-50 p-4 shadow-sm sm:p-5">
          <div className="flex items-start gap-3">
            <span className="text-2xl">🤖</span>
            <div className="flex-grow">
              <h2 className="mb-1 text-base font-bold text-gray-900 sm:text-lg">
                Ask the Analyst
              </h2>
              <p className="mb-3 text-sm text-gray-600">
                Have a question about your performance? Ask me anything in plain
                language.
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
          <div className="mb-6 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-cyan-50 p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="text-xl">🎯</span>
              <div className="flex-grow">
                <h2 className="mb-2 text-base font-bold text-gray-900">
                  Your Personalized Next Steps
                </h2>
                <ul className="space-y-2">
                  {llmStrategy.nextSteps.slice(0, 3).map((step, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-sm text-gray-700"
                    >
                      <span className="font-medium text-blue-500">
                        {idx + 1}.
                      </span>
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
            <TurboRecommendation
              recommendation={simplifiedData.turboRecommendation}
            />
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
            <PlatformRecommendationCard
              maxDisplay={3}
              showExplainability={true}
            />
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
            <div className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-red-900">
                  Dashboard data is delayed
                </p>
                <p className="text-sm text-red-800">{error}</p>
              </div>
              <button
                onClick={fetchDashboardData}
                className="rounded-md bg-red-600 px-3 py-2 text-sm text-white transition-colors hover:bg-red-700"
              >
                Retry
              </button>
            </div>
          )}

          <div className="flex justify-end">
            <button
              onClick={() => setShowWidgetGallery(true)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow transition-colors hover:bg-blue-700"
            >
              Customize ({addedWidgets.length}/6)
            </button>
            <span className="ml-3 flex items-center gap-1 text-xs text-gray-600">
              {isSyncing ? "Saving..." : "Synced"}
            </span>
          </div>

          {showGlobalSkeleton && (
            <div className="grid grid-cols-1 gap-4">
              {[1, 2, 3].map(key => (
                <div
                  key={key}
                  className="h-32 animate-pulse rounded-lg bg-white p-6 shadow"
                >
                  <div className="mb-3 h-4 w-32 rounded bg-gray-200"></div>
                  <div className="mb-2 h-4 w-24 rounded bg-gray-200"></div>
                  <div className="h-4 w-20 rounded bg-gray-200"></div>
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
                  className={
                    widgetId === "ad_performance_overview" ||
                    widgetId === "advanced_metrics"
                      ? "lg:col-span-2"
                      : ""
                  }
                >
                  {renderWidget(widgetId)}
                </div>
              ))}
          </div>

          {/* Widget Gallery Modal */}
          {showWidgetGallery && (
            <div className="fixed inset-0 z-50 flex items-start justify-end bg-black bg-opacity-50 p-0 md:justify-end md:p-4">
              <div className="h-full w-full overflow-y-auto rounded-none bg-white shadow-lg sm:w-11/12 md:my-6 md:h-auto md:max-h-[85vh] md:w-[420px] md:rounded-lg">
                <div className="sticky top-0 flex items-center justify-between border-b border-gray-200 bg-white p-4 shadow-sm">
                  <h3 className="text-base font-semibold text-gray-900 sm:text-lg">
                    Add or remove insights
                  </h3>
                  <button
                    onClick={() => setShowWidgetGallery(false)}
                    className="text-2xl leading-none text-gray-500 hover:text-gray-700"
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
            onComplete={response => {
              // Survey responses are automatically tracked via analytics
              console.log("Survey response:", response);
            }}
          />
        </div>
      </div>

      {/* CSV Upload Modal */}
      <CSVUploadModal
        isOpen={showCSVUploadModal}
        onClose={() => setShowCSVUploadModal(false)}
        onSuccess={(uploadId, rowsStaged) => {
          console.log(
            `CSV upload complete: ${rowsStaged} rows imported (ID: ${uploadId})`
          );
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
