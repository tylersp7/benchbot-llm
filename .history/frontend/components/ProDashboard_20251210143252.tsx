"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { CustomWidgetRenderer } from "@/components/CustomWidgetRenderer";
import { WidgetLibrary } from "@/components/WidgetLibrary";
import { WidgetEditor } from "@/components/WidgetEditor";
import { GeographicMap } from "@/components/widgets/GeographicMap";
import type { WidgetType } from "@/components/WidgetTypeSelector";
import type { WidgetConfig } from "@/components/WidgetConfigurator";
import { AskAnalyst } from "@/components/ai/AskAnalyst";
import type { DashboardConfig } from '../pages/api/dashboard/auto-generate'; // Use the shared type

// Import Phase 1 components for consistency
import { PlatformComparisonGrid } from '@/components/simplified/PlatformComparisonCard';
import { EnhancedGeoMap } from '@/components/EnhancedGeoMap';
import { ProgressiveDisclosure } from '@/components/ProgressiveDisclosure';
import { WidgetGallery, DEFAULT_ESSENTIALS_WIDGETS } from '@/components/simplified/WidgetGallery';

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

export const ProDashboard = () => {
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]); // Existing custom widgets
  const [widgetPositions, setWidgetPositions] = useState<Record<number, WidgetPosition>>({});
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingWidget, setEditingWidget] = useState<DashboardWidget | null>(null);
  const [editMode, setEditMode] = useState<boolean>(false);
  const [showGallery, setShowGallery] = useState<boolean>(false);
  const [selectedWidgets, setSelectedWidgets] = useState<number[]>([]);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [resizingWidget, setResizingWidget] = useState<number | null>(null);
  const dragDataRef = useRef<{ widgetId: number; startX: number; startY: number } | null>(null);

  // This should be replaced with the actual org ID from the user's session
  const orgId = "org_placeholder";

  const fetchDashboardConfig = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/dashboard/config");
      if (!response.ok) {
        throw new Error("Failed to fetch dashboard configuration");
      }
      const data = await response.json();
      setDashboardConfig(data.config);
      
      // Fetch widget positions from localStorage or server
      const savedPositions = localStorage.getItem(`dashboard_positions_${orgId}`);
      if (savedPositions) {
        setWidgetPositions(JSON.parse(savedPositions));
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, [orgId]);

  const saveWidgetPositions = useCallback(async (positions: Record<number, WidgetPosition>) => {
    setIsSaving(true);
    try {
      // Save to localStorage for quick persistence
      localStorage.setItem(`dashboard_positions_${orgId}`, JSON.stringify(positions));
      
      // Also save to server for persistence across devices
      const response = await fetch("/api/dashboard/widgets/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          org_id: orgId,
          positions: Object.entries(positions).map(([widgetId, pos]) => ({
            widget_id: parseInt(widgetId),
            ...pos,
          })),
        }),
      });
      
      if (!response.ok) {
        console.warn("Failed to save widget positions to server");
      }
      
      setWidgetPositions(positions);
    } catch (err: any) {
      console.error("Error saving widget positions:", err);
    } finally {
      setIsSaving(false);
    }
  }, [orgId]);

  const handleWidgetDragStart = useCallback((widgetId: number, e: React.MouseEvent) => {
    if (!editMode) return;
    dragDataRef.current = {
      widgetId,
      startX: e.clientX,
      startY: e.clientY,
    };
  }, [editMode]);

  const handleWidgetDragEnd = useCallback(() => {
    dragDataRef.current = null;
  }, []);

  const handleWidgetResize = useCallback((widgetId: number, newWidth: number, newHeight: number) => {
    if (!editMode) return;
    
    const newPositions = {
      ...widgetPositions,
      [widgetId]: {
        ...(widgetPositions[widgetId] || { row: 0, col: 0 }),
        width: newWidth,
        height: newHeight,
      },
    };
    
    saveWidgetPositions(newPositions);
  }, [editMode, widgetPositions, saveWidgetPositions]);

  const handleAddWidget = useCallback((widgetId: string) => {
    const numId = parseInt(widgetId);
    if (!selectedWidgets.includes(numId)) {
      setSelectedWidgets([...selectedWidgets, numId]);
    }
  }, [selectedWidgets]);

  const handleRemoveWidget = useCallback((widgetId: number) => {
    setSelectedWidgets(selectedWidgets.filter(id => id !== widgetId));
    const newPositions = { ...widgetPositions };
    delete newPositions[widgetId];
    saveWidgetPositions(newPositions);
  }, [selectedWidgets, widgetPositions, saveWidgetPositions]);

  const handleExportDashboard = useCallback(() => {
    const dashboardData = {
      config: dashboardConfig,
      positions: widgetPositions,
      widgets: widgets,
      timestamp: new Date().toISOString(),
    };
    
    const element = document.createElement("a");
    element.setAttribute("href", `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(dashboardData, null, 2))}`);
    element.setAttribute("download", `dashboard_${orgId}_${Date.now()}.json`);
    element.style.display = "none";
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  }, [dashboardConfig, widgetPositions, widgets, orgId]);

  const handleShareDashboard = useCallback(() => {
    const shareUrl = `${window.location.origin}/dashboard?config=${btoa(JSON.stringify(widgetPositions))}`;
    
    if (navigator.share) {
      navigator.share({
        title: "Pro Dashboard Configuration",
        text: "Check out my dashboard setup!",
        url: shareUrl,
      }).catch(err => console.error("Share failed:", err));
    } else {
      // Fallback: copy to clipboard
      navigator.clipboard.writeText(shareUrl);
      alert("Dashboard URL copied to clipboard!");
    }
  }, [widgetPositions]);

  useEffect(() => {
    fetchDashboardConfig();
  }, [fetchDashboardConfig]);

  const handleWidgetSaved = () => {
    setIsEditorOpen(false);
    setEditingWidget(null);
    fetchDashboardConfig(); // Refresh the dashboard config
  };

  const handleEditWidget = (widget: DashboardWidget) => {
    setEditingWidget(widget);
    setIsEditorOpen(true);
  };

  if (isLoading) {
    return (
      <div className="p-8 bg-gray-50 min-h-screen flex items-center justify-center">
        <p>Loading Pro Dashboard...</p>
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
        <p>No dashboard configuration found. Please complete onboarding.</p>
      </div>
    );
  }

  // Render widgets based on dashboardConfig
  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Pro Dashboard</h1>
          <button
            onClick={() => {
              setEditingWidget(null);
              setIsEditorOpen(true);
            }}
            className="inline-flex items-center rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700"
          >
            Create New Widget
          </button>
        </div>

        {isEditorOpen ? (
          <div className="mb-8">
            <WidgetEditor
              orgId={orgId}
              onWidgetSaved={handleWidgetSaved}
              onCancel={() => setIsEditorOpen(false)}
            />
          </div>
        ) : (
          <>
            {/* Dynamically render widgets based on dashboardConfig */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {dashboardConfig.widgets.map((widgetDef) => {
                // Here, you would map widgetDef.id to an actual component
                // For now, we'll use CustomWidgetRenderer for a generic display
                // In a real app, you'd have a registry of components per id
                if (widgetDef.id === 'geo_map') {
                  return (
                    <div key={widgetDef.id} className="col-span-full">
                      <GeographicMap />
                    </div>
                  );
                }
                // Fallback for other widgets
                return (
                  <div key={widgetDef.id} className="bg-white p-6 rounded-lg shadow">
                    <h3 className="font-semibold text-gray-800">{widgetDef.id.replace(/_/g, ' ').toUpperCase()}</h3>
                    <p className="text-sm text-gray-600">Widget content for {widgetDef.id} (Dynamic)</p>
                  </div>
                );
              })}
            </div>

            {/* This WidgetLibrary might need to be refactored to work with auto-generated configs */}
            <div className="mt-12">
              <WidgetLibrary orgId={orgId} onEditWidget={handleEditWidget} />
            </div>

            <div className="mt-12">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">AI Analyst</h2>
              <AskAnalyst />
            </div>

          </>
        )}
      </div>
    </div>
  );
};
