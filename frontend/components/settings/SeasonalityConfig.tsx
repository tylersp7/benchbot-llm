"use client";

import React, { useState, useEffect } from "react";
import { useOrganization } from "@clerk/nextjs";

interface SeasonalEvent {
  id?: string;
  name: string;
  startDate: string;
  endDate: string;
  impactFactor: number;
  impact: "very_high" | "high" | "moderate" | "low";
  category: string;
  recurring: boolean;
  enabled: boolean;
}

const IMPACT_OPTIONS = [
  { value: "very_high", label: "Very High", color: "bg-purple-100 text-purple-700" },
  { value: "high", label: "High", color: "bg-blue-100 text-blue-700" },
  { value: "moderate", label: "Moderate", color: "bg-amber-100 text-amber-700" },
  { value: "low", label: "Low", color: "bg-gray-100 text-gray-700" },
];

const CATEGORY_OPTIONS = [
  { value: "holiday", label: "Holiday" },
  { value: "retail_peak", label: "Retail Peak" },
  { value: "seasonal", label: "Seasonal Pattern" },
  { value: "industry", label: "Industry-Specific" },
  { value: "custom", label: "Custom" },
];

const EventRow = ({
  event,
  onUpdate,
  onDelete,
  isEditing,
  onEdit,
  onCancelEdit,
}: {
  event: SeasonalEvent;
  onUpdate: (event: SeasonalEvent) => void;
  onDelete: (id: string) => void;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
}) => {
  const [editedEvent, setEditedEvent] = useState(event);

  useEffect(() => {
    setEditedEvent(event);
  }, [event]);

  const impactConfig = IMPACT_OPTIONS.find((o) => o.value === event.impact);
  const factorLabel =
    event.impactFactor > 1
      ? `+${((event.impactFactor - 1) * 100).toFixed(0)}%`
      : event.impactFactor < 1
        ? `-${((1 - event.impactFactor) * 100).toFixed(0)}%`
        : "0%";

  if (isEditing) {
    return (
      <tr className="bg-blue-50">
        <td className="px-4 py-3">
          <input
            type="text"
            value={editedEvent.name}
            onChange={(e) => setEditedEvent({ ...editedEvent, name: e.target.value })}
            className="w-full px-2 py-1 border rounded text-sm"
          />
        </td>
        <td className="px-4 py-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={editedEvent.startDate}
              onChange={(e) => setEditedEvent({ ...editedEvent, startDate: e.target.value })}
              className="w-20 px-2 py-1 border rounded text-sm"
              placeholder="MM-DD"
            />
            <span className="text-gray-500">to</span>
            <input
              type="text"
              value={editedEvent.endDate}
              onChange={(e) => setEditedEvent({ ...editedEvent, endDate: e.target.value })}
              className="w-20 px-2 py-1 border rounded text-sm"
              placeholder="MM-DD"
            />
          </div>
        </td>
        <td className="px-4 py-3">
          <select
            value={editedEvent.category}
            onChange={(e) => setEditedEvent({ ...editedEvent, category: e.target.value })}
            className="w-full px-2 py-1 border rounded text-sm"
          >
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>
        </td>
        <td className="px-4 py-3">
          <select
            value={editedEvent.impact}
            onChange={(e) =>
              setEditedEvent({ ...editedEvent, impact: e.target.value as SeasonalEvent["impact"] })
            }
            className="w-full px-2 py-1 border rounded text-sm"
          >
            {IMPACT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </td>
        <td className="px-4 py-3">
          <input
            type="number"
            step="0.05"
            min="0.1"
            max="3"
            value={editedEvent.impactFactor}
            onChange={(e) =>
              setEditedEvent({ ...editedEvent, impactFactor: parseFloat(e.target.value) })
            }
            className="w-20 px-2 py-1 border rounded text-sm"
          />
        </td>
        <td className="px-4 py-3 text-center">
          <input
            type="checkbox"
            checked={editedEvent.recurring}
            onChange={(e) => setEditedEvent({ ...editedEvent, recurring: e.target.checked })}
            className="h-4 w-4"
          />
        </td>
        <td className="px-4 py-3 text-center">
          <input
            type="checkbox"
            checked={editedEvent.enabled}
            onChange={(e) => setEditedEvent({ ...editedEvent, enabled: e.target.checked })}
            className="h-4 w-4"
          />
        </td>
        <td className="px-4 py-3">
          <div className="flex gap-2">
            <button
              onClick={() => {
                onUpdate(editedEvent);
                onCancelEdit();
              }}
              className="px-2 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700"
            >
              Save
            </button>
            <button
              onClick={onCancelEdit}
              className="px-2 py-1 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300"
            >
              Cancel
            </button>
          </div>
        </td>
      </tr>
    );
  }

  return (
    <tr className={`${event.enabled ? "" : "opacity-50"} hover:bg-gray-50`}>
      <td className="px-4 py-3 font-medium text-gray-900">{event.name}</td>
      <td className="px-4 py-3 text-sm text-gray-600">
        {event.startDate} to {event.endDate}
      </td>
      <td className="px-4 py-3 text-sm text-gray-600 capitalize">
        {event.category.replace("_", " ")}
      </td>
      <td className="px-4 py-3">
        <span className={`px-2 py-1 rounded text-xs font-medium ${impactConfig?.color}`}>
          {impactConfig?.label}
        </span>
      </td>
      <td className="px-4 py-3 text-sm font-medium">
        <span className={event.impactFactor >= 1 ? "text-green-600" : "text-red-600"}>
          {factorLabel}
        </span>
      </td>
      <td className="px-4 py-3 text-center">
        {event.recurring ? (
          <span className="text-green-600">Yes</span>
        ) : (
          <span className="text-gray-400">No</span>
        )}
      </td>
      <td className="px-4 py-3 text-center">
        <input
          type="checkbox"
          checked={event.enabled}
          onChange={(e) => onUpdate({ ...event, enabled: e.target.checked })}
          className="h-4 w-4 cursor-pointer"
        />
      </td>
      <td className="px-4 py-3">
        <div className="flex gap-2">
          <button
            onClick={onEdit}
            className="px-2 py-1 text-blue-600 hover:bg-blue-50 rounded text-sm"
          >
            Edit
          </button>
          <button
            onClick={() => event.id && onDelete(event.id)}
            className="px-2 py-1 text-red-600 hover:bg-red-50 rounded text-sm"
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
};

export const SeasonalityConfig = () => {
  const { organization } = useOrganization();
  const [events, setEvents] = useState<SeasonalEvent[]>([]);
  const [isDefault, setIsDefault] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEvent, setNewEvent] = useState<SeasonalEvent>({
    name: "",
    startDate: "",
    endDate: "",
    impactFactor: 1.1,
    impact: "moderate",
    category: "custom",
    recurring: true,
    enabled: true,
  });

  useEffect(() => {
    if (organization?.id) {
      fetchEvents();
    }
  }, [organization?.id]);

  const fetchEvents = async () => {
    if (!organization?.id) return;
    setIsLoading(true);
    try {
      const response = await fetch(`/api/org/${organization.id}/settings/seasonality`);
      if (!response.ok) throw new Error("Failed to load settings");
      const data = await response.json();
      setEvents(data.events);
      setIsDefault(data.isDefault);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  const saveEvents = async (updatedEvents: SeasonalEvent[]) => {
    if (!organization?.id) return;
    setIsSaving(true);
    try {
      const response = await fetch(`/api/org/${organization.id}/settings/seasonality`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: updatedEvents }),
      });
      if (!response.ok) throw new Error("Failed to save settings");
      setEvents(updatedEvents);
      setIsDefault(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdate = (updatedEvent: SeasonalEvent) => {
    const updatedEvents = events.map((e) => (e.id === updatedEvent.id ? updatedEvent : e));
    saveEvents(updatedEvents);
  };

  const handleDelete = (id: string) => {
    const updatedEvents = events.filter((e) => e.id !== id);
    saveEvents(updatedEvents);
  };

  const handleAdd = () => {
    if (!newEvent.name || !newEvent.startDate || !newEvent.endDate) {
      setError("Please fill in all required fields");
      return;
    }
    const eventWithId = { ...newEvent, id: `custom-${Date.now()}` };
    saveEvents([...events, eventWithId]);
    setNewEvent({
      name: "",
      startDate: "",
      endDate: "",
      impactFactor: 1.1,
      impact: "moderate",
      category: "custom",
      recurring: true,
      enabled: true,
    });
    setShowAddForm(false);
  };

  const handleResetToDefaults = async () => {
    if (!organization?.id) return;
    if (!confirm("Reset all seasonal events to defaults? This will remove any custom events.")) {
      return;
    }
    try {
      await fetch(`/api/org/${organization.id}/settings/seasonality`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: [] }),
      });
      fetchEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    }
  };

  if (isLoading) {
    return (
      <div className="p-6 bg-white rounded-lg border">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border">
      <div className="p-6 border-b">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Holiday & Seasonality Calendar</h2>
            <p className="text-sm text-gray-500 mt-1">
              Configure seasonal events that affect your ad performance. These factors are applied
              to forecasts and recommendations.
            </p>
          </div>
          <div className="flex gap-2">
            {!isDefault && (
              <button
                onClick={handleResetToDefaults}
                className="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded"
              >
                Reset to Defaults
              </button>
            )}
            <button
              onClick={() => setShowAddForm(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
            >
              Add Event
            </button>
          </div>
        </div>
        {isDefault && (
          <div className="mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded text-sm text-amber-700">
            Using default US holiday calendar. Customize events to match your business.
          </div>
        )}
      </div>

      {error && (
        <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
          {error}
          <button onClick={() => setError(null)} className="ml-2 text-red-500 hover:text-red-700">
            Dismiss
          </button>
        </div>
      )}

      {showAddForm && (
        <div className="p-6 bg-blue-50 border-b">
          <h3 className="font-medium text-gray-900 mb-4">Add New Seasonal Event</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Event Name</label>
              <input
                type="text"
                value={newEvent.name}
                onChange={(e) => setNewEvent({ ...newEvent, name: e.target.value })}
                className="w-full px-3 py-2 border rounded"
                placeholder="e.g., Spring Sale"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Start Date</label>
              <input
                type="text"
                value={newEvent.startDate}
                onChange={(e) => setNewEvent({ ...newEvent, startDate: e.target.value })}
                className="w-full px-3 py-2 border rounded"
                placeholder="MM-DD"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">End Date</label>
              <input
                type="text"
                value={newEvent.endDate}
                onChange={(e) => setNewEvent({ ...newEvent, endDate: e.target.value })}
                className="w-full px-3 py-2 border rounded"
                placeholder="MM-DD"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select
                value={newEvent.category}
                onChange={(e) => setNewEvent({ ...newEvent, category: e.target.value })}
                className="w-full px-3 py-2 border rounded"
              >
                {CATEGORY_OPTIONS.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Impact Level</label>
              <select
                value={newEvent.impact}
                onChange={(e) =>
                  setNewEvent({ ...newEvent, impact: e.target.value as SeasonalEvent["impact"] })
                }
                className="w-full px-3 py-2 border rounded"
              >
                {IMPACT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Impact Factor (multiplier)
              </label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="3"
                value={newEvent.impactFactor}
                onChange={(e) =>
                  setNewEvent({ ...newEvent, impactFactor: parseFloat(e.target.value) })
                }
                className="w-full px-3 py-2 border rounded"
              />
              <p className="text-xs text-gray-500 mt-1">1.0 = no change, 1.2 = +20%, 0.8 = -20%</p>
            </div>
            <div className="flex items-end gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={newEvent.recurring}
                  onChange={(e) => setNewEvent({ ...newEvent, recurring: e.target.checked })}
                  className="h-4 w-4"
                />
                <span className="text-sm text-gray-700">Repeats yearly</span>
              </label>
            </div>
            <div className="flex items-end gap-2">
              <button
                onClick={handleAdd}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                Add Event
              </button>
              <button
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Event
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Dates
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Category
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Impact
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Factor
              </th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                Yearly
              </th>
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                Enabled
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {events.map((event) => (
              <EventRow
                key={event.id}
                event={event}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
                isEditing={editingId === event.id}
                onEdit={() => setEditingId(event.id || null)}
                onCancelEdit={() => setEditingId(null)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {isSaving && (
        <div className="p-4 text-center text-sm text-gray-500">Saving changes...</div>
      )}

      <div className="p-4 bg-gray-50 border-t">
        <p className="text-xs text-gray-500">
          Impact factors are multipliers applied to baseline forecasts. A factor of 1.3 means 30%
          higher expected performance during that period. Factors below 1.0 indicate expected
          decreases.
        </p>
      </div>
    </div>
  );
};

export default SeasonalityConfig;
