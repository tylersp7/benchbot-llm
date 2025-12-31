"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { WidgetLibrary } from "@/components/WidgetLibrary";
import { WidgetEditor } from "@/components/WidgetEditor";
import type { WidgetType } from "@/components/WidgetTypeSelector";
import type { WidgetConfig } from "@/components/WidgetConfigurator";
import { ExecutiveOverview } from "@/components/pro/ExecutiveOverview";
import { PlatformComparisonTable } from "@/components/pro/PlatformComparisonTable";
import type { DashboardConfig } from '@/lib/schemas/dashboard-config';

// Import Phase 1 components for consistency
import { ProgressiveDisclosure } from '@/components/ProgressiveDisclosure';
import { WidgetGallery } from '@/components/simplified/WidgetGallery';
import { PerformanceSummary } from '@/components/simplified/PerformanceSummary';
import { ForecastBlock } from '@/components/simplified/ForecastBlock';
import { Recommendations } from '@/components/simplified/Recommendations';
import type { SimplifiedDashboardData } from '../types/simplified-dashboard';
import { createDataUrl, createExportJson, createShareUrl } from '@/lib/dashboard/share';
import { Toast } from "./Toast";
import { DashboardSectionBoundary } from './ErrorBoundary';
import { AudioSummaryPlayer } from '@/components/audio';
import { LiveUpdatesIndicator } from '@/components/live/LiveUpdatesIndicator';
import AccuracySparkline from '@/components/analytics/AccuracySparkline';

// Re-export type for EnhancedGeoMap usage
import type { GeoMetric as EnhancedGeoMetric } from '@/components/EnhancedGeoMap';
export type { EnhancedGeoMetric };

