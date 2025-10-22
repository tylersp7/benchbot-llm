import { DataReadiness, ZeroLeadGuidance } from "./report-dto";
import {
  DEFAULT_READINESS_CONFIG,
  ReadinessConfig,
} from "./data-readiness";
import type { ReliabilityWarning } from "./report-dto";

type KPIMap = Record<string, number | null | undefined>;

export interface ZeroLeadGuidanceParams {
  kpis: KPIMap;
  readiness?: DataReadiness;
  thresholds?: Partial<ReadinessConfig>;
  reliabilityWarnings?: ReliabilityWarning[];
}

const TRACKING_WARNING_CODES = new Set<ReliabilityWarning["code"]>([
  "TRACKING_SUSPECT",
  "DATA_GAP",
]);

function getNumber(
  kpis: KPIMap,
  key: string,
  fallbackKey?: string
): number {
  const raw =
    kpis[key] ??
    (fallbackKey ? kpis[fallbackKey] : undefined);
  if (raw === null || raw === undefined) return 0;
  if (typeof raw === "string") {
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return Number.isFinite(raw) ? Number(raw) : 0;
}

export function buildZeroLeadGuidance({
  kpis,
  readiness,
  thresholds,
  reliabilityWarnings = [],
}: ZeroLeadGuidanceParams): ZeroLeadGuidance | null {
  const config = { ...DEFAULT_READINESS_CONFIG, ...thresholds };

  const leads = getNumber(kpis, "Leads", "leads");
  const conversions = getNumber(kpis, "Conversions", "conversions");
  const clicks = getNumber(kpis, "Clicks", "clicks");
  const spend = getNumber(kpis, "Spend", "spend");

  const inferredReadiness: DataReadiness =
    readiness ||
    (leads === 0
      ? "gathering"
      : leads < config.minLeadsForCPL
      ? "limited"
      : "ready");

  if (inferredReadiness === "ready") {
    return null;
  }

  const trackingLikelyIssue = reliabilityWarnings.some(warning =>
    TRACKING_WARNING_CODES.has(warning.code)
  );

  const variant: "gathering" | "limited" =
    inferredReadiness === "gathering" ? "gathering" : "limited";

  const bullets: string[] = [];

  if (leads === 0) {
    bullets.push("No verified leads captured in the current period.");
  } else {
    bullets.push(
      `${leads} lead${leads === 1 ? "" : "s"} recorded — unlock stable CPL after ${config.minLeadsForCPL} leads.`
    );
  }

  if (conversions === 0) {
    bullets.push("Conversion tracking has not recorded a successful event yet.");
  } else if (conversions < config.minConversionsForCVR) {
    bullets.push(
      `Only ${conversions} conversion${conversions === 1 ? "" : "s"} so far; CVR stabilizes after ${config.minConversionsForCVR}.`
    );
  }

  if (clicks < config.minClicksForCVR) {
    bullets.push(
      `Clicks below ${config.minClicksForCVR}; capture more traffic to solidify conversion rates.`
    );
  }

  if (spend < config.minSpendForEfficiency) {
    bullets.push(
      `Spend under $${config.minSpendForEfficiency}; efficiency metrics will fluctuate until more budget is deployed.`
    );
  }

  if (trackingLikelyIssue) {
    bullets.unshift("Tracking health warnings detected — confirm pixels and UTM parameters.");
  }

  // ENHANCEMENT: Priority-based action ordering
  // Critical actions (tracking issues) come first, followed by tactical, then strategic
  const actions: Array<{ priority: number; text: string }> = [];

  // CRITICAL: Tracking issues (priority 1)
  if (trackingLikelyIssue) {
    actions.push({
      priority: 1,
      text: "🔴 CRITICAL: Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools)."
    });
  } else if (conversions === 0 && clicks > 0) {
    actions.push({
      priority: 1,
      text: "⚠️ Test conversion tracking: Submit a test lead to verify tags are firing correctly."
    });
  }

  // HIGH: Zero leads require immediate attention (priority 2)
  if (leads === 0 && !trackingLikelyIssue) {
    actions.push({
      priority: 2,
      text: "Review campaign targeting and ensure forms/CTAs are active and accessible."
    });

    if (clicks > 0) {
      actions.push({
        priority: 2,
        text: "Check landing page experience: Clicks are coming through but not converting to leads."
      });
    }
  }

  // MEDIUM: Volume issues (priority 3)
  if (clicks < config.minClicksForCVR) {
    actions.push({
      priority: 3,
      text: `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`
    });
  }

  // LOW: Maintenance/monitoring (priority 4)
  if (leads > 0 && leads < config.minLeadsForCPL) {
    actions.push({
      priority: 4,
      text: "Keep campaigns running; CPL metrics unlock automatically once minimum lead volume is reached."
    });
  }

  // DEFAULT: Waiting guidance (priority 5)
  if (!actions.length) {
    actions.push({
      priority: 5,
      text: "Monitor campaign performance over the next few days; this banner clears automatically as data accumulates."
    });
  }

  // Sort by priority and extract text
  const sortedActions = actions
    .sort((a, b) => a.priority - b.priority)
    .map(a => a.text);

  const headline =
    variant === "gathering"
      ? "Gathering data — derived KPIs are temporarily hidden."
      : "Limited sample — keep traffic flowing to firm up CPL/CVR.";

  return {
    headline,
    bullets: Array.from(new Set(bullets)).slice(0, 5),
    actions: Array.from(new Set(sortedActions)).slice(0, 4),
    variant,
  };
}
