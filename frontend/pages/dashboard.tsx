"use client";

import React, { useState, useEffect, useCallback } from "react";
import { CustomWidgetRenderer } from "@/components/CustomWidgetRenderer";
import { WidgetLibrary } from "@/components/WidgetLibrary";
import { WidgetEditor } from "@/components/WidgetEditor";
import type { WidgetType } from "@/components/WidgetTypeSelector";
import type { WidgetConfig } from "@/components/WidgetConfigurator";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: WidgetType;
  config: WidgetConfig;
  created_at: string;
  updated_at: string;
}

const DashboardPage = () => {
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState<boolean>(false);
  const [editingWidget, setEditingWidget] = useState<DashboardWidget | null>(null);

  // This should be replaced with the actual org ID from the user's session
  const orgId = "org_placeholder";

  const fetchWidgets = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/widgets");
      if (!response.ok) {
        throw new Error("Failed to fetch widgets");
      }
      const data = await response.json();
      setWidgets(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWidgets();
  }, [fetchWidgets]);

  const handleWidgetSaved = () => {
    setIsEditorOpen(false);
    setEditingWidget(null);
    fetchWidgets(); // Refresh the widget list
  };

  const handleEditWidget = (widget: DashboardWidget) => {
    setEditingWidget(widget);
    setIsEditorOpen(true);
  };

  return (
    <div className="p-8 bg-gray-50 min-h-screen">
      <div className="max-w-7xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900">My Dashboard</h1>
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
            {isLoading && <p>Loading widgets...</p>}
            {error && <p className="text-red-500">Error: {error}</p>}
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {widgets.map((widget) => (
                <CustomWidgetRenderer key={widget.id} widget={widget} />
              ))}
            </div>

            <div className="mt-12">
              <WidgetLibrary orgId={orgId} onEditWidget={handleEditWidget} />
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default DashboardPage;
