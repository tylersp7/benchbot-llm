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

  const actions: string[] = [];

  if (trackingLikelyIssue || conversions === 0) {
    actions.push(
      "Verify conversion tags fire by submitting a test lead (Tag Assistant or browser devtools)."
    );
  }

  if (clicks < config.minClicksForCVR) {
    actions.push(
      `Increase daily budget or broaden targeting to drive at least ${config.minClicksForCVR} clicks this week.`
    );
  }

  if (leads === 0) {
    actions.push(
      "Review top-of-funnel campaigns and ensure forms or CTAs point to active destinations."
    );
  } else if (leads < config.minLeadsForCPL) {
    actions.push(
      "Keep high-intent campaigns running; CPL unlocks automatically once minimum lead volume is reached."
    );
  }

  if (!actions.length) {
    actions.push(
      "Monitor campaign performance over the next few days; this banner clears automatically as data accumulates."
    );
  }

  const headline =
    variant === "gathering"
      ? "Gathering data — derived KPIs are temporarily hidden."
      : "Limited sample — keep traffic flowing to firm up CPL/CVR.";

  return {
    headline,
    bullets: Array.from(new Set(bullets)).slice(0, 5),
    actions: Array.from(new Set(actions)).slice(0, 4),
    variant,
  };
}
