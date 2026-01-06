import React, {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { Toast } from "../components/Toast";
import Head from "next/head";
import dynamic from "next/dynamic";
import Link from "next/link";
import Image from "next/image";
import {
  useUser,
  SignInButton,
  UserButton,
  useOrganization,
} from "@clerk/nextjs";
import { useRouter } from "next/router";
import OrgRequiredModal from "../components/OrgRequiredModal";

const AlertOnboardingModal = dynamic(
  () => import("../components/admin/AlertOnboardingModal"),
  { ssr: false }
);

interface OnboardingCtaProps {
  onboardingComplete: boolean;
}

const OnboardingCta = ({ onboardingComplete }: OnboardingCtaProps) => {
  if (onboardingComplete) return null;

  return (
    <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">New to FunnelLIFT?</p>
          <p>Run the onboarding to auto-generate your dashboard config.</p>
        </div>
        <Link
          href="/onboarding"
          className="rounded bg-primary-brand px-3 py-2 text-white shadow hover:bg-primary-brand-dark"
        >
          Start onboarding
        </Link>
      </div>
    </div>
  );
};

// Lazy load markdown renderer and components to reduce initial bundle size
const ReactMarkdown = dynamic(() => import("react-markdown"), {
  loading: () => <div className="h-48 animate-pulse rounded bg-gray-100"></div>,
});
type RemarkGfmPlugin = typeof import("remark-gfm").default;
import {
  HOMEPAGE_HERO,
  HOW_IT_WORKS_CARDS,
  COMPARISON_POINTS,
  HEALTH_CHECK_CTA,
} from "../lib/copy";
import type { JobEntry } from "../components/JobActivity";
import { useJobPoll } from "../hooks/useJobPoll";
import { DataSourceSyncButton } from "../components/DataSourceSyncButton";
// Lazy load heavy components to reduce initial bundle size
const SpendChangeAnalysis = dynamic(
  () => import("../components/SpendChangeAnalysis"),
  {
    loading: () => (
      <div className="h-32 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const ClientCharts = dynamic(() => import("../components/ClientCharts"), {
  loading: () => <div className="h-64 animate-pulse rounded bg-gray-200"></div>,
});

const PDFGenerator = dynamic(() => import("../components/PDFGenerator"), {
  loading: () => <div className="h-12 animate-pulse rounded bg-gray-200"></div>,
});

const CSVExporter = dynamic(() => import("../components/CSVExporter"), {
  loading: () => <div className="h-12 animate-pulse rounded bg-gray-200"></div>,
});

const ExcelExporter = dynamic(() => import("../components/ExcelExporter"), {
  loading: () => <div className="h-12 animate-pulse rounded bg-gray-200"></div>,
});

const PowerPointExporter = dynamic(
  () => import("../components/PowerPointExporter"),
  {
    loading: () => (
      <div className="h-12 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const ScheduleReportModal = dynamic(
  () => import("../components/ScheduleReportModal"),
  {
    ssr: false,
  }
);

const ExcelSettingsModal = dynamic(
  () => import("../components/ExcelSettingsModal"),
  {
    ssr: false,
  }
);

const SimplifiedDashboard = dynamic(
  () =>
    import("../components/SimplifiedDashboard").then(
      module => module.SimplifiedDashboard
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-64 animate-pulse rounded bg-gray-100" />
    ),
  }
);

const ReportComparison = dynamic(
  () => import("../components/ReportComparison"),
  {
    loading: () => (
      <div className="h-64 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const IntegrationsModal = dynamic(
  () => import("../components/IntegrationsModal"),
  {
    ssr: false,
  }
);

const ForecastingInsights = dynamic(
  () =>
    import("../components/ForecastingInsights").then(mod => ({
      default: mod.ForecastingInsights,
    })),
  {
    loading: () => (
      <div className="h-48 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const GlobalReadinessBanner = dynamic(
  () => import("../components/GlobalReadinessBanner"),
  {
    loading: () => (
      <div className="h-16 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const ZeroLeadGuidanceCallout = dynamic(
  () => import("../components/ZeroLeadGuidance"),
  {
    loading: () => (
      <div className="h-24 animate-pulse rounded border border-amber-200 bg-amber-50"></div>
    ),
  }
);

const DisclaimerCallout = dynamic(
  () => import("../components/DisclaimerCallout"),
  {
    loading: () => (
      <div className="h-20 animate-pulse rounded bg-gray-200"></div>
    ),
  }
);

const SalesFAQ = dynamic(() => import("../components/SalesFAQ"), {
  loading: () => <div className="h-48 animate-pulse rounded bg-gray-200"></div>,
});

const MetricTable = dynamic(() => import("../components/MetricTable"), {
  loading: () => <div className="h-48 animate-pulse rounded bg-gray-200"></div>,
});

const DataWarnings = dynamic(() => import("../components/DataWarnings"), {
  loading: () => <div className="h-20 animate-pulse rounded bg-gray-100"></div>,
});

const ReliabilityWarnings = dynamic(
  () => import("../components/ReliabilityWarnings"),
  {
    loading: () => (
      <div className="h-20 animate-pulse rounded bg-gray-100"></div>
    ),
  }
);

const ConfidenceInsights = dynamic(
  () => import("../components/ConfidenceInsights"),
  {
    loading: () => (
      <div className="h-24 animate-pulse rounded bg-gray-100"></div>
    ),
  }
);

const QualityFlags = dynamic(() => import("../components/QualityFlags"), {
  loading: () => <div className="h-24 animate-pulse rounded bg-gray-100"></div>,
});

const JobActivity = dynamic(() => import("../components/JobActivity"), {
  loading: () => <div className="h-32 animate-pulse rounded bg-gray-100"></div>,
});

import { isObject, isValidCSVRow, safeJsonParse } from "../lib/type-guards";
import type { ClientReportV2, BrandingSettings } from "../lib/report-dto";
import type { Source } from "../lib/external/types";
import type { CSVRow } from "../lib/type-guards";

// Local type matching ClientReportV2.external.signals structure
type ReportExternalSignal = {
  source: string;
  metric: string;
  label: string;
  value: number | null;
  changeWk?: number | null;
  changeYr?: number | null;
  reliability?: string;
};
import { FOOTER_DISCLAIMER } from "../lib/copy";
import { track } from "../lib/analytics";

interface DebugInfo {
  status: number;
  url: string;
  body: string;
}

interface ErrorDetail {
  error_code?: string;
  message?: string;
  suggestions?: string[];
}

interface SyncResultPayload {
  source: string;
  inserted: number;
  error?: string;
}

interface SyncStatusPayload {
  attempted: boolean;
  results?: SyncResultPayload[];
  error?: string;
}

interface ReportApiResponse {
  report?: ClientReportV2;
  rawData?: CSVRow[];
  detail?: ErrorDetail;
  sync_status?: SyncStatusPayload;
  [key: string]: unknown;
}

type HistoryRun = {
  runId: string;
  source: Source;
  annotations: string[];
  signals: ReportExternalSignal[];
};

type ReportHistoryItem = {
  id: string;
  createdAt: string;
  clientSlug: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  baseConfidence: number | null;
  adjustedConfidence: number | null;
  dto: ClientReportV2;
  externalRuns: HistoryRun[];
};

const isMetricEntry = (
  value: unknown
): value is ClientReportV2["high_level"][number] => {
  if (!isObject(value)) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.label === "string" &&
    typeof entry.current === "number" &&
    typeof entry.previous === "number"
  );
};

const isClientReport = (value: unknown): value is ClientReportV2 => {
  if (!isObject(value)) return false;
  const report = value as Record<string, unknown>;
  const dates = report.period_dates;

  const hasValidDates =
    !dates ||
    (isObject(dates) &&
      (dates as Record<string, unknown>).current !== undefined &&
      typeof (dates as Record<string, unknown>).current === "string");

  const highLevel = report.high_level;

  return (
    typeof report.client_name === "string" &&
    typeof report.period_label === "string" &&
    hasValidDates &&
    Array.isArray(highLevel) &&
    highLevel.every(isMetricEntry)
  );
};

const isCsvRowArray = (value: unknown): value is CSVRow[] =>
  Array.isArray(value) && value.every(isValidCSVRow);

const isErrorDetail = (value: unknown): value is ErrorDetail => {
  if (!isObject(value)) return false;
  const detail = value as Record<string, unknown>;
  return (
    (detail.error_code === undefined ||
      typeof detail.error_code === "string") &&
    (detail.message === undefined || typeof detail.message === "string") &&
    (detail.suggestions === undefined ||
      (Array.isArray(detail.suggestions) &&
        detail.suggestions.every(item => typeof item === "string")))
  );
};

const isSyncResultPayload = (value: unknown): value is SyncResultPayload => {
  if (!isObject(value)) return false;
  const result = value as Record<string, unknown>;
  return (
    typeof result.source === "string" &&
    typeof result.inserted === "number" &&
    (result.error === undefined || typeof result.error === "string")
  );
};

const isSyncStatusPayload = (value: unknown): value is SyncStatusPayload => {
  if (!isObject(value)) return false;
  const status = value as Record<string, unknown>;
  return (
    typeof status.attempted === "boolean" &&
    (status.error === undefined || typeof status.error === "string") &&
    (status.results === undefined ||
      (Array.isArray(status.results) &&
        status.results.every(isSyncResultPayload)))
  );
};

const isReportApiResponse = (value: unknown): value is ReportApiResponse => {
  if (!isObject(value)) return false;
  const candidate = value as Record<string, unknown>;

  if (candidate.report !== undefined && !isClientReport(candidate.report)) {
    return false;
  }

  if (candidate.rawData !== undefined && !isCsvRowArray(candidate.rawData)) {
    return false;
  }

  if (candidate.detail !== undefined && !isErrorDetail(candidate.detail)) {
    return false;
  }

  if (
    candidate.sync_status !== undefined &&
    !isSyncStatusPayload(candidate.sync_status)
  ) {
    return false;
  }

  // allow summaries/logs passthrough without strict validation
  return true;
};

// Helper function to generate markdown from structured report data
function generateMarkdownFromReport(report: ClientReportV2): string {
  const lines: string[] = [];
  const unreliableMetrics = new Set(
    (report.high_level ?? [])
      .filter(metric => metric.reliability && !metric.reliability.isReliable)
      .map(metric => metric.label.toLowerCase())
  );
  const referencesUnreliableMetric = (
    content?: string | string[] | null
  ): boolean => {
    if (!content || unreliableMetrics.size === 0) return false;
    const values = Array.isArray(content) ? content : [content];
    return values.some(entry => {
      const normalized = entry.toLowerCase();
      return Array.from(unreliableMetrics).some(metric =>
        normalized.includes(metric)
      );
    });
  };

  // Title and header
  lines.push(`# FunnelLIFT AI Report for ${report.client_name}`);
  lines.push("");
  lines.push(`**Period:** ${report.period_label}`);

  if (report.period_dates) {
    lines.push(`**Current Period:** ${report.period_dates.current}`);
    lines.push(`**Previous Period:** ${report.period_dates.previous}`);
  }

  if (report.timezone) {
    lines.push(`**Timezone:** ${report.timezone}`);
  }

  if (report.data_freshness) {
    lines.push(`*${report.data_freshness}*`);
  }

  lines.push("");

  // Data warnings section
  if (report.data_warnings && report.data_warnings.length > 0) {
    lines.push("## ⚠️ Data Quality Warnings");
    lines.push("");
    report.data_warnings.forEach(warning => {
      const severity = warning.severity ?? "low";
      const emoji =
        severity === "high" ? "🔴" : severity === "medium" ? "🟡" : "🟢";
      lines.push(`${emoji} **${warning.message}**`);
      if (warning.affected_metrics?.length) {
        lines.push(`   *Affects: ${warning.affected_metrics.join(", ")}*`);
      }
    });
    lines.push("");
  }

  if (report.globalWarnings && report.globalWarnings.length > 0) {
    lines.push("## 🛡️ Data Reliability Notices");
    lines.push("");
    report.globalWarnings.forEach(warning => {
      const icon =
        warning.level === "critical"
          ? "⛔"
          : warning.level === "caution"
            ? "⚠️"
            : "ℹ️";
      lines.push(`${icon} **${warning.message}** _(code: ${warning.code})_`);
    });
    lines.push("");
  }

  // Executive Summary
  if (report.interpretation) {
    lines.push("## Executive Summary");
    lines.push("");
    lines.push(report.interpretation);
    lines.push("");
  }

  if (report.confidence_summary) {
    lines.push("## Confidence Insights");
    lines.push("");
    lines.push(
      `Base confidence: ${
        report.confidence_summary.base_score ??
        report.confidence_summary.average_score ??
        "N/A"
      }%`
    );
    lines.push(
      `Adjusted confidence: ${
        report.confidence_summary.adjusted_score ??
        report.confidence_summary.average_score ??
        "N/A"
      }%`
    );
    if (
      report.confidence_summary.reasons &&
      report.confidence_summary.reasons.length > 0
    ) {
      report.confidence_summary.reasons.forEach(reason =>
        lines.push(`- ${reason}`)
      );
    }
    lines.push("");
  }

  if (report.data_quality_flags && report.data_quality_flags.length > 0) {
    lines.push("## Data Quality Flags");
    lines.push("");
    report.data_quality_flags.forEach(flag => {
      lines.push(
        `- ${flag.severity.toUpperCase()} (${flag.scope}${flag.metric ? ` · ${flag.metric}` : ""}): ${flag.reason}`
      );
    });
    lines.push("");
  }

  // Spend change analysis
  if (report.spend_change_analysis && report.spend_change_analysis.length > 0) {
    lines.push("## 💡 Why Spend Changed");
    lines.push("");
    report.spend_change_analysis.forEach(reason => {
      const emoji =
        reason.likelihood === "confirmed"
          ? "✅"
          : reason.likelihood === "likely"
            ? "🔵"
            : "⚪";
      lines.push(`${emoji} **${reason.reason}** (${reason.likelihood})`);
      if (reason.details) {
        lines.push(`   *${reason.details}*`);
      }
    });
    lines.push("");
  }

  if (report.recommendations && report.recommendations.length > 0) {
    lines.push("## 🚀 Strategic Recommendations");
    lines.push("");
    report.recommendations.forEach((rec, index) => {
      const baseTitle =
        rec.title || rec.actions?.[0] || `Recommendation ${index + 1}`;
      const horizonSuffix = rec.horizon ? ` (${rec.horizon})` : "";
      const needsTag =
        referencesUnreliableMetric(baseTitle) ||
        referencesUnreliableMetric(rec.success_metric) ||
        referencesUnreliableMetric(rec.actions);
      const titleLine = `${index + 1}. ${baseTitle}${horizonSuffix}${
        needsTag && !baseTitle.toLowerCase().includes("data reliability: low")
          ? " (data reliability: low)"
          : ""
      }`;
      lines.push(titleLine);
      (rec.actions ?? []).forEach(action => lines.push(`   - ${action}`));
      if (rec.success_metric) {
        lines.push(`   *Success Metric:* ${rec.success_metric}`);
      }
      if (typeof rec.confidence === "number") {
        const normalized =
          rec.confidence > 1 ? rec.confidence : rec.confidence * 100;
        lines.push(`   *Confidence:* ${normalized.toFixed(0)}%`);
      }
    });
    lines.push("");
  }

  if (
    report.external &&
    report.external.signals &&
    report.external.signals.length > 0
  ) {
    lines.push("## 🌐 External Signals Snapshot");
    lines.push("");
    lines.push(`Week ending ${report.external.weekEnd}`);
    if (report.external.annotations && report.external.annotations.length > 0) {
      report.external.annotations.forEach(note => lines.push(`- ${note}`));
      lines.push("");
    }
    const groupedBySource = new Map<string, typeof report.external.signals>();
    report.external.signals.forEach(signal => {
      const source = signal.source || "external";
      const current = groupedBySource.get(source) ?? [];
      current.push(signal);
      groupedBySource.set(source, current);
    });
    groupedBySource.forEach((signals, source) => {
      lines.push(`### ${source.toUpperCase()}`);
      signals.forEach(signal => {
        const parts = [
          `${signal.label}: ${signal.value === null || signal.value === undefined ? "N/A" : (signal.value * 100).toFixed(1) + "%"}`,
        ];
        if (signal.changeWk !== null && signal.changeWk !== undefined) {
          parts.push(`WoW ${(signal.changeWk * 100).toFixed(1)}%`);
        }
        if (signal.changeYr !== null && signal.changeYr !== undefined) {
          parts.push(`YoY ${(signal.changeYr * 100).toFixed(1)}%`);
        }
        lines.push(`- ${parts.join(" • ")}`);
      });
      lines.push("");
    });
  }

  // Charts placeholder
  lines.push("## 📊 Performance Charts");
  lines.push("");
  lines.push("*Interactive charts are displayed above this section.*");
  lines.push("");

  // Analyst notes
  if (report.analyst_notes) {
    lines.push("## 📝 Analyst Notes");
    lines.push("");
    lines.push(report.analyst_notes);
    lines.push("");
  }

  return lines.join("\n");
}

const _RANK_OPTIONS = [
  { value: "spend", label: "Spend (desc)" },
  { value: "conversions", label: "Conversions (desc)" },
  { value: "leads", label: "Leads (desc)" },
  { value: "clicks", label: "Clicks (desc)" },
  { value: "impressions", label: "Impressions (desc)" },
  { value: "ctr", label: "CTR (desc)" },
  { value: "cvr", label: "CVR (desc)" },
  { value: "cpl", label: "CPL (asc)" },
  { value: "cpa", label: "CPA (asc)" },
];

/**
 * Unified FunnelLIFT AI Homepage
 *
 * REASONING:
 * Combines landing page marketing with full upload functionality
 * for seamless user experience from discovery to report generation.
 *
 * DESIGN DECISIONS:
 * - Progressive disclosure: Landing → Upload → Report → Downloads
 * - Preserves all advanced features from upload page
 * - Maintains performance with dynamic imports
 * - Single page experience with conditional sections
 * - API key validation and purchase flow integrated
 */

export default function UnifiedHomepage() {
  // Clerk authentication
  const { isSignedIn, user, isLoaded } = useUser();
  const { organization } = useOrganization();
  const router = useRouter();

  // Landing page state
  const [showDemo, setShowDemo] = useState(false);

  // Upload functionality state (from upload.tsx) - unused but preserved for future use
  const [file, _setFile] = useState<File | null>(null);
  const [_topChannels, _setTopChannels] = useState<number>(3);
  const [_rankBy, _setRankBy] = useState<string>("spend");
  const [analystNotes, _setAnalystNotes] = useState<string>("");
  const [syncSources, setSyncSources] = useState<string[]>([]);
  const [connectorStatuses, setConnectorStatuses] = useState<
    Record<string, string>
  >({});
  const [dataSourceStatus, setDataSourceStatus] = useState<
    { sourceType: string; status: string }[]
  >([]);
  const [_syncLogs, setSyncLogs] = useState<
    Array<{
      org_provider_connection_id: string;
      event_type: string;
      details: Record<string, unknown> | null;
      timestamp: string;
    }>
  >([]);
  const [_connectorToast, setConnectorToast] = useState<{
    text: string;
    kind: "success" | "error";
  } | null>(null);
  const [_dirty, setDirty] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    text: string;
    kind: "success" | "error";
    linkText?: string;
    linkHref?: string;
  } | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const syncMessageTimer = useRef<NodeJS.Timeout | null>(null);
  const [_mapResolution, _setMapResolution] = useState<"regions" | "states">(
    "states"
  );
  const [_geoPrefix, _setGeoPrefix] = useState<string>("");
  const [_loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<string | null>(null); // markdown
  const [remarkGfm, setRemarkGfm] = useState<RemarkGfmPlugin | null>(null);
  const [debug, setDebug] = useState<DebugInfo | null>(null);
  const [_uploadProgress, setUploadProgress] = useState<number>(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [reportData, setReportData] = useState<ClientReportV2 | null>(null); // Full enhanced report data
  const [rawData, setRawData] = useState<CSVRow[]>([]); // Raw CSV data for charts
  const [reportHistory, setReportHistory] = useState<ReportHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(
    null
  );
  const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  type ConnectorSummary = {
    source: string;
    lastEventAt?: string | null;
    lastErrorMessage?: string | null;
    retryHint?: string | null;
    requiredFields?: string[];
  };
  const [connectorSummaries, setConnectorSummaries] = useState<
    ConnectorSummary[]
  >([]);
  const [_normalizedCoverage, setNormalizedCoverage] = useState<{
    channels: string[];
    metrics: string[];
  }>({
    channels: [],
    metrics: [],
  });
  const [jobActivity, setJobActivity] = useState<JobEntry[]>([]);
  const [jobError, setJobError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const { data: jobStatusData, done: jobPollingDone } = useJobPoll(activeJobId);
  const simplifiedMode = process.env.NEXT_PUBLIC_SMB_DASHBOARD === "1";

  const [brandingSettings, setBrandingSettings] = useState<BrandingSettings>({
    logo_url: null,
    brand_primary_color: null,
  });
  const [onboardingComplete, setOnboardingComplete] = useState(false);

  useEffect(() => {
    if (!summary || remarkGfm) {
      return;
    }
    let active = true;
    import("remark-gfm")
      .then(module => {
        if (active) {
          setRemarkGfm(() => module.default ?? module);
        }
      })
      .catch(() => {
        // Ignore markdown enhancer load failures; fall back to basic rendering.
      });
    return () => {
      active = false;
    };
  }, [summary, remarkGfm]);

  // Fetch branding settings
  useEffect(() => {
    if (!isSignedIn || !organization?.id || !isLoaded) return;

    const fetchBrandingSettings = async () => {
      try {
        const response = await fetch(
          `/api/org/${organization.id}/settings/branding`
        );
        if (response.ok) {
          const data = await response.json();
          setBrandingSettings(data);
        } else {
          console.error(
            "Failed to fetch branding settings:",
            response.statusText
          );
        }
      } catch (error) {
        console.error("Error fetching branding settings:", error);
      }
    };
    fetchBrandingSettings();
  }, [isSignedIn, organization?.id, isLoaded]);

  // Check onboarding completion status
  useEffect(() => {
    if (!isSignedIn || !isLoaded) {
      setOnboardingComplete(false);
      return;
    }

    const checkOnboardingStatus = async () => {
      try {
        const response = await fetch("/api/onboarding/answers");
        if (response.ok) {
          const data = await response.json();
          // If data exists and has answers, onboarding is complete
          setOnboardingComplete(Boolean(data.data));
        }
      } catch (error) {
        console.error("Error checking onboarding status:", error);
      }
    };
    checkOnboardingStatus();
  }, [isSignedIn, isLoaded]);

  // Fetch data source status (only when signed in)
  useEffect(() => {
    if (!isSignedIn || !isLoaded) return;

    const fetchStatus = async () => {
      try {
        const res = await fetch("/api/data-sources/status");
        if (!res.ok) return;
        const json = await res.json();
        setDataSourceStatus(json.dataSources ?? []);
        setSyncLogs(json.logs ?? []);
        setConnectorSummaries(json.summaries ?? []);
        const statuses: Record<string, string> = {};
        (json.dataSources ?? []).forEach(
          (ds: { sourceType: string; status: string }) => {
            statuses[ds.sourceType] = ds.status;
          }
        );
        setConnectorStatuses(statuses);
        if (json.normalizedCoverage) {
          setNormalizedCoverage({
            channels: json.normalizedCoverage.channels ?? [],
            metrics: json.normalizedCoverage.metrics ?? [],
          });
        }
        if (Array.isArray(json.summaries)) {
          const anyError = json.summaries.find(
            (s: ConnectorSummary) => s.lastErrorMessage
          );
          if (anyError) {
            setSyncMessage({
              text: `Some connectors need attention (e.g., ${anyError.source}).`,
              kind: "error",
              linkText: "Fix connections",
              linkHref: "/onboarding?step=2",
            });
          }
        }
      } catch {
        // ignore
      }
    };
    fetchStatus();
  }, [isSignedIn, isLoaded]);

  useEffect(() => {
    if (!router.isReady) return;
    const connector = Array.isArray(router.query.connector)
      ? router.query.connector[0]
      : router.query.connector;
    const status = Array.isArray(router.query.status)
      ? router.query.status[0]
      : router.query.status;
    if (connector && status) {
      setConnectorToast({
        text:
          status === "connected"
            ? `${connector} connected successfully`
            : `Failed to connect ${connector}. Please retry from the Connectors page.`,
        kind: status === "connected" ? "success" : "error",
      });
      const timer = setTimeout(() => setConnectorToast(null), 3000);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [router.isReady, router.query.connector, router.query.status]);
  // Forecasting options
  const [enableForecasting, _setEnableForecasting] = useState<boolean>(true);
  const [industry, _setIndustry] = useState<string>("b2b_saas");

  // UI State for progressive disclosure
  // Show landing page by default for unauthenticated users, upload for signed-in users
  const [currentSection, setCurrentSection] = useState<
    "landing" | "upload" | "results"
  >("landing");

  // Organization required modal state
  const [showOrgModal, setShowOrgModal] = useState(false);

  // Alert onboarding modal state
  const [showAlertOnboarding, setShowAlertOnboarding] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showExcelSettings, setShowExcelSettings] = useState(false);
  const [showIntegrations, setShowIntegrations] = useState(false);

  // Switch to upload section when user signs in
  // DISABLED: Alert onboarding modal temporarily disabled until forecast alerts are updated
  // useEffect(() => {
  //   if (typeof window !== "undefined" && organization) {
  //     const completed = localStorage.getItem("benchbot_alert_onboarding_complete");
  //     if (!completed && !showOrgModal) {
  //       // Small delay to avoid showing immediately with org modal
  //       const timer = setTimeout(() => {
  //         setShowAlertOnboarding(true);
  //       }, 500);
  //       return () => clearTimeout(timer);
  //     }
  //   }
  // }, [organization, showOrgModal]);

  // Switch to upload section when user signs in
  useEffect(() => {
    if (isSignedIn && isLoaded && currentSection === "landing") {
      setCurrentSection("upload");
    }
  }, [isSignedIn, isLoaded, currentSection]);

  // Reset to landing section when user signs out
  useEffect(() => {
    if (!isSignedIn && isLoaded && currentSection !== "landing") {
      setCurrentSection("landing");
    }
  }, [isSignedIn, isLoaded, currentSection]);

  // Track landing page view for analytics
  useEffect(() => {
    if (!isSignedIn && isLoaded && currentSection === "landing") {
      track("landing_page_viewed", {});
    }
  }, [isSignedIn, isLoaded, currentSection]);

  // Track dashboard view for analytics
  useEffect(() => {
    if (isSignedIn && isLoaded && currentSection === "upload") {
      track("dashboard_viewed", {});
    }
  }, [isSignedIn, isLoaded, currentSection]);

  const fetchReportHistory = useCallback(async () => {
    if (!isSignedIn || !isLoaded) {
      if (!isSignedIn) {
        setReportHistory([]);
        setSelectedHistoryId(null);
      }
      return;
    }

    try {
      setHistoryLoading(true);
      setHistoryError(null);
      const response = await fetch(`/api/reports/history?limit=8`);
      if (!response.ok) {
        const message = await response.text();
        throw new Error(
          message || `Request failed with status ${response.status}`
        );
      }
      const payload = (await response.json()) as {
        history?: ReportHistoryItem[];
        error?: string;
      };
      if (payload.history) {
        const historyItems = payload.history;
        setReportHistory(historyItems);
        setSelectedHistoryId(prev => {
          const currentId = reportData?.report_id ?? null;
          if (currentId && historyItems.some(entry => entry.id === currentId)) {
            return currentId;
          }
          if (prev && historyItems.some(entry => entry.id === prev)) {
            return prev;
          }
          return historyItems[0]?.id ?? null;
        });
      } else if (payload.error) {
        setHistoryError(payload.error);
        setReportHistory([]);
      } else {
        setReportHistory([]);
      }
    } catch (error) {
      setHistoryError(
        error instanceof Error ? error.message : "Unable to load report history"
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [isSignedIn, isLoaded, reportData?.report_id]);

  const fetchJobActivity = useCallback(async () => {
    if (!isSignedIn || !isLoaded) {
      if (!isSignedIn) {
        setJobActivity([]);
      }
      return;
    }

    try {
      setJobError(null);
      const response = await fetch(`/api/jobs/recent?limit=6`);
      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }
      const payload = (await response.json()) as {
        jobs?: JobEntry[];
        error?: string;
      };
      if (payload.jobs) {
        setJobActivity(payload.jobs);
      } else if (payload.error) {
        setJobError(payload.error);
      }
    } catch (error) {
      setJobError(
        error instanceof Error ? error.message : "Unable to load job ledger"
      );
    }
  }, [isSignedIn, isLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setReportHistory([]);
      setSelectedHistoryId(null);
      setJobActivity([]);
      return;
    }
    fetchReportHistory();
    fetchJobActivity();
  }, [isLoaded, isSignedIn, fetchReportHistory, fetchJobActivity]);

  useEffect(() => {
    if (!isLoaded) return;
    setShowOrgModal(isSignedIn && !organization);
  }, [organization, isLoaded, isSignedIn]);

  const fetchConnectorStatus = useCallback(async () => {
    if (!isLoaded || !isSignedIn) return;
    try {
      const res = await fetch("/api/data-sources/status");
      if (!res.ok) return;
      const body = await res.json();
      const connected = (body.dataSources ?? [])
        .filter(
          (item: { status: string }) =>
            item.status === "connected" || item.status === "pending"
        )
        .map((item: { sourceType: string }) => item.sourceType);
      setSyncSources(connected);
      const statusMap: Record<string, string> = {};
      (body.dataSources ?? []).forEach(
        (item: { sourceType: string; status: string }) => {
          statusMap[item.sourceType] = item.status;
        }
      );
      setConnectorStatuses(statusMap);
      setDirty(false);
    } catch {
      // ignore errors
    }
  }, [isLoaded, isSignedIn]);

  useEffect(() => {
    void fetchConnectorStatus();
  }, [fetchConnectorStatus]);

  useEffect(() => {
    return () => {
      if (syncMessageTimer.current) {
        clearTimeout(syncMessageTimer.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeJobId && jobPollingDone) {
      fetchJobActivity();
      setActiveJobId(null);
    }
  }, [activeJobId, jobPollingDone, fetchJobActivity]);

  const handleLoadSnapshot = useCallback(
    (entry: ReportHistoryItem) => {
      setReportData(entry.dto);
      setSummary(generateMarkdownFromReport(entry.dto));
      setRawData([]);
      setSelectedHistoryId(entry.id);
      setCurrentSection("results");
    },
    [setReportData, setSummary, setRawData, setCurrentSection]
  );

  const handleGenerateFromDB = async () => {
    setActiveJobId(null);
    setLoading(true);
    setSummary(null);
    setDebug(null);
    setErrors([]);
    setReportData(null);
    setRawData([]);

    try {
      const res = await fetch("/api/generate-report-db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: organization?.name || "Organization",
          enable_forecasting: true,
          industry,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to generate dashboard");
      }

      if (data.report) {
        setReportData(data.report);
        if (data.report.report_id) {
          setSelectedHistoryId(data.report.report_id);
        }
        setSummary(generateMarkdownFromReport(data.report));
        // Only switch to results section if we have report data
        setCurrentSection("results");
        fetchReportHistory();
      } else {
        // No report data - stay on upload section with error message
        setErrors([
          "No data available. Please ensure your data sources are connected and have data.",
        ]);
      }

      if (data.rawData) {
        setRawData(data.rawData);
      }
    } catch (e) {
      console.error(e);
      setErrors([
        e instanceof Error ? e.message : "Error generating dashboard",
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Enhanced upload handler from upload.tsx (unused - preserved for future use)
  const _handleUpload = async () => {
    if (!file) return;

    setActiveJobId(null);
    track("csv_upload_started", {
      fileName: file.name,
      bytes: file.size ?? null,
    });

    // Reset state
    setLoading(true);
    setSummary(null);
    setDebug(null);
    setErrors([]);
    setUploadProgress(0);
    setReportData(null);
    setRawData([]);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("client_name", organization?.name || "Organization");
    if (analystNotes) {
      formData.append("analyst_notes", analystNotes);
    }

    // Add forecasting options to form data
    formData.append("enable_forecasting", enableForecasting.toString());
    formData.append("industry", industry);

    try {
      // Use local Vercel API route instead of external backend
      const url = `/api/generate-report`;

      // Simulate upload progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => Math.min(prev + Math.random() * 30, 90));
      }, 200);

      const res = await fetch(url, {
        method: "POST",
        body: formData,
        // Clerk session automatically included in request
      });
      const text = await res.text();

      clearInterval(progressInterval);
      setUploadProgress(100);

      const data = safeJsonParse<ReportApiResponse>(text, isReportApiResponse);

      setDebug({ status: res.status, url, body: text });

      if (!res.ok) {
        const detail = data?.detail;

        // Check for NO_ORGANIZATION error (403 with specific code)
        const errorMsg = typeof data?.error === "string" ? data.error : "";
        if (res.status === 403 && errorMsg.includes("Organization required")) {
          setShowOrgModal(true);
          track("csv_upload_failed", {
            status: res.status,
            reason: "no_organization",
          });
          return;
        }

        if (detail?.error_code && detail.message) {
          setErrors([detail.message, ...(detail.suggestions ?? [])]);
        } else {
          setErrors([`Error (${res.status}). See Debug below for details.`]);
        }
        track("csv_upload_failed", {
          status: res.status,
          reason: detail?.message ?? "request failed",
        });
        return;
      }

      if (!data) {
        setErrors(["Invalid response format from server"]);
        return;
      }

      // Show sync status from pre-report sync
      if (data?.sync_status?.attempted) {
        const failures = data.sync_status.results?.filter(r => r.error) ?? [];
        const totalInserted =
          data.sync_status.results?.reduce(
            (sum, r) => sum + (r.inserted || 0),
            0
          ) ?? 0;
        const text = failures.length
          ? `Data sync finished with issues (${failures.map(f => f.source).join(", ")}).`
          : `Data sync refreshed ${totalInserted} rows.`;
        setSyncMessage({
          text,
          kind: failures.length ? "error" : "success",
          ...(failures.length
            ? { linkText: "Check data sources", linkHref: "/onboarding?step=2" }
            : {}),
        });
        if (syncMessageTimer.current) {
          clearTimeout(syncMessageTimer.current);
        }
        // Keep error messages visible longer so user can see the link
        syncMessageTimer.current = setTimeout(
          () => setSyncMessage(null),
          failures.length ? 8000 : 3000
        );
      }

      // Handle response data from simplified API with validation
      if (data?.report) {
        setReportData(data.report); // Store enhanced report data
        if (data.report.report_id) {
          setSelectedHistoryId(data.report.report_id);
        }

        track("report_snapshot_succeeded", {
          reportId: data.report.report_id ?? null,
          jobId: data.jobId ?? null,
          periodLabel: data.report.period_label,
        });

        // Generate markdown from structured data for display
        const markdownContent = generateMarkdownFromReport(data.report);
        setSummary(markdownContent);
      }

      // Extract raw data for charts
      if (data?.rawData) {
        setRawData(data.rawData);
      }

      if (data?.jobId && typeof data.jobId === "string") {
        setActiveJobId(data.jobId);
      }

      track("csv_upload_succeeded", {
        rows: data?.rawData ? data.rawData.length : 0,
        jobId: data?.jobId ?? null,
      });

      // Move to results section
      setCurrentSection("results");
      fetchReportHistory();
      fetchJobActivity();
    } catch (e) {
      track("report_snapshot_failed", {
        reason: e instanceof Error ? e.message : "network error",
      });
      console.error(e);
      setErrors([
        "Network error generating report. Please check your connection and try again.",
      ]);
    } finally {
      setLoading(false);
    }
  };

  const currentExternalGroups = useMemo(() => {
    if (!reportData?.external?.signals) {
      return [] as Array<{ source: Source; signals: ReportExternalSignal[] }>;
    }
    const groupMap = new Map<Source, ReportExternalSignal[]>();
    reportData.external.signals.forEach(signal => {
      const key = (signal.source ?? "curated") as Source;
      const existing = groupMap.get(key) ?? [];
      existing.push(signal);
      groupMap.set(key, existing);
    });
    return Array.from(groupMap.entries()).map(([source, signals]) => ({
      source,
      signals,
    }));
  }, [reportData?.external]);

  const formatConfidence = (value: number | null) => {
    if (value === null || value === undefined) return "N/A";
    return `${value}%`;
  };

  const formatIsoDate = (iso: string | null) => {
    if (!iso) return "—";
    const parsed = new Date(iso);
    return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleDateString();
  };

  const hexToRgb = (hex: string) => {
    const bigint = parseInt(hex.slice(1), 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return [r, g, b];
  };

  const rgbToHex = (r: number, g: number, b: number) => {
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  };

  const darkenColor = (hexColor: string, percent: number) => {
    const [r, g, b] = hexToRgb(hexColor);
    const darkenedR = Math.max(0, r - (r * percent) / 100);
    const darkenedG = Math.max(0, g - (g * percent) / 100);
    const darkenedB = Math.max(0, b - (b * percent) / 100);
    return rgbToHex(darkenedR, darkenedG, darkenedB);
  };

  const getGradientColors = (primaryColor: string | null) => {
    if (primaryColor) {
      // For custom brand color, use a gradient from the primary color to a slightly desaturated/lighter version
      // Or a complementary color, depending on design preference.
      // For simplicity, let's mix with white for the 'via' and a slightly darker version for 'to'.
      return {
        from: primaryColor,
        via: `color-mix(in srgb, ${primaryColor}, white 50%)`,
        to: `color-mix(in srgb, ${primaryColor}, black 20%)`,
      };
    }
    // Default gradient colors
    return {
      from: "#EEF2FF", // indigo-50
      via: "#FFFFFF", // white
      to: "#F5F3FF", // purple-50
    };
  };

  const renderComparison = () => {
    if (!showComparison || selectedCompareIds.length !== 2) return null;
    const rA = reportHistory.find(r => r.id === selectedCompareIds[0])?.dto;
    const rB = reportHistory.find(r => r.id === selectedCompareIds[1])?.dto;
    if (!rA || !rB) return null;
    const [older, newer] = [rA, rB].sort(
      (a, b) =>
        new Date(a.created_at || 0).getTime() -
        new Date(b.created_at || 0).getTime()
    );
    return (
      <ReportComparison
        reportA={older}
        reportB={newer}
        onClose={() => setShowComparison(false)}
      />
    );
  };

  useEffect(() => {
    if (isLoaded && isSignedIn) {
      router.replace("/dashboard");
    }
  }, [isLoaded, isSignedIn, router]);

  if (isLoaded && isSignedIn) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
          <p className="text-gray-600">Redirecting to your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Organization Required Modal */}
      <OrgRequiredModal
        isOpen={showOrgModal}
        onOrgCreated={() => {
          // Close org modal and trigger alert onboarding
          setShowOrgModal(false);
          // DISABLED: Alert onboarding modal temporarily disabled until forecast alerts are updated
          // Delay to avoid modal overlap
          // setTimeout(() => {
          //   setShowAlertOnboarding(true);
          // }, 300);
        }}
      />

      {/* Data Sources / Integrations Modal - Available from any section */}
      <IntegrationsModal
        isOpen={showIntegrations}
        onClose={() => setShowIntegrations(false)}
      />

      {/* Alert Onboarding Modal */}
      <AlertOnboardingModal
        isOpen={showAlertOnboarding}
        onClose={() => setShowAlertOnboarding(false)}
        onComplete={() => {
          setShowAlertOnboarding(false);
          track("alert_onboarding_completed");
        }}
      />

      <Head>
        <title>
          FunnelLIFT AI - AI-Powered Ads Forecasting for Smarter Campaigns
        </title>
        <meta
          name="description"
          content="Connect your ad platforms and get AI-powered forecasting and predictive insights for smarter marketing campaigns."
        />
        <link rel="icon" href="/favicon.ico" />
        {brandingSettings.brand_primary_color && (
          <style>{`
            :root {
              --color-brand-primary: ${brandingSettings.brand_primary_color};
              --color-brand-primary-dark: ${darkenColor(brandingSettings.brand_primary_color, 10)};
            }
          `}</style>
        )}
      </Head>

      <div
        className="min-h-screen"
        style={{
          backgroundImage: `linear-gradient(to bottom right, ${getGradientColors(brandingSettings.brand_primary_color).from}, ${getGradientColors(brandingSettings.brand_primary_color).via}, ${getGradientColors(brandingSettings.brand_primary_color).to})`,
        }}
      >
        {/* Header */}
        <header className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {brandingSettings.logo_url ? (
                <Image
                  src={brandingSettings.logo_url}
                  alt={`${organization?.name || "FunnelLIFT AI"} Logo`}
                  className="h-10 w-auto object-contain"
                  width={160}
                  height={40}
                  unoptimized
                />
              ) : (
                <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-indigo-600 to-purple-600"></div>
              )}
              <span className="text-2xl font-bold text-gray-900">
                FunnelLIFT AI
              </span>
            </div>
            <div className="flex items-center gap-3">
              <nav className="hidden items-center space-x-6 md:flex">
                {!isSignedIn && (
                  <button
                    onClick={() => {
                      setShowDemo(true);
                      track("sample_report_viewed", {});
                      // Scroll to sample report section
                      setTimeout(() => {
                        document.getElementById("sample-report")?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }, 100);
                    }}
                    className="text-primary-brand hover:text-primary-brand-dark"
                  >
                    View Sample Report
                  </button>
                )}
                <Link
                  href="/pricing"
                  className="text-primary-brand hover:text-primary-brand-dark"
                >
                  Pricing
                </Link>
                {isSignedIn ? (
                  <UserButton afterSignOutUrl="/">
                    <UserButton.MenuItems>
                      <UserButton.Link
                        label="Onboarding Settings"
                        labelIcon={<span>🚀</span>}
                        href="/onboarding"
                      />
                    </UserButton.MenuItems>
                  </UserButton>
                ) : (
                  <SignInButton mode="modal">
                    <button
                      className="rounded-lg px-5 py-2 text-white transition-all hover:scale-[1.02]"
                      style={{
                        backgroundColor:
                          brandingSettings.brand_primary_color ||
                          "var(--color-brand-primary, #6366F1)",
                      }}
                    >
                      Sign In
                    </button>
                  </SignInButton>
                )}
              </nav>
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-md border border-gray-200 bg-white px-3 py-2 text-gray-700 shadow-sm md:hidden"
                aria-label="Toggle navigation"
                aria-expanded={mobileNavOpen}
                onClick={() => setMobileNavOpen(prev => !prev)}
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d={
                      mobileNavOpen
                        ? "M6 18L18 6M6 6l12 12"
                        : "M4 6h16M4 12h16M4 18h16"
                    }
                  />
                </svg>
              </button>
            </div>
          </div>
          {mobileNavOpen && (
            <div className="mt-4 rounded-lg border border-gray-200 bg-white/90 p-4 shadow-sm md:hidden">
              <div className="flex flex-col gap-3 text-sm text-gray-700">
                {!isSignedIn && (
                  <button
                    onClick={() => {
                      setShowDemo(true);
                      setMobileNavOpen(false);
                      track("sample_report_viewed", {});
                      setTimeout(() => {
                        document.getElementById("sample-report")?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }, 100);
                    }}
                    className="rounded-md border border-gray-200 bg-white px-4 py-2 text-left text-primary-brand"
                  >
                    View Sample Report
                  </button>
                )}
                <Link
                  href="/pricing"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-md border border-gray-200 bg-white px-4 py-2 text-primary-brand"
                >
                  Pricing
                </Link>
                <Link
                  href="/user-guide"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-md border border-gray-200 bg-white px-4 py-2 text-primary-brand"
                >
                  User Guide
                </Link>
                <Link
                  href="/contact"
                  onClick={() => setMobileNavOpen(false)}
                  className="rounded-md border border-gray-200 bg-white px-4 py-2 text-primary-brand"
                >
                  Contact
                </Link>
                {isSignedIn ? (
                  <div className="rounded-md border border-gray-200 bg-white px-4 py-2">
                    <UserButton afterSignOutUrl="/">
                      <UserButton.MenuItems>
                        <UserButton.Link
                          label="Onboarding Settings"
                          labelIcon={<span>🚀</span>}
                          href="/onboarding"
                        />
                      </UserButton.MenuItems>
                    </UserButton>
                  </div>
                ) : (
                  <SignInButton mode="modal">
                    <button
                      className="rounded-md bg-primary-brand px-4 py-2 text-white"
                      onClick={() => setMobileNavOpen(false)}
                    >
                      Sign In
                    </button>
                  </SignInButton>
                )}
              </div>
            </div>
          )}
        </header>

        {isSignedIn && (
          <div className="mx-auto max-w-4xl px-6">
            <OnboardingCta onboardingComplete={onboardingComplete} />
          </div>
        )}

        {/* Landing Section - Show when not signed in */}
        {/* Phase 1B: Outcome-driven messaging for competitive enhancement */}
        {!isSignedIn && isLoaded && currentSection === "landing" && (
          <section className="mx-auto max-w-4xl px-6 py-16">
            {/* Hero Section */}
            <div className="mb-16 text-center">
              <h1 className="mb-6 break-words text-3xl font-bold leading-tight text-gray-900 sm:text-4xl md:text-5xl">
                {HOMEPAGE_HERO.headline}
                <br />
                <span className="bg-gradient-to-r from-[var(--color-brand-primary)] to-[color-mix(in_srgb,_var(--color-brand-primary),_black_20%)] bg-clip-text text-transparent">
                  {HOMEPAGE_HERO.headlineAccent}
                </span>
              </h1>
              <p className="mx-auto mb-4 max-w-2xl text-xl text-gray-600">
                {HOMEPAGE_HERO.subheadline}
              </p>
              <div className="flex flex-wrap justify-center gap-4 text-sm text-gray-500">
                {HOMEPAGE_HERO.taglines.map((tagline, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <span className="text-green-500">✓</span> {tagline}
                  </span>
                ))}
              </div>
            </div>

            {/* Primary CTA */}
            <div className="mx-auto mb-16 max-w-md text-center">
              <SignInButton mode="modal">
                <button
                  onClick={() =>
                    track("landing_cta_clicked", { cta: "get_started" })
                  }
                  className="w-full rounded-lg bg-primary-brand px-8 py-4 text-lg font-semibold text-white shadow-lg transition-all hover:scale-[1.02] hover:bg-primary-brand-dark"
                >
                  Get started — it&apos;s free
                </button>
              </SignInButton>
              <p className="mt-3 text-sm text-gray-500">
                Connect Google Ads, Meta, TikTok, or LinkedIn in under a minute
              </p>
            </div>

            {/* How FunnelLIFT Thinks Section */}
            <div className="mb-16">
              <h2 className="mb-8 text-center text-2xl font-bold text-gray-900">
                How FunnelLIFT Thinks
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {HOW_IT_WORKS_CARDS.map((card, i) => (
                  <div
                    key={card.title}
                    className="relative rounded-xl border border-gray-100 bg-white p-6 text-center shadow-sm"
                  >
                    <div className="absolute -top-3 left-1/2 flex h-6 w-6 -translate-x-1/2 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                      {i + 1}
                    </div>
                    <div className="mb-3 text-4xl">{card.icon}</div>
                    <h3 className="mb-2 text-lg font-semibold text-gray-900">
                      {card.title}
                    </h3>
                    <p className="text-sm text-gray-600">{card.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Why FunnelLIFT Comparison Table */}
            <div className="mb-16">
              <h2 className="mb-8 text-center text-2xl font-bold text-gray-900">
                Why FunnelLIFT?
              </h2>
              <div className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-gray-200">
                <div className="grid grid-cols-2 border-b border-gray-200 bg-gray-50 text-sm font-semibold">
                  <div className="p-4 text-gray-500">
                    Traditional Dashboards
                  </div>
                  <div className="border-l border-gray-200 p-4 text-blue-700">
                    FunnelLIFT
                  </div>
                </div>
                {COMPARISON_POINTS.map((point, i) => (
                  <div
                    key={i}
                    className={`grid grid-cols-2 text-sm ${i < COMPARISON_POINTS.length - 1 ? "border-b border-gray-100" : ""}`}
                  >
                    <div className="flex items-center gap-2 p-4 text-gray-500">
                      <span className="text-red-400">✗</span>
                      {point.traditional}
                    </div>
                    <div className="flex items-center gap-2 border-l border-gray-100 p-4 text-gray-900">
                      <span className="text-green-500">✓</span>
                      {point.funnellift}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Health Check CTA */}
            <div className="mx-auto max-w-xl rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50 p-6 text-center">
              <h3 className="mb-2 text-lg font-semibold text-gray-900">
                {HEALTH_CHECK_CTA.title}
              </h3>
              <p className="mb-4 text-sm text-gray-600">
                {HEALTH_CHECK_CTA.description}
              </p>
              <Link
                href={HEALTH_CHECK_CTA.link}
                onClick={() =>
                  track("landing_cta_clicked", { cta: "health_check" })
                }
                className="inline-block rounded-lg border border-blue-200 bg-white px-6 py-3 text-sm font-semibold text-blue-700 transition-all hover:border-blue-300 hover:bg-blue-50"
              >
                {HEALTH_CHECK_CTA.buttonText}
              </Link>
            </div>
          </section>
        )}

        {/* Upload Section - Show when signed in */}
        {isSignedIn && currentSection === "upload" && (
          <div className="mx-auto max-w-7xl space-y-4 p-6">
            <div className="mx-auto max-w-2xl space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-2xl font-bold">Dashboard Status</h1>
                  {user && (
                    <p className="text-sm text-gray-600">
                      Manage your data sources and generate your latest report.
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setShowIntegrations(true)}
                  className="text-sm font-medium text-primary-brand hover:text-primary-brand-dark"
                >
                  🔌 Data Sources
                </button>
              </div>

              <div className="space-y-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                <div>
                  <h3 className="text-lg font-medium text-gray-900">
                    Data Connections
                  </h3>
                  <p className="mb-4 text-sm text-gray-500">
                    Select active data sources for your report.
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-sm text-gray-800">
                    {[
                      "google_ads",
                      "google_analytics",
                      "meta_ads",
                      "tiktok_ads",
                    ].map(source => {
                      const checked = syncSources.includes(source);
                      const status =
                        connectorStatuses[source] ?? "disconnected";
                      const badge =
                        status === "connected"
                          ? "bg-green-100 text-green-700"
                          : status === "pending"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-gray-100 text-gray-700";
                      return (
                        <label
                          key={source}
                          className="flex cursor-pointer items-center gap-2 rounded border border-gray-200 px-2 py-1 hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setSyncSources(prev =>
                                checked
                                  ? prev.filter(s => s !== source)
                                  : [...prev, source]
                              );
                              setDirty(true);
                            }}
                          />
                          <span>{source}</span>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold ${badge}`}
                          >
                            {status}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-gray-700">
                  {dataSourceStatus.map(ds => (
                    <span
                      key={ds.sourceType}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 ${
                        ds.status === "connected"
                          ? "border-green-200 bg-green-50 text-green-800"
                          : ds.status === "pending"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-red-200 bg-red-50 text-red-800"
                      }`}
                    >
                      {ds.sourceType} · {ds.status}
                    </span>
                  ))}
                  {dataSourceStatus.length === 0 && (
                    <span className="inline-flex items-center rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-gray-700">
                      No connectors linked yet
                    </span>
                  )}
                </div>

                {connectorSummaries.length > 0 && (
                  <div className="mt-2 rounded border border-amber-100 bg-amber-50 p-2 text-[11px] text-amber-900">
                    <div className="flex items-center justify-between">
                      <p className="font-semibold">Sync health</p>
                      <Link
                        href="/onboarding?step=2"
                        className="text-amber-700 underline hover:text-amber-900"
                      >
                        Manage connections →
                      </Link>
                    </div>
                    {connectorSummaries.slice(0, 4).map(summary => (
                      <div
                        key={summary.source}
                        className="flex flex-col border-b border-amber-100 py-1 last:border-b-0"
                      >
                        <div className="flex justify-between">
                          <span>{summary.source}</span>
                          {summary.lastEventAt && (
                            <span className="text-amber-700">
                              {new Date(summary.lastEventAt).toLocaleString()}
                            </span>
                          )}
                        </div>
                        {summary.lastErrorMessage && (
                          <span className="text-red-700">
                            Error: {summary.lastErrorMessage}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-gray-100 pt-4">
                  <div className="flex items-center gap-2">
                    <DataSourceSyncButton
                      dataSources={syncSources}
                      disabled={syncSources.length === 0}
                      onResult={ok => {
                        setDirty(!ok);
                        setSyncMessage(
                          ok
                            ? {
                                text: `Data synced successfully.`,
                                kind: "success",
                              }
                            : { text: "Sync failed.", kind: "error" }
                        );
                        if (syncMessageTimer.current) {
                          clearTimeout(syncMessageTimer.current);
                        }
                        syncMessageTimer.current = setTimeout(() => {
                          setSyncMessage(null);
                        }, 2500);
                        if (ok) {
                          setLastSyncedAt(new Date().toLocaleString());
                          void fetchConnectorStatus();
                          // Auto-regenerate dashboard after successful sync
                          void handleGenerateFromDB();
                        }
                      }}
                    />
                    {lastSyncedAt && (
                      <p className="text-xs text-gray-500">
                        Last synced: {lastSyncedAt}
                      </p>
                    )}
                  </div>
                </div>

                {syncMessage && (
                  <div className="mt-2">
                    <Toast
                      text={syncMessage.text}
                      kind={syncMessage.kind}
                      linkText={syncMessage.linkText}
                      linkHref={syncMessage.linkHref}
                    />
                  </div>
                )}

                {errors.length > 0 && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
                    <h3 className="mb-2 font-semibold text-red-800">
                      ⚠️ Issues Found
                    </h3>
                    <ul className="list-inside list-disc space-y-1 text-red-700">
                      {errors.map((error, index) => (
                        <li key={index} className="text-sm">
                          {error}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Results Section - Show when report generated */}
        {currentSection === "results" && reportData && (
          <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6" data-pdf-root>
            {!showComparison && (
              <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold">📊 Report Results</h1>
                <button
                  onClick={() => setCurrentSection("upload")}
                  data-pdf-exclude
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  ← New Report
                </button>
              </div>
            )}

            {simplifiedMode && !showComparison && (
              <div className="mt-2" data-pdf-exclude>
                <SimplifiedDashboard />
              </div>
            )}

            {showComparison ? (
              renderComparison()
            ) : (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
                <div className="space-y-6">
                  {reportData.globalReadiness && (
                    <GlobalReadinessBanner
                      readiness={reportData.globalReadiness}
                    />
                  )}

                  {reportData.zeroLeadGuidance && (
                    <ZeroLeadGuidanceCallout
                      guidance={reportData.zeroLeadGuidance}
                    />
                  )}

                  <ConfidenceInsights
                    summary={reportData.confidence_summary}
                    baseConfidence={
                      reportData.confidence_summary?.base_score ?? null
                    }
                    adjustedConfidence={
                      reportData.confidence_summary?.adjusted_score ?? null
                    }
                  />

                  <QualityFlags flags={reportData.data_quality_flags} />

                  <div
                    className="flex flex-wrap gap-3 rounded-lg bg-gray-50 p-4"
                    data-pdf-exclude
                  >
                    <PDFGenerator
                      report={reportData}
                      className="flex-1 sm:flex-none"
                    />
                    <CSVExporter
                      report={reportData}
                      className="flex-1 sm:flex-none"
                    />
                    <div className="flex items-center gap-1">
                      <ExcelExporter
                        report={reportData}
                        className="flex-1 sm:flex-none"
                      />
                      <button
                        onClick={() => setShowExcelSettings(true)}
                        className="rounded p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                        title="Configure Excel Template"
                      >
                        ⚙️
                      </button>
                    </div>
                    <PowerPointExporter
                      report={reportData}
                      className="flex-1 sm:flex-none"
                    />
                    <button
                      onClick={() => setShowScheduleModal(true)}
                      className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 sm:flex-none"
                    >
                      📅 Schedule
                    </button>
                    <ScheduleReportModal
                      isOpen={showScheduleModal}
                      onClose={() => setShowScheduleModal(false)}
                    />
                    <ExcelSettingsModal
                      isOpen={showExcelSettings}
                      onClose={() => setShowExcelSettings(false)}
                    />
                  </div>

                  {summary && (
                    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="text-xl font-bold text-gray-800">
                          📈 Full Report
                        </h2>
                      </div>
                      <div className="prose prose-sm max-w-none">
                        <ReactMarkdown
                          remarkPlugins={remarkGfm ? [remarkGfm] : []}
                          components={{
                            p: ({ children }) => {
                              const text = Array.isArray(children)
                                ? children.join("")
                                : String(children);

                              if (
                                text.includes(
                                  "Interactive charts are displayed above this section"
                                )
                              ) {
                                return (
                                  <div className="not-prose rounded-lg border border-blue-200 bg-blue-50 p-4">
                                    <p className="font-medium text-blue-800">
                                      📊 Interactive charts are displayed in the
                                      section above
                                    </p>
                                  </div>
                                );
                              }
                              return <p>{children}</p>;
                            },
                          }}
                        >
                          {summary}
                        </ReactMarkdown>
                      </div>
                    </div>
                  )}

                  {reportData.data_warnings &&
                    reportData.data_warnings.length > 0 && (
                      <DataWarnings warnings={reportData.data_warnings} />
                    )}

                  {reportData.globalWarnings &&
                    reportData.globalWarnings.length > 0 && (
                      <ReliabilityWarnings
                        warnings={reportData.globalWarnings}
                      />
                    )}

                  {reportData.spend_change_analysis &&
                    reportData.spend_change_analysis.length > 0 && (
                      <SpendChangeAnalysis
                        reasons={reportData.spend_change_analysis}
                      />
                    )}

                  {reportData.high_level && (
                    <div className="rounded-lg border border-gray-200 bg-white p-6">
                      <h3 className="mb-4 text-lg font-semibold text-gray-900">
                        KPI Summary
                      </h3>
                      {reportData.period_dates && (
                        <div className="mb-4 space-y-1 text-sm text-gray-600">
                          <div>
                            📅 Current: {reportData.period_dates.current}
                          </div>
                          <div>
                            📅 Previous: {reportData.period_dates.previous}
                          </div>
                          {reportData.data_freshness && (
                            <div className="italic">
                              🕐 {reportData.data_freshness}
                            </div>
                          )}
                        </div>
                      )}
                      <MetricTable metrics={reportData.high_level} />
                    </div>
                  )}

                  {rawData && rawData.length > 0 && (
                    <div className="rounded-lg border border-gray-200 bg-white p-6">
                      <ClientCharts rawData={rawData} />
                    </div>
                  )}

                  {reportData.forecasting_data && (
                    <ForecastingInsights
                      forecastingData={reportData.forecasting_data}
                      globalReadiness={reportData.globalReadiness}
                      className="mt-6"
                    />
                  )}

                  {reportData.disclaimers &&
                    reportData.disclaimers.length > 0 && (
                      <div className="space-y-4">
                        <h3 className="text-lg font-semibold text-gray-900">
                          Important Notes
                        </h3>
                        {reportData.disclaimers
                          .filter(disclaimer => disclaimer.show !== false)
                          .map((disclaimer, index) => (
                            <DisclaimerCallout
                              key={index}
                              disclaimer={disclaimer}
                            />
                          ))}
                      </div>
                    )}

                  {reportData.salesFAQ && reportData.salesFAQ.length > 0 && (
                    <div className="mt-2">
                      <SalesFAQ faqs={reportData.salesFAQ} />
                    </div>
                  )}
                </div>

                <aside className="space-y-4 lg:pl-2" data-pdf-exclude>
                  {currentExternalGroups.length > 0 && (
                    <div className="rounded-lg border border-indigo-100 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-gray-900">
                          External Signals
                        </h3>
                        <span className="text-xs text-gray-500">
                          {reportData.external?.weekEnd}
                        </span>
                      </div>
                      {reportData.external?.annotations &&
                        reportData.external.annotations.length > 0 && (
                          <ul className="mt-2 space-y-1 text-xs text-gray-600">
                            {reportData.external.annotations
                              .slice(0, 3)
                              .map((note, index) => (
                                <li
                                  key={`current-annotation-${index}`}
                                  className="flex items-start gap-2"
                                >
                                  <span className="pt-1 text-indigo-500">
                                    •
                                  </span>
                                  <span>{note}</span>
                                </li>
                              ))}
                          </ul>
                        )}
                      <div className="mt-3 space-y-3">
                        {currentExternalGroups.map(group => (
                          <div key={`current-${group.source}`}>
                            <div className="text-xs font-semibold uppercase text-indigo-600">
                              {group.source}
                            </div>
                            <ul className="mt-1 space-y-1 text-xs text-gray-600">
                              {group.signals.slice(0, 4).map(signal => (
                                <li
                                  key={`${group.source}-${signal.metric}`}
                                  className="flex justify-between gap-2"
                                >
                                  <span className="flex-1">{signal.label}</span>
                                  <span className="font-medium text-gray-900">
                                    {signal.value === null ||
                                    signal.value === undefined
                                      ? "N/A"
                                      : `${(signal.value * 100).toFixed(1)}%`}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-900">
                        Report History
                      </h3>
                      <div className="flex items-center gap-2">
                        {selectedCompareIds.length === 2 && (
                          <button
                            onClick={() => setShowComparison(true)}
                            className="rounded bg-green-50 px-2 py-1 text-xs font-bold text-green-700 hover:bg-green-100"
                          >
                            Compare (2)
                          </button>
                        )}
                        <button
                          onClick={fetchReportHistory}
                          disabled={historyLoading}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          Refresh
                        </button>
                      </div>
                    </div>
                    {historyError && (
                      <p className="mt-2 text-xs text-red-600">
                        {historyError}
                      </p>
                    )}
                    {historyLoading ? (
                      <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
                        <div className="h-3 w-3 animate-spin rounded-full border-b-2 border-indigo-500"></div>
                        Loading history…
                      </div>
                    ) : reportHistory.length === 0 ? (
                      <p className="mt-3 text-xs text-gray-500">
                        No saved reports yet. Generate a report to start your
                        history.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-3">
                        {reportHistory.map(entry => {
                          const highlights = entry.externalRuns
                            .flatMap(run =>
                              run.signals.slice(0, 1).map(signal => ({
                                source: run.source,
                                label: signal.label,
                                value:
                                  signal.value === null ||
                                  signal.value === undefined
                                    ? "N/A"
                                    : `${(signal.value * 100).toFixed(0)}%`,
                              }))
                            )
                            .slice(0, 2);
                          const isActive = selectedHistoryId === entry.id;
                          const isSelected = selectedCompareIds.includes(
                            entry.id
                          );
                          return (
                            <li
                              key={entry.id}
                              className={`rounded-lg border p-3 text-xs transition ${
                                isActive
                                  ? "border-indigo-500 bg-indigo-50"
                                  : "border-gray-200 bg-gray-50 hover:border-indigo-200"
                              }`}
                            >
                              <div className="flex gap-2">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={e => {
                                    if (e.target.checked) {
                                      if (selectedCompareIds.length < 2) {
                                        setSelectedCompareIds(prev => [
                                          ...prev,
                                          entry.id,
                                        ]);
                                      }
                                    } else {
                                      setSelectedCompareIds(prev =>
                                        prev.filter(id => id !== entry.id)
                                      );
                                    }
                                  }}
                                  className="mt-1 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                <div className="flex-1">
                                  <div className="flex items-center justify-between text-sm font-semibold text-gray-900">
                                    <span>
                                      {entry.clientSlug ?? "Snapshot"}
                                    </span>
                                    <span className="text-xs font-normal text-gray-500">
                                      {new Date(
                                        entry.createdAt
                                      ).toLocaleString()}
                                    </span>
                                  </div>
                                  <div className="mt-1 text-xs text-gray-600">
                                    Period: {formatIsoDate(entry.periodStart)} →{" "}
                                    {formatIsoDate(entry.periodEnd)}
                                  </div>
                                  <div className="mt-1 text-xs text-gray-600">
                                    Confidence:{" "}
                                    {formatConfidence(
                                      entry.adjustedConfidence ??
                                        entry.baseConfidence
                                    )}
                                  </div>
                                  {highlights.length > 0 && (
                                    <ul className="mt-2 space-y-1 text-xs text-gray-600">
                                      {highlights.map((highlight, index) => (
                                        <li
                                          key={`${entry.id}-highlight-${index}`}
                                        >
                                          {highlight.source.toUpperCase()} —{" "}
                                          {highlight.label} {highlight.value}
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  <div className="mt-3 flex items-center gap-2">
                                    <button
                                      onClick={() => handleLoadSnapshot(entry)}
                                      className="flex-1 rounded bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                                    >
                                      Load Snapshot
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-gray-900">
                        Job Ledger
                      </h3>
                      <button
                        onClick={fetchJobActivity}
                        className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
                      >
                        Refresh
                      </button>
                    </div>
                    {jobError ? (
                      <p className="mt-2 text-xs text-red-600">{jobError}</p>
                    ) : (
                      <>
                        {activeJobId && jobStatusData?.job && (
                          <div
                            className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800"
                            data-pdf-exclude
                          >
                            <div className="font-semibold">
                              Export job {jobStatusData.job.status}
                            </div>
                            <div className="mt-1 text-gray-600">
                              {jobStatusData.job.updatedAt
                                ? new Date(
                                    jobStatusData.job.updatedAt
                                  ).toLocaleTimeString()
                                : "Awaiting updates"}
                            </div>
                            {jobStatusData.job.errorMessage && (
                              <div className="mt-1 text-red-600">
                                {jobStatusData.job.errorMessage}
                              </div>
                            )}
                          </div>
                        )}
                        <JobActivity jobs={jobActivity} />
                      </>
                    )}
                  </div>
                </aside>
              </div>
            )}
          </div>
        )}

        {/* Sample Report Preview - Show on landing page */}
        {showDemo && currentSection === "landing" && (
          <section id="sample-report" className="mx-auto max-w-4xl px-6 py-12">
            <div className="rounded-2xl bg-white p-8 shadow-xl">
              <h3 className="mb-4 text-xl font-bold">Sample Report Preview</h3>

              {/* Email-style header preview */}
              <div className="mb-6 rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 p-6 text-white">
                <h4 className="mb-1 text-lg font-semibold">
                  Weekly Performance Report
                </h4>
                <p className="opacity-90">Acme Testing</p>
                <p className="text-sm opacity-80">
                  Generated on December 15, 2024
                </p>
              </div>

              <div className="rounded-lg bg-gray-50 p-6">
                {/* Executive Summary */}
                <div className="mb-6 border-l-4 border-green-500 bg-green-50 p-4">
                  <h4 className="mb-2 font-semibold text-green-800">
                    Executive Summary
                  </h4>
                  <p className="text-sm italic text-green-700">
                    This period shows strong overall performance with
                    significant improvements in conversion efficiency. Total
                    spend increased by 18% while maintaining cost efficiency,
                    resulting in a 42% increase in total conversions.
                  </p>
                </div>

                {/* Key Metrics Table */}
                <h4 className="mb-3 font-semibold">Key Performance Metrics</h4>
                <div className="mb-6 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-gray-100">
                        <th className="p-2 text-left font-medium">Metric</th>
                        <th className="p-2 text-right font-medium">Current</th>
                        <th className="p-2 text-right font-medium">Previous</th>
                        <th className="p-2 text-right font-medium">Change</th>
                      </tr>
                    </thead>
                    <tbody className="text-gray-700">
                      <tr className="border-b">
                        <td className="p-2">Spend</td>
                        <td className="p-2 text-right font-semibold">
                          $12,450.00
                        </td>
                        <td className="p-2 text-right">$10,534.00</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +18.2%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">Leads</td>
                        <td className="p-2 text-right font-semibold">287</td>
                        <td className="p-2 text-right">202</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +42.1%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">Conversions</td>
                        <td className="p-2 text-right font-semibold">68</td>
                        <td className="p-2 text-right">48</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          +41.7%
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-2">CPL</td>
                        <td className="p-2 text-right font-semibold">$43.38</td>
                        <td className="p-2 text-right">$52.15</td>
                        <td className="p-2 text-right font-semibold text-green-600">
                          -16.8%
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <h4 className="mb-3 font-semibold">Key Insights</h4>
                <ul className="mb-6 space-y-2 text-sm text-gray-700">
                  <li>
                    • Advertising spend increased by 18.2% this week, indicating
                    expanded campaign reach with improved efficiency metrics
                  </li>
                  <li>
                    • Lead generation improved by 42.1% compared to last week,
                    demonstrating highly effective campaign performance
                  </li>
                  <li>
                    • Cost per lead improved by 16.8%, indicating more efficient
                    lead generation and better targeting this week
                  </li>
                </ul>

                <div className="border-l-4 border-yellow-400 bg-yellow-50 p-4">
                  <h4 className="mb-2 font-semibold text-yellow-800">
                    Strategic Recommendations
                  </h4>
                  <ol className="space-y-2 text-sm text-yellow-700">
                    <li>
                      1. Continue monitoring current campaign performance and
                      maintain successful strategies while expanding reach
                    </li>
                    <li>
                      2. Scale successful campaigns gradually while testing new
                      audience segments for additional growth opportunities
                    </li>
                  </ol>
                </div>
              </div>
              <div className="mt-6 flex justify-center space-x-4">
                <a
                  href="/sample-report.html"
                  target="_blank"
                  className="inline-flex transform items-center rounded-lg border border-indigo-600 bg-white px-6 py-3 text-indigo-600 transition-all hover:scale-[1.02] hover:bg-indigo-50"
                  title="View complete sample report in new tab"
                >
                  <svg
                    className="mr-2 h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                    />
                  </svg>
                  View Full Report
                </a>
                <a
                  href="/api/create-sample-pdf"
                  download="Acme_Testing_Sample_Report.pdf"
                  className="inline-flex transform items-center rounded-lg bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-3 text-white transition-all hover:scale-[1.02] hover:from-indigo-700 hover:to-purple-700"
                  title="Download sample report as PDF"
                >
                  <svg
                    className="mr-2 h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  Download Sample PDF
                </a>
              </div>
            </div>
          </section>
        )}

        {/* Social Proof - Show only on landing */}
        {currentSection === "landing" && (
          <section className="mx-auto max-w-4xl px-6 py-16">
            <div className="mb-12 text-center">
              <h2 className="mb-4 text-3xl font-bold">
                Trusted by Marketing Teams
              </h2>
              <p className="text-gray-600">
                Join teams making smarter decisions with AI-powered forecasting
              </p>
            </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <p className="mb-4 text-gray-600">
                  "The forecasts helped us reallocate budget before our campaign
                  tanked. Game changer."
                </p>
                <p className="font-semibold">Sarah M.</p>
                <p className="text-sm text-gray-500">
                  Digital Marketing Agency
                </p>
              </div>
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <p className="mb-4 text-gray-600">
                  "Finally, I can show clients what to expect next month with
                  real data behind it."
                </p>
                <p className="font-semibold">Mike R.</p>
                <p className="text-sm text-gray-500">Performance Marketing</p>
              </div>
              <div className="rounded-xl bg-white p-6 shadow-sm">
                <p className="mb-4 text-gray-600">
                  "Connecting all our ad platforms in one place with predictive
                  insights is exactly what we needed."
                </p>
                <p className="font-semibold">Jennifer L.</p>
                <p className="text-sm text-gray-500">Paid Media Manager</p>
              </div>
            </div>
          </section>
        )}

        {/* Debug Information */}
        {debug && process.env.NODE_ENV === "development" && (
          <details className="mx-auto max-w-4xl rounded border border-gray-200 px-6 text-sm">
            <summary className="cursor-pointer bg-gray-50 p-2 hover:bg-gray-100">
              🔍 Debug Information
            </summary>
            <pre className="max-h-60 overflow-auto bg-gray-50 p-4 text-xs">
              {JSON.stringify(debug, null, 2)}
            </pre>
          </details>
        )}

        {/* Footer */}
        <footer className="border-t border-gray-200 px-6 py-12">
          <div className="mx-auto max-w-4xl text-center text-gray-600">
            <p className="mb-4">
              Questions? Email us at{" "}
              <a
                href="mailto:support@benchbotreportingai.com"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                support@benchbotreportingai.com
              </a>
            </p>
            <div className="mb-4 flex flex-wrap justify-center gap-3 text-sm">
              <Link
                href="/user-guide"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                User Guide
              </Link>
              <span className="text-gray-400">•</span>
              <Link
                href="/pricing"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                Pricing
              </Link>
              <span className="text-gray-400">•</span>
              <Link
                href="/contact"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                Contact
              </Link>
              <span className="text-gray-400">•</span>
              <Link
                href="/terms"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                Terms of Service
              </Link>
              <span className="text-gray-400">•</span>
              <Link
                href="/privacy"
                className="text-primary-brand hover:text-primary-brand-dark"
              >
                Privacy Policy
              </Link>
            </div>
            <p className="mb-4 text-sm">
              © 2026 FunnelLIFT AI. AI-powered ads forecasting for smarter
              campaigns.
            </p>
            {/* SPEC #4: Footer disclaimer */}
            <p className="text-xs italic text-gray-500">{FOOTER_DISCLAIMER}</p>
          </div>
        </footer>
      </div>
    </>
  );
}
