import React, { useState, useEffect, useCallback } from "react";

interface ColumnMapping {
  id: number;
  org_id: string;
  provider_connection_id?: string;
  mapping_name: string;
  column_mapping: Record<string, string>;
  created_at: string;
  updated_at: string;
}

interface MappingManagerProps {
  orgId: string;
  onEditMapping: (mapping: ColumnMapping) => void;
}

export const MappingManager: React.FC<MappingManagerProps> = ({
  orgId: _orgId,
  onEditMapping,
}) => {
  const [mappings, setMappings] = useState<ColumnMapping[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirmationId, setDeleteConfirmationId] = useState<
    number | null
  >(null);

  const fetchMappings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/mappings");
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to fetch mappings");
      }
      const data: ColumnMapping[] = await response.json();
      setMappings(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Error fetching mappings:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMappings();
  }, [fetchMappings]);

  const handleDeleteMapping = useCallback(async (id: number) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/mappings/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to delete mapping");
      }

      setMappings(prev => prev.filter(mapping => mapping.id !== id));
      setDeleteConfirmationId(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
      console.error("Error deleting mapping:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  if (isLoading) {
    return (
      <div className="py-8 text-center text-gray-500">Loading mappings...</div>
    );
  }

  if (error) {
    return (
      <div className="py-8 text-center text-red-500" role="alert">
        Error: {error}
      </div>
    );
  }

  if (mappings.length === 0) {
    return (
      <div className="py-8 text-center text-gray-500">
        No column mappings found. Start by creating a new one.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg font-semibold text-gray-800">
        Existing Column Mappings
      </h3>
      <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white shadow-sm">
        {mappings.map(mapping => (
          <li
            key={mapping.id}
            className="flex items-center justify-between p-4"
          >
            <div>
              <p className="font-medium text-gray-900">
                {mapping.mapping_name}
              </p>
              <p className="text-sm text-gray-500">
                {Object.keys(mapping.column_mapping).length} columns mapped
              </p>
              <p className="text-xs text-gray-400">
                Last updated:{" "}
                {new Date(mapping.updated_at).toLocaleDateString()}
              </p>
            </div>
            <div className="flex space-x-2">
              <button
                onClick={() => onEditMapping(mapping)}
                className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
              >
                Edit
              </button>
              {deleteConfirmationId === mapping.id ? (
                <button
                  onClick={() => handleDeleteMapping(mapping.id)}
                  className="inline-flex items-center rounded-md border border-red-300 bg-red-500 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  onClick={() => setDeleteConfirmationId(mapping.id)}
                  className="inline-flex items-center rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-red-700 shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
                >
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
