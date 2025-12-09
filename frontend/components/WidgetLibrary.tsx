import React, { useState, useEffect, useCallback } from "react";

interface DashboardWidget {
  id: number;
  org_id: string;
  widget_name: string;
  widget_type: string;
  config: Record<string, any>;
  created_at: string;
  updated_at: string;
}

interface WidgetLibraryProps {
  orgId: string;
  onEditWidget: (widget: DashboardWidget) => void;
}

export const WidgetLibrary: React.FC<WidgetLibraryProps> = ({ orgId, onEditWidget }) => {
  const [widgets, setWidgets] = useState<DashboardWidget[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<number | null>(null);

  const fetchWidgets = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/widgets");
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to fetch widgets");
      }
      const data: DashboardWidget[] = await response.json();
      setWidgets(data);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
      console.error("Error fetching widgets:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWidgets();
  }, [fetchWidgets]);

  const handleDeleteWidget = useCallback(async (id: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/widgets/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete widget");
      }

      setWidgets((prev) => prev.filter((widget) => widget.id !== id));
      setDeleteConfirmationId(null);
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
      console.error("Error deleting widget:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  if (isLoading) {
    return <div className="text-center py-8 text-gray-500">Loading widget library...</div>;
  }

  if (error) {
    return (
      <div className="text-center py-8 text-red-500" role="alert">
        Error: {error}
      </div>
    );
  }

  if (widgets.length === 0) {
    return (
      <div className="text-center py-8 text-gray-500">
        Your widget library is empty. Create your first custom widget!
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold text-gray-900">Widget Library</h2>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {widgets.map((widget) => (
          <div
            key={widget.id}
            className="rounded-lg border bg-white p-4 shadow-sm flex flex-col justify-between"
          >
            <div>
              <p className="font-medium text-gray-900">{widget.widget_name}</p>
              <p className="text-sm text-gray-500">
                Type: {widget.widget_type.replace("_", " ")}
              </p>
              <p className="text-xs text-gray-400">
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
                  Confirm Delete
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
