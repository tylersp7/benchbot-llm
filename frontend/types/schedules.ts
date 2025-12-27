// Type definitions for scheduled report exports

/** Supported export formats */
export type ExportFormat = 'pdf' | 'xlsx' | 'pptx' | 'csv';

/** Schedule frequency options */
export type ScheduleFrequency = 'daily' | 'weekly' | 'monthly';

/** Export history status */
export type ExportStatus = 'pending' | 'generating' | 'sent' | 'failed';

/**
 * Report schedule configuration
 * Defines when and how automated reports are generated and delivered
 */
export interface ReportSchedule {
  id: string;
  org_id: string;
  /** User-friendly name (e.g., "Weekly Performance Report") */
  name: string | null;
  frequency: ScheduleFrequency;
  /** 0-6 (Sun-Sat) for weekly schedules */
  day_of_week: number | null;
  /** 1-31 for monthly schedules */
  day_of_month: number | null;
  /** Time in HH:MM format (24-hour) */
  time_of_day: string;
  /** IANA timezone (e.g., 'America/New_York', 'UTC') */
  timezone: string;
  /** Email addresses to send report to */
  recipients: string[];
  format: ExportFormat;
  is_active: boolean;
  last_sent_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Form data for creating/editing a schedule
 */
export interface ReportScheduleFormData {
  name: string;
  frequency: ScheduleFrequency;
  day_of_week?: number;
  day_of_month?: number;
  time_of_day: string;
  timezone: string;
  recipients: string[];
  format: ExportFormat;
  is_active: boolean;
}

/**
 * Export history record
 * Tracks all report exports (scheduled and manual)
 */
export interface ExportHistoryRecord {
  id: string;
  org_id: string;
  /** NULL for manual exports */
  schedule_id: string | null;
  /** Associated report if applicable */
  report_id: string | null;
  format: ExportFormat;
  recipients: string[];
  status: ExportStatus;
  error_message: string | null;
  /** File size in bytes */
  file_size_bytes: number | null;
  sent_at: string | null;
  created_at: string;
  /** Computed: associated schedule name if available */
  schedule_name?: string;
}

/**
 * API response for listing schedules
 */
export interface SchedulesListResponse {
  schedules: ReportSchedule[];
  total: number;
}

/**
 * API response for listing export history
 */
export interface ExportHistoryListResponse {
  exports: ExportHistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
}

/**
 * Schedule validation errors
 */
export interface ScheduleValidationErrors {
  name?: string;
  frequency?: string;
  day_of_week?: string;
  day_of_month?: string;
  time_of_day?: string;
  timezone?: string;
  recipients?: string;
  format?: string;
}

/**
 * Common timezones for dropdown
 */
export const COMMON_TIMEZONES = [
  { value: 'UTC', label: 'UTC' },
  { value: 'America/New_York', label: 'Eastern Time (ET)' },
  { value: 'America/Chicago', label: 'Central Time (CT)' },
  { value: 'America/Denver', label: 'Mountain Time (MT)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (PT)' },
  { value: 'America/Phoenix', label: 'Arizona (no DST)' },
  { value: 'Europe/London', label: 'London (GMT/BST)' },
  { value: 'Europe/Paris', label: 'Central European (CET)' },
  { value: 'Europe/Berlin', label: 'Berlin (CET)' },
  { value: 'Asia/Tokyo', label: 'Japan (JST)' },
  { value: 'Asia/Shanghai', label: 'China (CST)' },
  { value: 'Asia/Singapore', label: 'Singapore (SGT)' },
  { value: 'Australia/Sydney', label: 'Sydney (AEST/AEDT)' },
] as const;

/**
 * Days of week for weekly schedule selector
 */
export const DAYS_OF_WEEK = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
] as const;

/**
 * Format display names and icons
 */
export const FORMAT_OPTIONS = [
  { value: 'pdf' as const, label: 'PDF Report', icon: '📄' },
  { value: 'xlsx' as const, label: 'Excel Spreadsheet', icon: '📊' },
  { value: 'pptx' as const, label: 'PowerPoint Presentation', icon: '📽️' },
  { value: 'csv' as const, label: 'CSV Data', icon: '📋' },
] as const;
