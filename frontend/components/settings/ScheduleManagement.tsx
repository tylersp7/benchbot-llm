"use client";

import React, { useState, useEffect, useCallback } from "react";
import type {
  ReportSchedule,
  ReportScheduleFormData,
  ScheduleFrequency,
  ExportFormat,
} from "@/types/schedules";
import {
  COMMON_TIMEZONES,
  DAYS_OF_WEEK,
  FORMAT_OPTIONS,
} from "@/types/schedules";

// Status badge component
const StatusBadge = ({ active }: { active: boolean }) => (
  <span
    className={`rounded px-2 py-1 text-xs font-medium ${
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
    <span className={`rounded px-2 py-1 text-xs font-medium ${colors[format]}`}>
      {format.toUpperCase()}
    </span>
  );
};

// Frequency description
const getFrequencyDescription = (schedule: ReportSchedule): string => {
  const time = schedule.time_of_day || "09:00";
  const tz =
    COMMON_TIMEZONES.find(t => t.value === schedule.timezone)?.label ||
    schedule.timezone;

  switch (schedule.frequency) {
    case "daily":
      return `Daily at ${time} ${tz}`;
    case "weekly":
      const day =
        DAYS_OF_WEEK.find(d => d.value === schedule.day_of_week)?.label ||
        "Sunday";
      return `Every ${day} at ${time} ${tz}`;
    case "monthly":
      const suffix =
        schedule.day_of_month === 1
          ? "st"
          : schedule.day_of_month === 2
            ? "nd"
            : schedule.day_of_month === 3
              ? "rd"
              : "th";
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
            <span key={i} className="text-sm text-gray-600">
              {email}
            </span>
          ))}
          {schedule.recipients.length > 2 && (
            <span className="text-sm text-gray-400">
              +{schedule.recipients.length - 2} more
            </span>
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
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            {schedule.is_active ? "Pause" : "Resume"}
          </button>
          <button
            onClick={() => onEdit(schedule)}
            className="text-sm text-gray-600 hover:text-gray-800"
          >
            Edit
          </button>
          <button
            onClick={() => onDelete(schedule)}
            className="text-sm text-red-600 hover:text-red-800"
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
      setError(err instanceof Error ? err.message : "Failed to save schedule");
    } finally {
      setIsSaving(false);
    }
  };

  const addRecipient = () => {
    const email = recipientInput.trim();
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      if (!formData.recipients.includes(email)) {
        setFormData({
          ...formData,
          recipients: [...formData.recipients, email],
        });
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50">
      <div className="m-4 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white">
        <div className="border-b p-6">
          <h2 className="text-xl font-semibold text-gray-900">
            {schedule ? "Edit Schedule" : "Create New Schedule"}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Name */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Schedule Name
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              className="w-full rounded-lg border px-3 py-2"
              placeholder="Weekly Performance Report"
            />
          </div>

          {/* Frequency */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Frequency
            </label>
            <select
              value={formData.frequency}
              onChange={e =>
                setFormData({
                  ...formData,
                  frequency: e.target.value as ScheduleFrequency,
                })
              }
              className="w-full rounded-lg border px-3 py-2"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>

          {/* Day of Week (for weekly) */}
          {formData.frequency === "weekly" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Day of Week
              </label>
              <select
                value={formData.day_of_week}
                onChange={e =>
                  setFormData({
                    ...formData,
                    day_of_week: parseInt(e.target.value),
                  })
                }
                className="w-full rounded-lg border px-3 py-2"
              >
                {DAYS_OF_WEEK.map(day => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Day of Month (for monthly) */}
          {formData.frequency === "monthly" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Day of Month
              </label>
              <select
                value={formData.day_of_month}
                onChange={e =>
                  setFormData({
                    ...formData,
                    day_of_month: parseInt(e.target.value),
                  })
                }
                className="w-full rounded-lg border px-3 py-2"
              >
                {Array.from({ length: 28 }, (_, i) => i + 1).map(day => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500">
                Note: Days 29-31 will be skipped for shorter months
              </p>
            </div>
          )}

          {/* Time and Timezone */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Time
              </label>
              <input
                type="time"
                value={formData.time_of_day}
                onChange={e =>
                  setFormData({ ...formData, time_of_day: e.target.value })
                }
                className="w-full rounded-lg border px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Timezone
              </label>
              <select
                value={formData.timezone}
                onChange={e =>
                  setFormData({ ...formData, timezone: e.target.value })
                }
                className="w-full rounded-lg border px-3 py-2"
              >
                {COMMON_TIMEZONES.map(tz => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Format */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Report Format
            </label>
            <div className="grid grid-cols-2 gap-2">
              {FORMAT_OPTIONS.map(opt => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 ${
                    formData.format === opt.value
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-200"
                  }`}
                >
                  <input
                    type="radio"
                    name="format"
                    value={opt.value}
                    checked={formData.format === opt.value}
                    onChange={e =>
                      setFormData({
                        ...formData,
                        format: e.target.value as ExportFormat,
                      })
                    }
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
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Recipients
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={recipientInput}
                onChange={e => setRecipientInput(e.target.value)}
                onKeyDown={e =>
                  e.key === "Enter" && (e.preventDefault(), addRecipient())
                }
                className="flex-1 rounded-lg border px-3 py-2"
                placeholder="email@example.com"
              />
              <button
                type="button"
                onClick={addRecipient}
                className="rounded-lg bg-gray-100 px-4 py-2 text-gray-700 hover:bg-gray-200"
              >
                Add
              </button>
            </div>
            {formData.recipients.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {formData.recipients.map(email => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1 rounded bg-gray-100 px-2 py-1 text-sm"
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
              onChange={e =>
                setFormData({ ...formData, is_active: e.target.checked })
              }
              className="h-4 w-4 rounded border-gray-300"
            />
            <label htmlFor="is_active" className="text-sm text-gray-700">
              Enable this schedule
            </label>
          </div>

          {/* Actions */}
          <div className="flex gap-3 border-t pt-4">
            <button
              type="submit"
              disabled={isSaving}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isSaving
                ? "Saving..."
                : schedule
                  ? "Update Schedule"
                  : "Create Schedule"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-gray-200 px-4 py-2 text-gray-700 hover:bg-gray-300"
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
  const [editingSchedule, setEditingSchedule] = useState<ReportSchedule | null>(
    null
  );
  const [showCreateForm, setShowCreateForm] = useState(false);

  const fetchSchedules = useCallback(async () => {
    try {
      const response = await fetch("/api/schedules");
      if (!response.ok) throw new Error("Failed to fetch schedules");
      const data = await response.json();
      setSchedules(data.schedules || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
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
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    }
  };

  const handleDelete = async (schedule: ReportSchedule) => {
    if (!confirm(`Delete schedule "${schedule.name || "this schedule"}"?`))
      return;
    try {
      const response = await fetch(`/api/schedules?id=${schedule.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Failed to delete schedule");
      setSuccess("Schedule deleted");
      await fetchSchedules();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred"
      );
    }
  };

  if (isLoading) {
    return (
      <div className="rounded-lg border bg-white p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />
        <p className="mt-4 text-gray-500">Loading schedules...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-lg border bg-white">
        <div className="border-b p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">
                Scheduled Reports
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                Automatically send reports to your team on a schedule.
              </p>
            </div>
            <button
              onClick={() => setShowCreateForm(true)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700"
            >
              Create Schedule
            </button>
          </div>
        </div>

        {/* Messages */}
        {error && (
          <div className="mx-6 mt-4 flex justify-between rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <span>{error}</span>
            <button
              onClick={() => setError(null)}
              className="text-red-500 hover:text-red-700"
            >
              Dismiss
            </button>
          </div>
        )}
        {success && (
          <div className="mx-6 mt-4 flex justify-between rounded border border-green-200 bg-green-50 p-3 text-sm text-green-700">
            <span>{success}</span>
            <button
              onClick={() => setSuccess(null)}
              className="text-green-500 hover:text-green-700"
            >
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
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Schedule
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Recipients
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Format
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Last Sent
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium uppercase text-gray-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {schedules.map(schedule => (
                  <ScheduleRow
                    key={schedule.id}
                    schedule={schedule}
                    onEdit={s => setEditingSchedule(s)}
                    onToggle={handleToggle}
                    onDelete={handleDelete}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-8 text-center text-gray-500">
            <div className="mb-2 text-4xl">📬</div>
            <p>No scheduled reports yet.</p>
            <p className="mt-1 text-sm">
              Create your first schedule to automatically send reports.
            </p>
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
