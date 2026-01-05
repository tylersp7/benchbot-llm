import React, { useState, useEffect, useCallback } from "react";
import type { WidgetType } from "./WidgetTypeSelector";
import type { WidgetConfig } from "./WidgetConfigurator";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: WidgetType;
  config: WidgetConfig;
  created_at: string;
  updated_at: string;
}

interface WidgetLibraryProps {
  orgId: string;
  onEditWidget: (widget: DashboardWidget) => void;
  onDeleteWidget?: (id: number) => void;
}

export const WidgetLibrary: React.FC<WidgetLibraryProps> = ({
  orgId: _orgId,
  onEditWidget,
  onDeleteWidget,
}) => {
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<
    number | null
  >(null);

  const fetchWidgets = useCallback(async () => {
    setIsRefreshing(true);
    setError(null);
    try {
      const response = await fetch("/api/widgets");
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to fetch widgets");
      }
      const data: DashboardWidget[] = await response.json();
      setWidgets(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Error fetching widgets:", err);
    } finally {
      setIsRefreshing(false);
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWidgets();
  }, [fetchWidgets]);

  const handleDeleteWidget = useCallback(async (id: number) => {
    setDeletingId(id);
    setError(null);
    try {
      const response = await fetch(`/api/widgets/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete widget");
      }

      setWidgets(prev => prev.filter(widget => widget.id !== id));
      onDeleteWidget?.(id);
      setDeleteConfirmationId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Error deleting widget:", err);
    } finally {
      setDeletingId(null);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="py-8 text-center text-gray-500">
        <span className="mr-2" aria-hidden>
          ⏳
        </span>
        Loading widget library...
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-8 text-center text-red-500" role="alert">
        Error: {error}
      </div>
    );
  }

  if (widgets.length === 0) {
    return (
      <div className="py-8 text-center text-gray-500">
        Your widget library is empty. Create your first custom widget!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-gray-900">Widget Library</h2>
      <div className="flex items-center justify-between text-xs text-gray-600">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 rounded-full ${isRefreshing ? "animate-pulse bg-green-500" : "bg-gray-300"}`}
            aria-hidden
          />
          <span>{isRefreshing ? "Refreshing" : "Idle"}</span>
        </div>
        <button
          className="rounded border border-gray-200 bg-white px-3 py-1 text-gray-700 hover:bg-gray-50"
          onClick={fetchWidgets}
          disabled={isRefreshing}
        >
          <span className="flex items-center gap-1">
            {isRefreshing && (
              <span aria-hidden className="animate-spin">
                ⏳
              </span>
            )}
            Reload
          </span>
        </button>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {widgets.map(widget => (
          <div
            key={widget.id}
            className="flex flex-col justify-between rounded-lg border bg-white p-4 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-gray-900">
                  {widget.widget_name}
                </p>
                <span className="rounded-full border border-gray-200 bg-gray-100 px-2 py-1 text-[11px] text-gray-700">
                  {widget.widget_type.replace("_", " ")}
                </span>
              </div>
              <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                <span aria-hidden>🕒</span>
                Last updated: {new Date(widget.updated_at).toLocaleDateString()}
              </p>
            </div>
            <div className="mt-4 flex space-x-2">
              <button
                onClick={() => onEditWidget(widget)}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
              >
                Edit
              </button>
              {deleteConfirmationId === widget.id ? (
                <button
                  onClick={() => handleDeleteWidget(widget.id)}
                  className="inline-flex items-center rounded-md border border-red-300 bg-red-500 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-600"
                >
                  <span className="flex items-center gap-1">
                    {deletingId === widget.id && (
                      <span aria-hidden className="animate-spin">
                        ⏳
                      </span>
                    )}
                    {deletingId === widget.id
                      ? "Deleting..."
                      : "Confirm Delete"}
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => setDeleteConfirmationId(widget.id)}
                  className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-gray-50"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
