"use client";

import React, { useState, useEffect, useCallback } from "react";
import type {
  ReportSchedule,
  ReportScheduleFormData,
  ScheduleFrequency,
  ExportFormat,
} from "@/types/schedules";
import { COMMON_TIMEZONES, DAYS_OF_WEEK, FORMAT_OPTIONS } from "@/types/schedules";

// Status badge component
const StatusBadge = ({ active }: { active: boolean }) => (
  <span
    className={`px-2 py-1 rounded text-xs font-medium ${
      active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
    }`}
  >
    {active ? "Active" : "Paused"}
  </span>
);

// Format badge component
const FormatBadge = ({ format }: { format: ExportFormat }) => {
  const colors: Record<ExportFormat, string> = {
    pdf: "bg-red-100 text-red-700",
    xlsx: "bg-green-100 text-green-700",
    pptx: "bg-orange-100 text-orange-700",
    csv: "bg-blue-100 text-blue-700",
  };
  return (
    <span className={`px-2 py-1 rounded text-xs font-medium ${colors[format]}`}>
      {format.toUpperCase()}
    </span>
  );
};

// Frequency description
const getFrequencyDescription = (schedule: ReportSchedule): string => {
  const time = schedule.time_of_day || "09:00";
  const tz = COMMON_TIMEZONES.find(t => t.value === schedule.timezone)?.label || schedule.timezone;

  switch (schedule.frequency) {
    case "daily":
      return `Daily at ${time} ${tz}`;
    case "weekly":
      const day = DAYS_OF_WEEK.find(d => d.value === schedule.day_of_week)?.label || "Sunday";
      return `Every ${day} at ${time} ${tz}`;
    case "monthly":
      const suffix = schedule.day_of_month === 1 ? "st" :
        schedule.day_of_month === 2 ? "nd" :
          schedule.day_of_month === 3 ? "rd" : "th";
      return `${schedule.day_of_month}${suffix} of month at ${time} ${tz}`;
    default:
      return "Unknown schedule";
  }
};

// Schedule row component
const ScheduleRow = ({
  schedule,
  onEdit,
  onToggle,
  onDelete,
}: {
  schedule: ReportSchedule;
  onEdit: (schedule: ReportSchedule) => void;
  onToggle: (schedule: ReportSchedule) => void;
  onDelete: (schedule: ReportSchedule) => void;
}) => {
  return (
    <tr className="hover:bg-gray-50">
      <td className="px-4 py-4">
        <div>
          <div className="font-medium text-gray-900">
            {schedule.name || `${schedule.frequency} Report`}
          </div>
          <div className="text-sm text-gray-500">
            {getFrequencyDescription(schedule)}
          </div>
        </div>
      </td>
      <td className="px-4 py-4">
        <div className="flex flex-wrap gap-1">
          {schedule.recipients.slice(0, 2).map((email, i) => (
            <span key={i} className="text-sm text-gray-600">{email}</span>
          ))}
          {schedule.recipients.length > 2 && (
            <span className="text-sm text-gray-400">+{schedule.recipients.length - 2} more</span>
          )}
        </div>
      </td>
      <td className="px-4 py-4">
        <FormatBadge format={schedule.format} />
      </td>
      <td className="px-4 py-4">
        <StatusBadge active={schedule.is_active} />
      </td>
      <td className="px-4 py-4 text-sm text-gray-500">
        {schedule.last_sent_at
          ? new Date(schedule.last_sent_at).toLocaleDateString()
          : "Never"}
      </td>
      <td className="px-4 py-4">
        <div className="flex gap-2">
          <button
            onClick={() => onToggle(schedule)}
            className="text-blue-600 hover:text-blue-800 text-sm"
          >
            {schedule.is_active ? "Pause" : "Resume"}
          </button>
          <button
            onClick={() => onEdit(schedule)}
            className="text-gray-600 hover:text-gray-800 text-sm"
          >
            Edit
          </button>
          <button
            onClick={() => onDelete(schedule)}
            className="text-red-600 hover:text-red-800 text-sm"
          >
            Delete
          </button>
        </div>
      </td>
    </tr>
  );
};