// Lazy-loaded heavy components for better initial bundle size
const EnhancedGeoMap = dynamic(() => import('@/components/EnhancedGeoMap').then(mod => mod.EnhancedGeoMap), {
  loading: () => <div className="animate-pulse h-64 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const AskAnalyst = dynamic(() => import('@/components/ai/AskAnalyst').then(mod => mod.AskAnalyst), {
  loading: () => <div className="animate-pulse h-10 bg-gray-200 rounded" />,
  ssr: false,
});
const ExternalSignalsDashboard = dynamic(() => import('@/components/pro/ExternalSignalsDashboard').then(mod => mod.ExternalSignalsDashboard), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const AdvancedForecastPanel = dynamic(() => import('@/components/pro/AdvancedForecastPanel').then(mod => mod.AdvancedForecastPanel), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const KPIFormulaBuilder = dynamic(() => import('@/components/kpi').then(mod => mod.KPIFormulaBuilder), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const MultiClientComparison = dynamic(() => import('@/components/comparisons').then(mod => mod.MultiClientComparison), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const AttributionTable = dynamic(() => import('@/components/pro/AttributionTable').then(mod => mod.AttributionTable), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});
const BudgetSimulator = dynamic(() => import('@/components/pro/BudgetSimulator').then(mod => mod.BudgetSimulator), {
  loading: () => <div className="animate-pulse h-48 bg-gray-200 rounded-lg" />,
  ssr: false,
});

type ProDashboardProps = {
  defaultEditMode?: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const GRID_STEP = 220;
const MIN_SIZE = 220;
const MAX_SIZE = 900;

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: WidgetType;
  config: WidgetConfig;
  created_at: string;
  updated_at: string;
}

interface WidgetPosition {
  widgetId: number;
  row: number;
  col: number;
  width: number;
  height: number;
}

interface ApiWidgetPosition {
  widget_id: number;
  row: number;
  col: number;
  width: number;
  height: number;
}

type PlatformMetrics = {
  platform: string;
  totalSpend: number;
  totalLeads: number;
  costPerLead: number;
  roas: number;
  impressions: number;
  clicks: number;
  conversions: number;
  status: 'excellent' | 'good' | 'ok' | 'needs_attention';
};

type GeoMetric = {
  geo_level: string;
  geo_code: string;
  metric_type: string;
  metric_value: number;
  date: string;
};

const PRO_WIDGETS = [
  { id: "performance_overview", title: "Performance Overview", description: "Blended performance summary", variant: "inline", icon: "📊" },
  { id: "geo_map", title: "Geo Map", description: "Geographic performance heatmap", variant: "inline", icon: "🗺️" },
  { id: "platform_comparison", title: "Platform Comparison", description: "Compare channels side by side", variant: "inline", icon: "⚖️" },
  { id: "custom_widget", title: "Custom Widget", description: "Start from a blank widget configuration", variant: "inline", icon: "🛠️" },
  { id: "forecast_glance", title: "Forecast Glance", description: "7d/30d quick outlook", variant: "inline", icon: "🔮" },
  { id: "recommendations_card", title: "Recommendations", description: "Priority actions to improve performance", variant: "inline", icon: "✅" },
] as const;

type DashboardView = "full" | "executive" | "market" | "forecasting" | "kpis" | "comparisons" | "attribution" | "simulator";

export const ProDashboard = ({ defaultEditMode = false }: ProDashboardProps) => {
  const [currentView, setCurrentView] = useState<DashboardView>("full");
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]); // Existing custom widgets
  const [widgetPositions, setWidgetPositions] = useState<Record<number, WidgetPosition>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingWidget, setEditingWidget] = useState<DashboardWidget | null>(null);
  const [editMode, setEditMode] = useState<boolean>(defaultEditMode);
  const [showGallery, setShowGallery] = useState<boolean>(false);
  const [selectedWidgets, setSelectedWidgets] = useState<number[]>([]);
  const [_isSaving, setIsSaving] = useState<boolean>(false);
  const [isPersistingLayout, setIsPersistingLayout] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isSharing, setIsSharing] = useState<boolean>(false);
  const [hasUnsavedLayout, setHasUnsavedLayout] = useState<boolean>(false);
  const [layoutRecentlySaved, setLayoutRecentlySaved] = useState<boolean>(false);
  const [_resizingWidget, setResizingWidget] = useState<number | null>(null);
  const [orgId, setOrgId] = useState<string | null>(null);
  const dragPositionRef = useRef<{ widgetId: number; startX: number; startY: number; original: WidgetPosition } | null>(null);
  const resizeDataRef = useRef<{ widgetId: number; startX: number; startY: number; original: WidgetPosition } | null>(null);
  const [simplifiedData, setSimplifiedData] = useState<SimplifiedDashboardData | null>(null);
  const [isSimplifiedLoading, setIsSimplifiedLoading] = useState<boolean>(false);
  const orgReady = Boolean(orgId);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [_platformsData, setPlatformsData] = useState<PlatformMetrics[]>([]);
  const [geoMetrics, setGeoMetrics] = useState<GeoMetric[]>([]);

  const showToast = useCallback((msg: string, duration = 2000) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setActionToast(msg);
    toastTimerRef.current = setTimeout(() => {
      setActionToast(null);
      toastTimerRef.current = null;
    }, duration);
  }, []);

  const fetchDashboardConfig = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // org context
      const orgRes = await fetch("/api/org/profile");
      if (orgRes.ok) {
        const orgData = await orgRes.json();
        setOrgId(orgData.orgId || null);
      }

      const response = await fetch("/api/dashboard/config");
      if (!response.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const data = await response.json();
      setDashboardConfig(data.config);

      // Fetch widgets
      const widgetsRes = await fetch("/api/widgets");
      if (widgetsRes.ok) {
        const widgetList = await widgetsRes.json();
        setWidgets(widgetList);
        if (widgetList.length && selectedWidgets.length === 0) {
          setSelectedWidgets(widgetList.map((w: DashboardWidget) => Number(w.id)).filter((id: number) => !Number.isNaN(id)));
        }
      }

      // Simplified data (reuse for pro widgets: overview, forecast, recommendations)
      setIsSimplifiedLoading(true);
      const simplifiedRes = await fetch("/api/dashboard/simplified-data");
      if (simplifiedRes.ok) {
        const simplifiedJson = await simplifiedRes.json();
        setSimplifiedData(simplifiedJson.data);
      }
      setIsSimplifiedLoading(false);

      // Platform comparison data for platform comparison widget
      const platformRes = await fetch("/api/platforms/comparison");
      if (platformRes.ok) {
        const platformJson = await platformRes.json();
        setPlatformsData(platformJson.data?.platforms ?? []);
      }

      // Geo metrics for geo map widget
      const geoRes = await fetch("/api/geo-metrics");
      if (geoRes.ok) {
        const geoJson = await geoRes.json();
        setGeoMetrics(geoJson.data ?? []);
      }

      // Fetch widget positions from server
      const positionsRes = await fetch("/api/dashboard/widgets/reorder");
      if (positionsRes.ok) {
        const posData = await positionsRes.json();
        if (posData?.data?.positions) {
          const positions = posData.data.positions as ApiWidgetPosition[];
          const normalized = positions.reduce<Record<number, WidgetPosition>>((acc, pos) => {
            acc[pos.widget_id] = {
              widgetId: pos.widget_id,
              row: pos.row,
              col: pos.col,
              width: pos.width,
              height: pos.height,
            };
            return acc;
          }, {});
          setWidgetPositions(normalized);
          setSelectedWidgets(Object.keys(normalized).map(id => Number(id)));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  }, [selectedWidgets.length]);

  const saveWidgetPositions = useCallback(async (positions: Record<number, WidgetPosition>) => {
    setIsSaving(true);
    try {
      // Also save to server for persistence across devices
      const response = await fetch("/api/dashboard/widgets/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          positions: Object.entries(positions).map(([widgetId, pos]) => ({
            widget_id: parseInt(widgetId),
            ...pos,
          })),
        }),
      });
      
      if (!response.ok) {
        console.warn("Failed to save widget positions to server");
        return false;
      }
      
      setWidgetPositions(positions);
      setHasUnsavedLayout(false);
      return true;
    } catch (err) {
      console.error("Error saving widget positions:", err);
      return false;
    } finally {
      setIsSaving(false);
    }
  }, [orgId]);

  const persistLayout = useCallback(async () => {
    if (!orgReady || !dashboardConfig) return;
    setIsPersistingLayout(true);
    try {
      const payloadWidgets = (selectedWidgets.length ? selectedWidgets : widgets.map(w => Number(w.id))).map(
        (wid, idx) => {
          const pos = widgetPositions[wid] || { row: Math.floor(idx / 3), col: idx % 3, width: 400, height: 300 };
          return { id: wid, row: pos.row ?? Math.floor(idx / 3), col: pos.col ?? idx % 3, width: pos.width ?? 400, height: pos.height ?? 300 };
        }
      );
      const resp = await fetch("/api/dashboard/config/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: dashboardConfig,
          widgets: payloadWidgets,
        }),
      });
      if (resp.ok) {
        setHasUnsavedLayout(false);
        showToast("Layout saved", 1800);
        setLayoutRecentlySaved(true);
        setTimeout(() => setLayoutRecentlySaved(false), 2000);
      }
    } catch (err) {
      console.error("Error persisting layout:", err);
    } finally {
      setIsPersistingLayout(false);
    }
  }, [orgReady, dashboardConfig, selectedWidgets, widgets, widgetPositions]);

  const handleWidgetDragStart = useCallback((widgetId: number, e: React.MouseEvent) => {
    if (!editMode) return;
    const original = widgetPositions[widgetId] || { row: 0, col: 0, width: 400, height: 300 };
    dragPositionRef.current = { widgetId, startX: e.clientX, startY: e.clientY, original };
  }, [editMode, widgetPositions]);

  const handleWidgetDragEnd = useCallback(() => {
    if (dragPositionRef.current) {
      saveWidgetPositions(widgetPositions);
      dragPositionRef.current = null;
    }
  }, [saveWidgetPositions, widgetPositions]);

  const handleResizeStart = useCallback((widgetId: number, e: React.MouseEvent) => {
    if (!editMode) return;
    const original = widgetPositions[widgetId] || { row: 0, col: 0, width: 400, height: 300 };
    resizeDataRef.current = { widgetId, startX: e.clientX, startY: e.clientY, original };
    setResizingWidget(widgetId);
  }, [editMode, widgetPositions]);

  useEffect(() => {
    if (!editMode) return;

    const handleMouseMove = (e: MouseEvent) => {
      // Dragging: adjust row/col based on movement
      if (dragPositionRef.current) {
        const { widgetId, startX, startY, original } = dragPositionRef.current;
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        const nextRow = Math.max(0, Math.round(original.row + deltaY / GRID_STEP));
        const nextCol = Math.max(0, Math.round(original.col + deltaX / GRID_STEP));
        setWidgetPositions((prev) => {
          setHasUnsavedLayout(true);
          return {
            ...prev,
            [widgetId]: { ...original, row: nextRow, col: nextCol },
          };
        });
      }

      // Resizing: adjust width/height
      if (resizeDataRef.current) {
        const { widgetId, startX, startY, original } = resizeDataRef.current;
        const deltaX = e.clientX - startX;
        const deltaY = e.clientY - startY;
        const nextWidth = clamp(original.width + deltaX, MIN_SIZE, MAX_SIZE);
        const nextHeight = clamp(original.height + deltaY, MIN_SIZE, MAX_SIZE);
        setWidgetPositions((prev) => {
          setHasUnsavedLayout(true);
          return {
            ...prev,
            [widgetId]: { ...original, width: nextWidth, height: nextHeight },
          };
        });
      }
    };

    const handleMouseUp = () => {
      if (dragPositionRef.current || resizeDataRef.current) {
        saveWidgetPositions(widgetPositions);
      }
      dragPositionRef.current = null;
      resizeDataRef.current = null;
      setResizingWidget(null);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [editMode, saveWidgetPositions, widgetPositions]);

  const handleAddWidget = useCallback((widgetId: string) => {
    const numId = parseInt(widgetId);
    if (!selectedWidgets.includes(numId)) {
      setSelectedWidgets([...selectedWidgets, numId]);
      setWidgetPositions((prev) => ({
        ...prev,
        [numId]: prev[numId] || { widgetId: numId, row: 0, col: 0, width: 400, height: 300 },
      }));
    }
  }, [selectedWidgets]);

  const handleRemoveWidget = useCallback((widgetId: number) => {
    setSelectedWidgets(selectedWidgets.filter(id => id !== widgetId));
    const newPositions = { ...widgetPositions };
    delete newPositions[widgetId];
    saveWidgetPositions(newPositions);
  }, [selectedWidgets, widgetPositions, saveWidgetPositions]);

  const handleExportDashboard = useCallback(() => {
    setIsExporting(true);
    const dashboardData = createExportJson(dashboardConfig, widgetPositions, widgets);
    const element = document.createElement("a");
    element.setAttribute("href", createDataUrl(dashboardData));
    element.setAttribute("download", `dashboard_${Date.now()}.json`);
    element.style.display = "none";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
    showToast("Dashboard exported");
    setTimeout(() => setIsExporting(false), 400);
  }, [dashboardConfig, widgetPositions, widgets]);

  const handleShareDashboard = useCallback(() => {
    setIsSharing(true);
    const shareUrl = createShareUrl(window.location.origin, widgetPositions);
    
    if (navigator.share) {
      navigator.share({
        title: "Pro Dashboard Configuration",
        text: "Check out my dashboard setup!",
        url: shareUrl,
      })
        .then(() => showToast("Share link sent"))
        .catch(err => console.error("Share failed:", err))
        .finally(() => setIsSharing(false));
    } else {
      // Fallback: copy to clipboard
      if (navigator.clipboard) {
        navigator.clipboard.writeText(shareUrl).then(() => {
          showToast("Share link copied");
          setTimeout(() => setIsSharing(false), 300);
        });
      } else {
        setIsSharing(false);
      }
    }
  }, [widgetPositions]);

  useEffect(() => {
    fetchDashboardConfig();
  }, [fetchDashboardConfig]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const _handleWidgetSaved = (message = "Widget saved successfully!") => {
    setIsEditorOpen(false);
    setEditingWidget(null);
    showToast(message, 2500);
    fetchDashboardConfig(); // Refresh the dashboard config
  };

  const _handleEditWidget = (widget: DashboardWidget) => {
    setEditingWidget(widget);
    setIsEditorOpen(true);
  };

  if (isLoading) {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-3 text-gray-700">
          <span aria-hidden className="animate-spin">⏳</span>
          <span>Loading Pro Dashboard...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <p className="text-red-500">Error: {error}</p>
      </div>
    );
  }

  if (!dashboardConfig) {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="max-w-md text-center">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl" role="img" aria-label="Setup">🚀</span>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Welcome to Pro Dashboard</h2>
          <p className="text-gray-600 mb-6">
            Complete your onboarding to unlock powerful analytics, custom widgets, and AI-powered insights.
          </p>
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
          >
            Start Onboarding
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </Link>
          <p className="text-sm text-gray-500 mt-4">
            Already completed? <Link href="/dashboard" className="text-blue-600 hover:underline">Go to Essentials Dashboard</Link>
          </p>
        </div>
      </div>
    );
  }

  // Show guidance when org context is missing
  if (!orgId) {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <div className="max-w-md text-center">
          <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl" role="img" aria-label="Organization">🏢</span>
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Organization Required</h2>
          <p className="text-gray-600 mb-6">
            To use the Pro Dashboard, you need to be part of an organization. This ensures your widgets and data are securely stored.
          </p>
          <div className="space-y-3">
            <a
              href="/settings/organization"
              className="block px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              Create or Join Organization
            </a>
            <button
              onClick={() => window.location.reload()}
              className="block w-full px-6 py-3 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              Refresh Page
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Render widgets based on dashboardConfig
  const activeWidgets =
    selectedWidgets.length > 0
      ? widgets.filter((w) => selectedWidgets.includes(Number(w.id)))
      : widgets;

  return (
    <div className="p-4 sm:p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        {/* Header with Controls */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900">📊 Pro Dashboard</h1>
            <p className="text-sm sm:text-base text-gray-600 mt-2">
              {editMode ? "🖱️ Drag, resize, and customize your widgets" : "Advanced analytics and customization"}
            </p>
          </div>
          {/* Live Updates Indicator */}
          <LiveUpdatesIndicator
            enabled={!!orgId}
            showMetrics={true}
            showAlerts={true}
            className="hidden sm:block"
          />
          {/* Forecast Accuracy Sparklines - Pro mode shows all metrics */}
          <div className="hidden sm:flex items-center gap-3 px-3 py-2 bg-gray-50 rounded-lg border border-gray-200">
            <span className="text-xs text-gray-500 font-medium">Forecast Accuracy:</span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">Leads</span>
              <AccuracySparkline metric="leads" window={8} showBadge={true} showMetrics={false} />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">Conv</span>
              <AccuracySparkline metric="conversions" window={8} showBadge={true} showMetrics={false} />
            </div>
          </div>

          {actionToast && (
            <div className="sm:absolute sm:right-8 sm:top-4">
              <Toast text={actionToast} kind="success" />
            </div>
          )}

          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              onClick={() => setEditMode(!editMode)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                editMode
                  ? "bg-blue-600 text-white hover:bg-blue-700"
                  : "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50"
              }`}
            >
              {editMode ? "✅ Done Editing" : "✏️ Edit Dashboard"}
            </button>
            
            <button
              onClick={() => setShowGallery(true)}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium transition-colors"
              disabled={!orgId}
            >
              + Add Widget
            </button>
            
            <button
              onClick={persistLayout}
              disabled={!orgReady || isPersistingLayout || !hasUnsavedLayout}
              className={`px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-2 ${
                isPersistingLayout || !hasUnsavedLayout
                  ? "bg-gray-300 text-gray-700 cursor-not-allowed"
                  : "bg-indigo-600 text-white hover:bg-indigo-700"
              }`}
            >
              {isPersistingLayout && <span aria-hidden className="animate-spin">⏳</span>}
              {isPersistingLayout ? "Saving..." : hasUnsavedLayout ? "Save Layout" : "Layout Saved"}
            </button>
            {!hasUnsavedLayout && layoutRecentlySaved && (
              <span className="flex items-center gap-1 text-xs text-green-700 bg-green-50 border border-green-200 px-2 py-1 rounded-full">
                <span aria-hidden>✅</span>
                Saved
              </span>
            )}

            <button
              onClick={handleExportDashboard}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium transition-colors"
              disabled={isExporting}
            >
              <span className="flex items-center gap-2">
                {isExporting && <span aria-hidden className="animate-spin">⏳</span>}
                📥 Export
              </span>
            </button>
            
            <button
              onClick={handleShareDashboard}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 font-medium transition-colors"
              disabled={isSharing}
            >
              <span className="flex items-center gap-2">
                {isSharing && <span aria-hidden className="animate-spin">⏳</span>}
                🔗 Share
              </span>
            </button>

            {/* Audio Summary - compact inline player */}
            <AudioSummaryPlayer compact />
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="mb-6 border-b border-gray-200">
          <nav className="flex gap-4" aria-label="Dashboard views">
            <button
              onClick={() => setCurrentView("full")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "full"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Full Dashboard
            </button>
            <button
              onClick={() => setCurrentView("executive")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "executive"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Executive Overview
            </button>
            <button
              onClick={() => setCurrentView("market")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "market"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              Market Context
            </button>
            <button
              onClick={() => setCurrentView("forecasting")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "forecasting"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              🔮 Forecasting
            </button>
            <button
              onClick={() => setCurrentView("kpis")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "kpis"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              📐 Custom KPIs
            </button>
            <button
              onClick={() => setCurrentView("comparisons")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "comparisons"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              ⚖️ Client Compare
            </button>
            <button
              onClick={() => setCurrentView("attribution")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "attribution"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              🎯 Attribution
            </button>
            <button
              onClick={() => setCurrentView("simulator")}
              className={`pb-3 px-1 font-medium text-sm transition-colors border-b-2 ${
                currentView === "simulator"
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              }`}
            >
              🧪 Simulator
            </button>
          </nav>
        </div>

        {/* Executive Overview View */}
        {currentView === "executive" && (
          <DashboardSectionBoundary sectionName="Executive Overview">
            <ExecutiveOverview />
          </DashboardSectionBoundary>
        )}

        {/* Market Context View */}
        {currentView === "market" && (
          <DashboardSectionBoundary sectionName="External Signals">
            <ExternalSignalsDashboard />
          </DashboardSectionBoundary>
        )}

        {/* Forecasting View */}
        {currentView === "forecasting" && (
          <DashboardSectionBoundary sectionName="Advanced Forecasting">
            <AdvancedForecastPanel />
          </DashboardSectionBoundary>
        )}

        {/* Custom KPIs View */}
        {currentView === "kpis" && (
          <DashboardSectionBoundary sectionName="Custom KPIs">
            <div className="bg-white rounded-lg shadow p-6">
              <KPIFormulaBuilder />
            </div>
          </DashboardSectionBoundary>
        )}

        {/* Multi-Client Comparisons View */}
        {currentView === "comparisons" && (
          <DashboardSectionBoundary sectionName="Client Comparisons">
            <MultiClientComparison className="shadow" />
          </DashboardSectionBoundary>
        )}

        {/* Cross-Platform Attribution View */}
        {currentView === "attribution" && (
          <DashboardSectionBoundary sectionName="Cross-Platform Attribution">
            <AttributionTable />
          </DashboardSectionBoundary>
        )}

        {/* Budget Simulator View */}
        {currentView === "simulator" && (
          <DashboardSectionBoundary sectionName="Budget Simulator">
            <BudgetSimulator />
          </DashboardSectionBoundary>
        )}

        {/* Full Dashboard View */}
        {currentView === "full" && (
          <>
            {(isEditorOpen || editingWidget) ? (
              <div className="mb-8 bg-white p-6 rounded-lg shadow">
                {orgReady ? (
                  <WidgetEditor
                    orgId={orgId as string}
                    editingWidget={editingWidget as any}
                    onWidgetSaved={() => {
                      setIsEditorOpen(false);
                      setEditingWidget(null);
                      setActionToast("Widget saved successfully!");
                      setTimeout(() => setActionToast(null), 2000);
                      fetchDashboardConfig();
                    }}
                    onCancel={() => {
                      setIsEditorOpen(false);
                      setEditingWidget(null);
                    }}
                  />
                ) : (
                  <p className="text-sm text-gray-700">
                    Select an organization to create or edit widgets.
                  </p>
                )}
              </div>
            ) : (
              <>
            {/* Edit Mode: Show resizable widget cards */}
            {editMode && (
              <div className="mb-6 bg-blue-50 border border-blue-200 rounded-lg p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-blue-900">
                  💡 <span className="font-medium">Edit Mode Active:</span> Drag widgets to reposition, drag the bottom-right corner to resize.
                </p>
                {hasUnsavedLayout && (
                  <span className="text-xs font-medium text-blue-900 bg-blue-100 px-3 py-1 rounded-full">
                    Unsaved layout changes
                  </span>
                )}
              </div>
            )}

            {/* Widget Grid */}
            <div className={`grid gap-6 ${editMode ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"}`}>
              {activeWidgets.length === 0 && (
                <div className="col-span-full bg-white border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
                  <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <span className="text-2xl" role="img" aria-label="Widgets">📊</span>
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No Widgets Yet</h3>
                  <p className="text-gray-600 mb-4 max-w-sm mx-auto">
                    Add widgets to visualize your marketing data. Choose from performance summaries, charts, geo maps, and more.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3 justify-center">
                    <button
                      onClick={() => setShowGallery(true)}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <span>+ Add Widget</span>
                    </button>
                    <button
                      onClick={() => {
                        setEditingWidget(null);
                        setIsEditorOpen(true);
                      }}
                      className="px-4 py-2 bg-white text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <span>🛠️ Build Custom</span>
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 mt-4">
                    💡 Tip: Start with "Performance Overview" for a quick summary of your key metrics
                  </p>
                </div>
              )}
              {editMode && dragPositionRef.current && (
                (() => {
                  const ghostPos = widgetPositions[dragPositionRef.current.widgetId] || dragPositionRef.current.original;
                  const left = ghostPos.col * GRID_STEP;
                  const top = ghostPos.row * GRID_STEP;
                  const width = ghostPos.width ?? 400;
                  const height = ghostPos.height ?? 300;
                  return (
                    <div
                      className="absolute pointer-events-none border-2 border-indigo-300 bg-indigo-50/60 rounded-lg"
                      style={{
                        inset: "unset",
                        position: "absolute",
                        transform: `translate(${left}px, ${top}px)`,
                        width: `${width}px`,
                        height: `${height}px`,
                      }}
                    >
                      <div className="absolute -top-3 -left-3 bg-indigo-600 text-white text-xs font-semibold px-2 py-1 rounded">
                        Row {ghostPos.row}, Col {ghostPos.col}
                      </div>
                    </div>
                  );
                })()
              )}
              {activeWidgets.map((widgetDef) => {
                const widgetId = Number(widgetDef.id);
                const pos = widgetPositions[widgetId] || {
                  row: 0,
                  col: 0,
                  width: editMode ? 400 : 100,
                  height: editMode ? 300 : 100,
                };

                return (
                  <div
                    key={widgetId}
                    className={`relative bg-white rounded-lg shadow transition-shadow ${
                      editMode ? "border-2 border-dashed border-blue-300 hover:shadow-lg" : ""
                    }`}
                    style={
                      editMode
                        ? {
                            width: `${pos.width}px`,
                            height: `${pos.height}px`,
                            cursor: "grab",
                          }
                        : {}
                    }
                    onMouseDown={(e) => handleWidgetDragStart(widgetId, e)}
                    onMouseUp={handleWidgetDragEnd}
                  >
                    {/* Close Button in Edit Mode */}
                    {editMode && (
                      <button
                        onClick={() => handleRemoveWidget(widgetId)}
                        className="absolute top-2 right-2 z-10 w-8 h-8 bg-red-500 text-white rounded-full hover:bg-red-600 flex items-center justify-center"
                      >
                        ×
                      </button>
                    )}

                    {/* Widget Content */}
                    <div className="p-4 sm:p-6 h-full overflow-auto">
                      {widgetDef.widget_type === "geo_map" ? (
                        <EnhancedGeoMap mode="pro" currentLevel="state" metrics={geoMetrics as unknown as EnhancedGeoMetric[]} />
                      ) : widgetDef.widget_type === "platform_comparison" ? (
                        <PlatformComparisonTable
                          showRawForecasts={true}
                          enableExport={true}
                        />
                      ) : widgetDef.widget_type === "performance_overview" ? (
                        simplifiedData?.performanceSummary ? (
                          <PerformanceSummary data={simplifiedData.performanceSummary} />
                        ) : (
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-2">Performance Overview</h3>
                            <p className="text-sm text-gray-600">High-level pulse on spend, CTR, CPL.</p>
                            {isSimplifiedLoading && <p className="text-xs text-gray-500 mt-2">Loading...</p>}
                          </div>
                        )
                      ) : widgetDef.widget_type === "forecast_glance" ? (
                        simplifiedData?.forecastBlock ? (
                          <ForecastBlock data={simplifiedData.forecastBlock} />
                        ) : (
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-2">Forecast Glance</h3>
                            <p className="text-sm text-gray-600">7d/30d outlook and trend direction.</p>
                            {isSimplifiedLoading && <p className="text-xs text-gray-500 mt-2">Loading...</p>}
                          </div>
                        )
                      ) : widgetDef.widget_type === "recommendations_card" ? (
                        simplifiedData?.recommendations ? (
                          <Recommendations data={simplifiedData.recommendations} layout="cards" />
                        ) : (
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-2">Recommendations</h3>
                            <p className="text-sm text-gray-600">Priority actions based on latest performance.</p>
                            {isSimplifiedLoading && <p className="text-xs text-gray-500 mt-2">Loading...</p>}
                          </div>
                        )
                      ) : (
                        <div>
                          <h3 className="font-semibold text-gray-800">
                            {(widgetDef.widget_name || `Widget ${widgetId}`).toString()}
                          </h3>
                          <p className="text-sm text-gray-600 mt-2">
                            Widget type: {widgetDef.widget_type}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Resize Handle in Edit Mode */}
                    {editMode && (
                      <div
                        className="absolute bottom-0 right-0 w-4 h-4 bg-blue-600 cursor-se-resize rounded-tl"
                        onMouseDown={(e) => handleResizeStart(widgetId, e)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {/* Widget Gallery Modal */}
            {showGallery && (
              <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-96 overflow-y-auto">
                  <div className="sticky top-0 bg-white border-b border-gray-200 p-4 flex items-center justify-between">
                    <h3 className="text-lg font-semibold text-gray-900">Add Widget to Dashboard</h3>
                    <button
                      onClick={() => setShowGallery(false)}
                      className="text-gray-500 hover:text-gray-700 text-2xl leading-none"
                    >
                      ×
                    </button>
                  </div>
                  <div className="p-4">
                    <WidgetGallery
                      availableWidgets={PRO_WIDGETS as any}
                      addedWidgets={selectedWidgets.map(String)}
                      onAddWidget={(widgetId) => {
                        handleAddWidget(widgetId);
                        setShowGallery(false);
                      }}
                      variant="inline"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Advanced Features Section */}
            <div className="mt-12 space-y-8">
              {/* Widget Library */}
              <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-2xl font-bold text-gray-900 mb-6">📚 Widget Library</h2>
                {orgReady ? (
                  <WidgetLibrary
                    orgId={orgId as string}
                    onEditWidget={(widget) => {
                      setEditingWidget(widget);
                      setIsEditorOpen(true);
                      setEditMode(true);
                    }}
                    onDeleteWidget={(id) => {
                      setSelectedWidgets((prev) => prev.filter((wid) => wid !== id));
                      setWidgetPositions((prev) => {
                        const next = { ...prev } as any;
                        delete next[id];
                        return next;
                      });
                    }}
                  />
                ) : (
                  <p className="text-gray-600 text-sm">Org context missing; cannot load widgets.</p>
                )}
              </div>

              {/* Custom Widget Builder */}
              <ProgressiveDisclosure
                basicContent={
                  <div className="bg-white p-6 rounded-lg shadow">
                    <h2 className="text-lg font-semibold text-gray-800 mb-4">🛠️ Quick Widget Builder</h2>
                    <p className="text-gray-600 mb-4">Choose from pre-built widget templates or create a custom one.</p>
                    <button
                      onClick={() => {
                        setEditingWidget(null);
                        setIsEditorOpen(true);
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
                    >
                      Create New Widget
                    </button>
                  </div>
                }
                advancedContent={
                  <div className="bg-white p-6 rounded-lg shadow">
                    <h2 className="text-lg font-semibold text-gray-800 mb-4">🎨 Advanced Widget Builder</h2>
                    <p className="text-gray-600 mb-4">Fine-tune widget configuration with advanced options:</p>
                    <ul className="list-disc list-inside space-y-2 text-sm text-gray-700 mb-4">
                      <li>Custom data source mapping</li>
                      <li>Advanced color schemes and themes</li>
                      <li>Conditional visibility rules</li>
                      <li>Custom refresh intervals</li>
                      <li>Cache and performance tuning</li>
                    </ul>
                    <button
                      onClick={() => {
                        setEditingWidget(null);
                        setIsEditorOpen(true);
                      }}
                      className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium"
                    >
                      Advanced Widget Builder
                    </button>
                  </div>
                }
                toggleLabel="Show advanced options"
                persistKey="pro.showAdvancedBuilder"
              />

              {/* AI Assistant */}
              <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-lg font-semibold text-gray-800 mb-4">💬 AI Analyst</h2>
                <p className="text-gray-600 mb-4">Ask questions about your dashboard and data.</p>
                <AskAnalyst />
              </div>
            </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};