// Schedule form modal
const ScheduleFormModal = ({
  schedule,
  onSave,
  onClose,
}: {
  schedule: ReportSchedule | null;
  onSave: (data: ReportScheduleFormData) => Promise<void>;
  onClose: () => void;
}) => {
  const [formData, setFormData] = useState<ReportScheduleFormData>({
    name: schedule?.name || "",
    frequency: schedule?.frequency || "weekly",
    day_of_week: schedule?.day_of_week ?? 1,
    day_of_month: schedule?.day_of_month ?? 1,
    time_of_day: schedule?.time_of_day || "09:00",
    timezone: schedule?.timezone || "America/New_York",
    recipients: schedule?.recipients || [],
    format: schedule?.format || "pdf",
    is_active: schedule?.is_active ?? true,
  });
  const [recipientInput, setRecipientInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (formData.recipients.length === 0) {
      setError("At least one recipient is required");
      return;
    }

    setIsSaving(true);
    try {
      await onSave(formData);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save schedule');
    } finally {
      setIsSaving(false);
    }
  };

  const addRecipient = () => {
    const email = recipientInput.trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (!formData.recipients.includes(email)) {
        setFormData({ ...formData, recipients: [...formData.recipients, email] });
      }
      setRecipientInput("");
    }
  };

  const removeRecipient = (email: string) => {
    setFormData({
      ...formData,
      recipients: formData.recipients.filter(r => r !== email),
    });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto m-4">
        <div className="p-6 border-b">
          <h2 className="text-xl font-semibold text-gray-900">
            {schedule ? "Edit Schedule" : "Create New Schedule"}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Schedule Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg"
              placeholder="Weekly Performance Report"
            />
          </div>

          {/* Frequency */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Frequency
            </label>
            <select
              value={formData.frequency}
              onChange={(e) => setFormData({ ...formData, frequency: e.target.value as ScheduleFrequency })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          {/* Day of Week (for weekly) */}
          {formData.frequency === "weekly" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Day of Week
              </label>
              <select
                value={formData.day_of_week}
                onChange={(e) => setFormData({ ...formData, day_of_week: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg"
              >
                {DAYS_OF_WEEK.map((day) => (
                  <option key={day.value} value={day.value}>{day.label}</option>
                ))}
              </select>
            </div>
          )}

          {/* Day of Month (for monthly) */}
          {formData.frequency === "monthly" && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Day of Month
              </label>
              <select
                value={formData.day_of_month}
                onChange={(e) => setFormData({ ...formData, day_of_month: parseInt(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg"
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map((day) => (
                  <option key={day} value={day}>{day}</option>
                ))}
              </select>
              <p className="text-xs text-gray-500 mt-1">
                Note: Days 29-31 will be skipped for shorter months
              </p>
            </div>
          )}

          {/* Time and Timezone */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Time
              </label>
              <input
                type="time"
                value={formData.time_of_day}
                onChange={(e) => setFormData({ ...formData, time_of_day: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Timezone
              </label>
              <select
                value={formData.timezone}
                onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>{tz.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Format */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Report Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {FORMAT_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-2 p-3 border rounded-lg cursor-pointer ${
                    formData.format === opt.value ? "border-blue-500 bg-blue-50" : "border-gray-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="format"
                    value={opt.value}
                    checked={formData.format === opt.value}
                    onChange={(e) => setFormData({ ...formData, format: e.target.value as ExportFormat })}
                    className="sr-only"
                  />
                  <span>{opt.icon}</span>
                  <span className="text-sm">{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Recipients */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Recipients
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={recipientInput}
                onChange={(e) => setRecipientInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addRecipient())}
                className="flex-1 px-3 py-2 border rounded-lg"
                placeholder="email@example.com"
              />
              <button
                type="button"
                onClick={addRecipient}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
              >
                Add
              </button>
            </div>
            {formData.recipients.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {formData.recipients.map((email) => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 rounded text-sm"
                  >
                    {email}
                    <button
                      type="button"
                      onClick={() => removeRecipient(email)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      x
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Active toggle */}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="is_active"
              checked={formData.is_active}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="w-4 h-4 rounded border-gray-300"
            />
            <label htmlFor="is_active" className="text-sm text-gray-700">
              Enable this schedule
            </label>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {isSaving ? "Saving..." : schedule ? "Update Schedule" : "Create Schedule"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// Main component
export const ScheduleManagement = () => {
  const [schedules, setSchedules] = useState<ReportSchedule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingSchedule, setEditingSchedule] = useState<ReportSchedule | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const fetchSchedules = useCallback(async () => {
    try {
      const response = await fetch("/api/schedules");
      if (!response.ok) throw new Error("Failed to fetch schedules");
      const data = await response.json();
      setSchedules(data.schedules || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  const handleCreate = async (data: ReportScheduleFormData) => {
    const response = await fetch("/api/schedules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to create schedule");
    }
    setSuccess("Schedule created successfully");
    await fetchSchedules();
  };

  const handleUpdate = async (data: ReportScheduleFormData) => {
    if (!editingSchedule) return;
    const response = await fetch(`/api/schedules?id=${editingSchedule.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Failed to update schedule");
    }
    setSuccess("Schedule updated successfully");
    await fetchSchedules();
  };

  const handleToggle = async (schedule: ReportSchedule) => {
    try {
      const response = await fetch(`/api/schedules?id=${schedule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !schedule.is_active }),
      });
      if (!response.ok) throw new Error("Failed to toggle schedule");
      setSuccess(`Schedule ${schedule.is_active ? "paused" : "resumed"}`);
      await fetchSchedules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    }
  };

  const handleDelete = async (schedule: ReportSchedule) => {
    if (!confirm(`Delete schedule "${schedule.name || 'this schedule'}"?`)) return;
    try {
      const response = await fetch(`/api/schedules?id=${schedule.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete schedule");
      setSuccess("Schedule deleted");
      await fetchSchedules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred');
    }
  };

  if (isLoading) {
    return (
      <div className="bg-white rounded-lg border p-8 text-center">
        <div className="animate-spin h-8 w-8 border-2 border-blue-600 border-t-transparent rounded-full mx-auto" />
        <p className="text-gray-500 mt-4">Loading schedules...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-lg border">
        <div className="p-6 border-b">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Scheduled Reports</h2>
              <p className="text-sm text-gray-500 mt-1">
                Automatically send reports to your team on a schedule.
              </p>
            </div>
            <button
              onClick={() => setShowCreateForm(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
            >
              Create Schedule
            </button>
          </div>
        </div>

        {/* Messages */}
        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
              Dismiss
            </button>
          </div>
        )}
        {success && (
          <div className="mx-6 mt-4 p-3 bg-green-50 border border-green-200 rounded text-green-700 text-sm flex justify-between">
            <span>{success}</span>
            <button onClick={() => setSuccess(null)} className="text-green-500 hover:text-green-700">
              Dismiss
            </button>
          </div>
        )}

        {/* Schedules Table */}
        {schedules.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Schedule
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Recipients
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Format
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Last Sent
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {schedules.map((schedule) => (
                  <ScheduleRow
                    key={schedule.id}
                    schedule={schedule}
                    onEdit={(s) => setEditingSchedule(s)}
                    onToggle={handleToggle}
                    onDelete={handleDelete}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-gray-500">
            <div className="text-4xl mb-2">📬</div>
            <p>No scheduled reports yet.</p>
            <p className="text-sm mt-1">Create your first schedule to automatically send reports.</p>
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      {(showCreateForm || editingSchedule) && (
        <ScheduleFormModal
          schedule={editingSchedule}
          onSave={editingSchedule ? handleUpdate : handleCreate}
          onClose={() => {
            setShowCreateForm(false);
            setEditingSchedule(null);
          }}
        />
      )}
    </div>
  );
};

export default ScheduleManagement;
